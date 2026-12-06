import { api, createTestApp, type TestApp } from './helpers/app';
import { loginAs, seeder, unknownId } from './helpers/seed';

// Emailing an employee's sign-in details from the Users page: sent by the
// server (SMTP or Brevo) to the account's own address only, never written
// to the activity log, refused when sending is not set up.

const sendMail = jest.fn();
const createTransport = jest.fn<{ sendMail: jest.Mock }, [unknown]>(() => ({
  sendMail,
}));
jest.mock('nodemailer', () => ({
  createTransport: (options: unknown) => createTransport(options),
}));

const MAIL_ENV = [
  'BREVO_API_KEY',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASS',
  'MAIL_FROM',
  'MAIL_FROM_NAME',
];
const realFetch = global.fetch;

let t: TestApp;
let seed: ReturnType<typeof seeder>;

beforeAll(async () => {
  t = await createTestApp();
  seed = seeder(t);
});
afterAll(() => t.close());
afterEach(() => {
  for (const key of MAIL_ENV) delete process.env[key];
  global.fetch = realFetch;
  sendMail.mockReset();
  createTransport.mockClear();
});

const smtp = () =>
  Object.assign(process.env, {
    SMTP_HOST: 'smtp.test.dz',
    SMTP_PORT: '465',
    SMTP_USER: 'restaurant@test.dz',
    SMTP_PASS: 'app-pass',
  });

async function setup() {
  const company = await seed.company();
  const admin = await loginAs(t, await seed.user('admin', company.id));
  const staff = await seed.user('manager', company.id);
  return { company, admin, staff };
}

const message = {
  subject: 'Votre compte InOuty',
  text: 'Mot de passe provisoire : Xvxpwk-9269',
};

describe('GET /users/email-status', () => {
  it('says whether the server can send emails', async () => {
    const { admin } = await setup();
    expect((await admin.get('/users/email-status')).body).toEqual({
      available: false,
    });
    smtp();
    expect((await admin.get('/users/email-status')).body).toEqual({
      available: true,
    });
  });
});

describe('POST /users/:id/email', () => {
  it("sends over SMTP to the account's own address, and logs no text", async () => {
    smtp();
    sendMail.mockResolvedValue({});
    const { admin, staff, company } = await setup();

    const res = await admin
      .post(`/users/${staff.id}/email`)
      // An address sent by the browser is ignored
      .send({ ...message, to: 'someone@else.dz' });
    expect(res.status).toBe(204);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.test.dz',
        port: 465,
        secure: true,
        auth: { user: 'restaurant@test.dz', pass: 'app-pass' },
      }),
    );
    expect(sendMail).toHaveBeenCalledWith({
      from: { name: 'InOuty', address: 'restaurant@test.dz' },
      to: staff.email,
      subject: 'Votre compte InOuty',
      text: message.text,
    });

    let entry: any;
    for (let i = 0; i < 50 && !entry; i++) {
      [entry] = await seed.find(company.id, 'AuditLog', {
        action: 'user.emailSignIn',
      });
      if (!entry) await new Promise((r) => setTimeout(r, 25));
    }
    expect(entry).toMatchObject({ success: true, targetId: staff.id });
    expect(JSON.stringify(entry)).not.toContain('Xvxpwk');
  });

  it('sends through Brevo when its key is set, from MAIL_FROM', async () => {
    Object.assign(process.env, {
      BREVO_API_KEY: 'brevo-key',
      MAIL_FROM: 'no-reply@test.dz',
      MAIL_FROM_NAME: 'Pizzeria',
    });
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 201 });
    global.fetch = fetchMock as unknown as typeof fetch;
    const { admin, staff } = await setup();

    const res = await admin.post(`/users/${staff.id}/email`).send(message);
    expect(res.status).toBe(204);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.headers['api-key']).toBe('brevo-key');
    expect(JSON.parse(init.body)).toEqual({
      sender: { name: 'Pizzeria', email: 'no-reply@test.dz' },
      to: [{ email: staff.email }],
      subject: 'Votre compte InOuty',
      textContent: message.text,
    });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('says so when the email service refuses it', async () => {
    process.env.BREVO_API_KEY = 'bad-key';
    process.env.MAIL_FROM = 'no-reply@test.dz';
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 401 }) as unknown as typeof fetch;
    const { admin, staff } = await setup();

    const res = await admin
      .post(`/users/${staff.id}/email`)
      .set('Accept-Language', 'fr')
      .send(message);
    expect(res.status).toBe(502);
    expect(res.body.message).toBe(
      "L'e-mail n'a pas pu être envoyé. Réessayez plus tard ou envoyez le message autrement.",
    );
  });

  it('says so when the SMTP server fails', async () => {
    smtp();
    delete process.env.SMTP_PORT; // 587, not secure
    sendMail.mockRejectedValue(new Error('auth failed'));
    const { admin, staff } = await setup();

    const res = await admin.post(`/users/${staff.id}/email`).send(message);
    expect(res.status).toBe(502);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ port: 587, secure: false }),
    );
  });

  it('sends without a login when the SMTP server needs none', async () => {
    Object.assign(process.env, {
      SMTP_HOST: 'relay.test.dz',
      MAIL_FROM: 'no-reply@test.dz',
    });
    sendMail.mockResolvedValue({});
    const { admin, staff } = await setup();

    expect(
      (await admin.post(`/users/${staff.id}/email`).send(message)).status,
    ).toBe(204);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ auth: undefined }),
    );
  });

  it('is refused while sending is not set up', async () => {
    const { admin, staff } = await setup();
    const res = await admin.post(`/users/${staff.id}/email`).send(message);
    expect(res.status).toBe(503);
    expect(res.body.message).toBe('Sending emails is not set up on the server');
  });

  it('needs a subject and a short enough message', async () => {
    smtp();
    const { admin, staff } = await setup();
    const send = (body: object) =>
      admin.post(`/users/${staff.id}/email`).send(body);

    for (const body of [
      {},
      { subject: ' ', text: 'x' },
      { subject: 'x', text: 5 },
    ]) {
      const res = await send(body);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Write a subject and a message');
    }
    const long = await send({ subject: 'x', text: 'y'.repeat(5001) });
    expect(long.status).toBe(400);
    expect(long.body.message).toBe('The message is too long');
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("only reaches the company's own accounts, for admins only", async () => {
    smtp();
    const { admin, company } = await setup();
    const other = await seed.user('manager', (await seed.company()).id);
    for (const id of [other.id, unknownId(), 'not-an-id']) {
      expect(
        (await admin.post(`/users/${id}/email`).send(message)).status,
      ).toBe(404);
    }

    const manager = await loginAs(t, await seed.user('manager', company.id));
    expect(
      (await manager.post(`/users/${other.id}/email`).send(message)).status,
    ).toBe(403);
    expect((await api(t.app).get('/users/email-status')).status).toBe(401);
    expect(sendMail).not.toHaveBeenCalled();
  });
});
