import { createTestApp, type TestApp } from './helpers/app';
import { loginAs, seeder } from './helpers/seed';

// The exact net a manager decides to pay (e.g. 34 567.89 paid as 34 500):
// shown next to the calculated net, and every change is kept with who made
// it, when and why.

let t: TestApp;
let seed: ReturnType<typeof seeder>;

beforeAll(async () => {
  t = await createTestApp();
  seed = seeder(t);
});
afterAll(() => t.close());

const day = (d: string) => new Date(`${d}T00:00:00.000Z`);
const OCTOBER = { start: '2026-10-01', end: '2026-10-31' };
const period = `/payroll/period?start=${OCTOBER.start}&end=${OCTOBER.end}`;

/** Amine: 7 h 30 at 250 an hour, 1 000 of advances: 875.00 net. */
async function setup() {
  const company = await seed.company();
  await seed.employee(company.id, {
    empNumber: 1,
    firstName: 'Amine',
    baseSalary: 52000, // 250 an hour with 8 h × 26 days
  });
  await seed.worktime(company.id, {
    emp_id: 1,
    work_date: day('2026-10-05'),
    work_hours: '07:30',
  });
  await seed.advance(company.id, {
    emp_id: 1,
    amount: 1000,
    date: day('2026-10-06'),
  });
  const admin = await loginAs(
    t,
    await seed.user('admin', company.id, { name: 'Lina Admin' }),
  );
  return { company, admin };
}

describe('the net to pay', () => {
  it('is the calculated net until a manager sets an amount', async () => {
    const { admin } = await setup();
    const res = await admin.get(period);
    expect(res.body.rows[0]).toMatchObject({
      net: 875,
      netToPay: 875,
      adjustment: null,
    });
    expect(res.body.totals).toMatchObject({ net: 875, netToPay: 875 });
  });

  it('takes the amount the manager sets, and keeps the calculated net beside it', async () => {
    const { admin } = await setup();
    const saved = await admin.post('/payroll/adjustments').send({
      ...OCTOBER,
      empId: 1,
      amount: 900,
      reason: 'Rounded up',
    });
    expect(saved.status).toBe(201);
    expect(saved.body.adjustment).toMatchObject({
      amount: 900,
      calculatedNet: 875,
      reason: 'Rounded up',
      by: 'Lina Admin',
    });

    const res = await admin.get(period);
    expect(res.body.rows[0]).toMatchObject({
      net: 875,
      netToPay: 900,
      adjustment: { amount: 900, calculatedNet: 875, reason: 'Rounded up' },
    });
    expect(res.body.totals).toMatchObject({
      net: 875,
      netToPay: 900,
      adjustedCount: 1,
    });
  });

  it('keeps every change, newest first, and can go back to the calculated net', async () => {
    const { admin } = await setup();
    const adjust = (amount: number | null, reason = '') =>
      admin
        .post('/payroll/adjustments')
        .send({ ...OCTOBER, empId: 1, amount, reason });
    await adjust(900, 'Rounded up');
    await adjust(850.456, 'Cash short');
    const back = await adjust(null, 'Mistake');
    expect(back.status).toBe(201);
    expect(back.body.history.map((h: any) => [h.amount, h.reason])).toEqual([
      [null, 'Mistake'],
      [850.46, 'Cash short'],
      [900, 'Rounded up'],
    ]);

    expect((await admin.get(period)).body.rows[0]).toMatchObject({
      netToPay: 875,
      adjustment: null,
    });
    const history = await admin.get(
      `/payroll/adjustments?start=${OCTOBER.start}&end=${OCTOBER.end}&empId=1`,
    );
    expect(history.body).toHaveLength(3);
    expect(history.body[0]).toMatchObject({ by: 'Lina Admin' });
    expect(history.body[0].at).toEqual(expect.any(String));
  });

  it('belongs to its exact period only', async () => {
    const { admin } = await setup();
    await admin
      .post('/payroll/adjustments')
      .send({ ...OCTOBER, empId: 1, amount: 900 });
    const week = await admin.get(
      '/payroll/period?start=2026-10-05&end=2026-10-11',
    );
    expect(week.body.rows[0]).toMatchObject({
      netToPay: 875,
      adjustment: null,
    });
  });

  it('lists the changes of an employee number only', async () => {
    const { admin } = await setup();
    const res = await admin.get(
      `/payroll/adjustments?start=${OCTOBER.start}&end=${OCTOBER.end}&empId=0`,
    );
    expect(res.status).toBe(400);
  });

  it('refuses a bad amount, an unknown employee and a bad period', async () => {
    const { admin } = await setup();
    const send = (body: object) =>
      admin
        .post('/payroll/adjustments')
        .send({ ...OCTOBER, empId: 1, ...body });
    expect((await send({ amount: 'lots' })).status).toBe(400);
    expect((await send({ amount: 100, empId: 99 })).status).toBe(404);
    expect((await send({ amount: 100, empId: 'x' })).status).toBe(400);
    expect((await send({ amount: 100, start: '2026-13-01' })).status).toBe(400);
  });

  it('can’t change in a closed month', async () => {
    const { admin } = await setup();
    const close = await admin.post('/payroll/closings/2026-10/close');
    expect(close.status).toBe(201);
    const res = await admin
      .post('/payroll/adjustments')
      .send({ ...OCTOBER, empId: 1, amount: 900 });
    expect(res.status).toBe(409);
  });
});
