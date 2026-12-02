import request from 'supertest';
import { runForCompany } from '../src/tenancy/tenant-context';
import { WorktimeSyncService } from '../src/worktime-sync/worktime-sync.service';
import { createTestApp, type TestApp } from './helpers/app';
import { loginAs, seeder } from './helpers/seed';

// The worked-time records (read by payroll and the employee app) follow the
// punches on the server, without anyone opening a page.

let t: TestApp;
let seed: ReturnType<typeof seeder>;

beforeAll(async () => {
  t = await createTestApp();
  seed = seeder(t);
});
afterAll(() => t.close());

let serials = 0;
/** A company with a clocking machine and an employee on evening shifts. */
async function setup() {
  const serial = `SYNC${Date.now()}${serials++}`;
  const company = await seed.company({ devices: [{ serial }] });
  const employee = await seed.employee(company.id);
  const shift = await seed.shift(company.id, {
    startTime: '16:00',
    endTime: '00:00',
  });
  for (const day of ['2026-03-08', '2026-03-09']) {
    await seed.planning(company.id, {
      empId: String(employee._id),
      shiftId: String(shift._id),
      planDate: new Date(day),
    });
  }
  const admin = await loginAs(t, await seed.user('admin', company.id));
  const pin = String(employee.empNumber);

  /** The machine pushes punches at these local times. */
  const machine = async (...times: string[]) => {
    for (const time of times) {
      const res = await request(t.app.getHttpServer())
        .post(`/iclock/cdata?SN=${serial}&table=ATTLOG&Stamp=9999`)
        .set('Content-Type', 'text/plain')
        .send([pin, `${time}:00`, 0, 15, 0].join('\t'));
      expect(res.status).toBe(200);
    }
  };
  const records = async () =>
    (await seed.find(company.id, 'Worktime', {}))
      .map((r: any) => ({
        date: r.work_date.toISOString().slice(0, 10),
        clockIn: r.clock_in,
        clockOut: r.clock_out,
        workHours: r.work_hours,
        late: r.late_minutes,
        penalty: r.penalty,
        absent: r.absent,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  const punches = () => seed.find(company.id, 'RawAttendanceLog', {});
  return { company, employee, shift, admin, pin, machine, records, punches };
}

const NIGHTS = [
  '2026-03-08 16:18',
  '2026-03-09 00:11',
  '2026-03-09 16:32',
  '2026-03-09 23:52',
];

describe('machine punches', () => {
  it("keep a night shift's clock-out after midnight on its own day", async () => {
    const { machine, records } = await setup();
    await machine(...NIGHTS);
    expect(await records()).toMatchObject([
      {
        date: '2026-03-08',
        clockIn: '16:18',
        clockOut: '00:11',
        workHours: '07:53',
        late: '18',
      },
      {
        date: '2026-03-09',
        clockIn: '16:32',
        clockOut: '23:52',
        workHours: '07:20',
        late: '32',
      },
    ]);
  });

  it('correct a wrong record of the day when the next punch arrives', async () => {
    const { company, employee, shift, machine, records } = await setup();
    await machine('2026-03-08 16:18', '2026-03-09 00:11');
    // What was saved before: the night's clock-out taken as the next arrival
    await seed.worktime(company.id, {
      emp_id: employee.empNumber,
      shift_id: String(shift._id),
      work_date: new Date('2026-03-09'),
      clock_in: '00:11',
      penalty: 500,
    });
    await machine('2026-03-09 16:32', '2026-03-09 23:52');
    expect((await records())[1]).toMatchObject({
      clockIn: '16:32',
      clockOut: '23:52',
      workHours: '07:20',
      penalty: 500, // what a manager entered stays
    });
  });

  it('leave a day marked absent to the manager, and skip unknown numbers', async () => {
    const { company, employee, machine, records } = await setup();
    await seed.worktime(company.id, {
      emp_id: employee.empNumber,
      work_date: new Date('2026-03-08'),
      absent: true,
    });
    await machine('2026-03-08 16:00');
    expect(await records()).toMatchObject([{ absent: true }]);
    expect((await records())[0].clockIn).toBeFalsy();
  });

  it('change nothing in a closed month, and are still saved', async () => {
    const { admin, machine, records, punches } = await setup();
    expect(
      (await admin.post('/payroll/closings/2026-03/close').send({})).status,
    ).toBeLessThan(300);
    await machine('2026-03-08 16:00');
    expect(await punches()).toHaveLength(1);
    expect(await records()).toEqual([]);
  });
});

describe('punches a manager adds, edits or deletes', () => {
  it('update the day each time', async () => {
    const { admin, pin, records, punches } = await setup();
    const add = (timestamp: string) =>
      admin
        .post('/attendance/device-logs')
        .send({ deviceUserId: pin, timestamp });
    await add('2026-03-08T16:00:00+01:00');
    expect(await records()).toMatchObject([{ clockIn: '16:00' }]);
    await add('2026-03-09T00:00:00+01:00');
    expect(await records()).toMatchObject([
      { clockIn: '16:00', clockOut: '00:00', workHours: '08:00' },
    ]);

    const [first, second] = (await punches()).sort(
      (a: any, b: any) => a.timestamp - b.timestamp,
    ) as any[];
    const edit = await admin
      .patch(`/attendance/device-logs/${first._id}`)
      .send({ timestamp: '2026-03-08T17:00:00+01:00' });
    expect(edit.status).toBe(200);
    expect(await records()).toMatchObject([
      { clockIn: '17:00', workHours: '07:00', late: '60' },
    ]);

    await admin.delete(`/attendance/device-logs/${second._id}`);
    expect(await records()).toMatchObject([
      { clockIn: '17:00', workHours: '00:00' },
    ]);
    expect((await records())[0].clockOut).toBeNull();

    await admin.delete(`/attendance/device-logs/${first._id}`);
    const [left] = await records();
    expect([left.clockIn, left.clockOut]).toEqual([null, null]);
  });

  it('keep the clock-in or clock-out the manager chose, without guessing', async () => {
    const { admin, pin, records, punches } = await setup();
    // Alone and close to the 16:00 start, an untyped 17:00 would be a clock-in
    const added = await admin.post('/attendance/device-logs').send({
      deviceUserId: pin,
      timestamp: '2026-03-08T17:00:00+01:00',
      punchType: 'out',
    });
    expect(added.status).toBe(201);
    const [saved] = (await punches()) as any[];
    expect(saved.punchType).toBe('out');
    expect(await records()).toMatchObject([
      { date: '2026-03-08', clockOut: '17:00' },
    ]);
    expect((await records())[0].clockIn).toBeNull();

    // Changed to a clock-in on the page
    const edit = await admin
      .patch(`/attendance/device-logs/${saved._id}`)
      .send({ timestamp: '2026-03-08T17:00:00+01:00', punchType: 'in' });
    expect(edit.status).toBe(200);
    expect(await records()).toMatchObject([{ clockIn: '17:00' }]);
    expect((await records())[0].clockOut).toBeNull();

    const wrong = await admin.post('/attendance/device-logs').send({
      deviceUserId: pin,
      timestamp: '2026-03-08T18:00:00+01:00',
      punchType: 'sideways',
    });
    expect(wrong.body).toMatchObject({ status: 'error' });
  });
});

describe('repairing old records', () => {
  it('lists the differences without changing them, then rewrites them', async () => {
    const { company, employee, shift, machine, records } = await setup();
    await machine(...NIGHTS);
    // Break the second day the way it was found on the live system
    await runForCompany(company.id, async () => {
      await t
        .model('Worktime')
        .updateOne(
          { work_date: new Date('2026-03-09') },
          { clock_in: '00:11', work_hours: '23:41' },
        );
    });
    // A typed day with no punch out in the machine: only flagged
    await machine('2026-03-10 09:00');
    await runForCompany(company.id, async () => {
      await t
        .model('Worktime')
        .updateOne(
          { work_date: new Date('2026-03-10') },
          { clock_out: '17:00' },
        );
    });

    const sync = t.app.get(WorktimeSyncService);
    const inCompany = <T>(fn: () => Promise<T>) =>
      runForCompany(company.id, async () => await fn());
    const list = await inCompany(() =>
      sync.findMismatches('2026-03-01', '2026-03-31'),
    );
    expect(list).toMatchObject([
      {
        empNumber: employee.empNumber,
        date: '2026-03-09',
        saved: { clockIn: '00:11', clockOut: '23:52', workHours: '23:41' },
        punches: {
          clockIn: '16:32',
          clockOut: '23:52',
          workHours: '07:20',
          shiftId: String(shift._id),
        },
        repairable: true,
      },
      { date: '2026-03-10', repairable: false },
    ]);
    expect((await records())[1].clockIn).toBe('00:11');

    expect(await inCompany(() => sync.repair(list[0]))).toBe(true);
    expect(await inCompany(() => sync.repair(list[1]))).toBe(false);
    expect((await records())[1]).toMatchObject({
      clockIn: '16:32',
      workHours: '07:20',
    });
    expect((await records())[2].clockOut).toBe('17:00');
    expect(
      await inCompany(() => sync.findMismatches('2026-03-09', '2026-03-09')),
    ).toEqual([]);
  });
});

describe('other cases', () => {
  const inCompany = <T>(id: string, fn: () => Promise<T>) =>
    runForCompany(id, async () => await fn());

  it('keeps one record per shift when a day has two, and updates each', async () => {
    const { company, employee, shift, machine } = await setup();
    const morning = await seed.shift(company.id, {
      startTime: '08:00',
      endTime: '11:00',
    });
    await seed.planning(company.id, {
      empId: String(employee._id),
      shiftId: String(morning._id),
      planDate: new Date('2026-03-08'),
    });
    await machine('2026-03-08 08:00', '2026-03-08 11:00');
    await machine('2026-03-08 16:00', '2026-03-09 00:00');
    await machine('2026-03-08 17:00');
    const rows = (await seed.find(company.id, 'Worktime', {})) as any[];
    expect(
      rows.map((r) => [r.shift_id, r.clock_in, r.clock_out]).sort(),
    ).toEqual(
      [
        [String(morning._id), '08:00', '11:00'],
        [String(shift._id), '16:00', '00:00'],
      ].sort(),
    );
  });

  it('updates the only record of a day even if it was saved with another shift', async () => {
    const { company, employee, shift, machine, records } = await setup();
    await seed.worktime(company.id, {
      emp_id: employee.empNumber,
      shift_id: 'an-old-shift',
      work_date: new Date('2026-03-08'),
      clock_in: '15:00',
    });
    await machine('2026-03-08 16:05');
    expect(await records()).toMatchObject([{ clockIn: '16:05' }]);
    const [row] = (await seed.find(company.id, 'Worktime', {})) as any[];
    expect(row.shift_id).toBe(String(shift._id));
  });

  it('keeps an absent day when its punches are removed', async () => {
    const { company, admin, machine, records, punches } = await setup();
    await machine('2026-03-08 16:00');
    await runForCompany(company.id, async () => {
      await t.model('Worktime').updateOne({}, { absent: true });
    });
    const [punch] = (await punches()) as any[];
    await admin.delete(`/attendance/device-logs/${punch._id}`);
    expect(await records()).toMatchObject([{ clockIn: '16:00', absent: true }]);
  });

  it('ignores numbers that match no employee and changes without a time', async () => {
    const { company, records } = await setup();
    const sync = t.app.get(WorktimeSyncService);
    await inCompany(company.id, () =>
      sync.punchesChanged([
        { deviceUserId: 'abc', added: new Date() },
        { deviceUserId: '999999', added: new Date() },
        { deviceUserId: ' ', added: new Date() },
      ]),
    );
    expect(await records()).toEqual([]);
  });

  it('never refuses a punch when the worked time cannot be saved', async () => {
    const { admin, pin, punches, records } = await setup();
    const { WorktimeService } = require('../src/worktime/worktime.service');
    const create = jest
      .spyOn(t.app.get(WorktimeService, { strict: false }), 'create')
      .mockRejectedValueOnce(new Error('database away'));
    const res = await admin
      .post('/attendance/device-logs')
      .send({ deviceUserId: pin, timestamp: '2026-03-08T16:00:00+01:00' });
    expect(res.status).toBe(201);
    expect(create).toHaveBeenCalled();
    expect(await punches()).toHaveLength(1);
    expect(await records()).toEqual([]);
    create.mockRestore();
  });

  it('does not repair a closed month', async () => {
    const { company, employee, admin, machine } = await setup();
    await machine('2026-03-08 16:00', '2026-03-09 00:00');
    await runForCompany(company.id, async () => {
      await t.model('Worktime').updateOne({}, { clock_in: '00:11' });
    });
    const sync = t.app.get(WorktimeSyncService);
    const [wrong] = await inCompany(company.id, () =>
      sync.findMismatches('2026-03-01', '2026-03-31'),
    );
    expect(wrong.empNumber).toBe(employee.empNumber);
    await admin.post('/payroll/closings/2026-03/close').send({});
    expect(await inCompany(company.id, () => sync.repair(wrong))).toBe(false);
    await expect(
      inCompany(company.id, () =>
        sync.repair({ ...wrong, recordId: 'not-an-id' }),
      ),
    ).rejects.toThrow();
    expect(
      await inCompany(company.id, () =>
        sync.findMismatches('2025-01-01', '2025-01-31'),
      ),
    ).toEqual([]);
  });
});

describe('an employee without planning, in a company west of UTC', () => {
  it('gets a record without a shift, on the company day, and its repair', async () => {
    const company = await seed.company({
      settings: { utcOffset: '-02:00' },
    });
    const employee = await seed.employee(company.id);
    const admin = await loginAs(t, await seed.user('admin', company.id));
    for (const time of ['09:00', '12:00', '13:00', '17:00']) {
      await admin.post('/attendance/device-logs').send({
        deviceUserId: String(employee.empNumber),
        timestamp: `2026-03-12T${time}:00-02:00`,
      });
    }
    const rows = () => seed.find(company.id, 'Worktime', {}) as Promise<any[]>;
    expect(await rows()).toHaveLength(1);
    expect((await rows())[0]).toMatchObject({
      clock_in: '09:00',
      clock_out: '17:00',
      work_hours: '07:00', // the break is not worked
      late_minutes: '0',
      overtime_minutes: '0',
    });

    // A record with no times at all differs too
    await runForCompany(company.id, async () => {
      await t
        .model('Worktime')
        .updateOne(
          {},
          { $unset: { clock_in: 1, clock_out: 1, work_hours: 1 } },
        );
    });
    const sync = t.app.get(WorktimeSyncService);
    const list = await runForCompany(
      company.id,
      async () => await sync.findMismatches('2026-03-12', '2026-03-12'),
    );
    expect(list).toMatchObject([
      {
        saved: { clockIn: null, clockOut: null, workHours: '00:00' },
        punches: { shiftId: null, clockIn: '09:00', clockOut: '17:00' },
      },
    ]);
  });
});
