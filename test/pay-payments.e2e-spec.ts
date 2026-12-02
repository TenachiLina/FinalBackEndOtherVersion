import { createTestApp, type TestApp } from './helpers/app';
import { loginAs, seeder } from './helpers/seed';

// Whether a salary was given, and on which day. Every mark is kept, and it
// can be made after the month is closed: paying comes after closing.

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
    baseSalary: 52000,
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

describe('salary given', () => {
  it('is not given until marked', async () => {
    const { admin } = await setup();
    const res = await admin.get(period);
    expect(res.body.rows[0]).toMatchObject({ payment: null });
    expect(res.body.totals).toMatchObject({ paidCount: 0, paidAmount: 0 });
  });

  it('is marked with its day and the net to pay then', async () => {
    const { admin } = await setup();
    await admin
      .post('/payroll/adjustments')
      .send({ ...OCTOBER, empId: 1, amount: 900, reason: 'Rounded' });
    const marked = await admin
      .post('/payroll/payments')
      .send({ ...OCTOBER, empId: 1, paidOn: '2026-11-03' });
    expect(marked.status).toBe(201);
    expect(marked.body.payment).toMatchObject({
      paidOn: '2026-11-03',
      amount: 900,
      by: 'Lina Admin',
    });
    const res = await admin.get(period);
    expect(res.body.rows[0].payment).toMatchObject({
      paidOn: '2026-11-03',
      amount: 900,
    });
    expect(res.body.totals).toMatchObject({ paidCount: 1, paidAmount: 900 });
  });

  it('keeps every mark, newest first, and can be taken back', async () => {
    const { admin } = await setup();
    const mark = (paidOn: string | null) =>
      admin.post('/payroll/payments').send({ ...OCTOBER, empId: 1, paidOn });
    await mark('2026-11-03');
    await mark('2026-11-04');
    const back = await mark(null);
    expect(back.body.history.map((h: any) => h.paidOn)).toEqual([
      null,
      '2026-11-04',
      '2026-11-03',
    ]);
    expect((await admin.get(period)).body.rows[0].payment).toBeNull();
    const history = await admin.get(
      `/payroll/payments?start=${OCTOBER.start}&end=${OCTOBER.end}&empId=1`,
    );
    expect(history.body).toHaveLength(3);
  });

  it('can be marked in a closed month, and shows on its frozen payroll', async () => {
    const { admin } = await setup();
    expect((await admin.post('/payroll/closings/2026-10/close')).status).toBe(
      201,
    );
    const marked = await admin
      .post('/payroll/payments')
      .send({ ...OCTOBER, empId: 1, paidOn: '2026-11-05' });
    expect(marked.status).toBe(201);
    expect(marked.body.payment).toMatchObject({ amount: 875 });
    const res = await admin.get(period);
    expect(res.body.closed).toBe(true);
    expect(res.body.rows[0].payment).toMatchObject({ paidOn: '2026-11-05' });
  });

  it('records 0 for an employee outside the frozen payroll of a closed month', async () => {
    const { company, admin } = await setup();
    expect((await admin.post('/payroll/closings/2026-10/close')).status).toBe(
      201,
    );
    // Hired after the month closed: not in its frozen payroll
    await seed.employee(company.id, { empNumber: 2, firstName: 'Sara' });
    const marked = await admin
      .post('/payroll/payments')
      .send({ ...OCTOBER, empId: 2, paidOn: '2026-11-05' });
    expect(marked.status).toBe(201);
    expect(marked.body.payment).toMatchObject({ amount: 0 });
  });

  it('lists the marks of an employee number only', async () => {
    const { admin } = await setup();
    const res = await admin.get(
      `/payroll/payments?start=${OCTOBER.start}&end=${OCTOBER.end}&empId=x`,
    );
    expect(res.status).toBe(400);
  });

  it('refuses a bad day and an unknown employee', async () => {
    const { admin } = await setup();
    const send = (body: object) =>
      admin
        .post('/payroll/payments')
        .send({ ...OCTOBER, empId: 1, paidOn: '2026-11-03', ...body });
    expect((await send({ paidOn: '2026-02-30' })).status).toBe(400);
    expect((await send({ paidOn: 'today' })).status).toBe(400);
    expect((await send({ empId: 99 })).status).toBe(404);
    expect((await send({ empId: 'x' })).status).toBe(400);
  });
});
