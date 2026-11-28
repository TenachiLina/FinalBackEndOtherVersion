// Finds worked-time records whose clock-in or clock-out disagrees with the
// machine punches (for example a night shift's clock-out after midnight saved
// again as the next day's clock-in), and rewrites them from the punches.
//
// Without --apply it only LISTS them and changes nothing. Read the list first:
// a time a manager typed by hand also shows up as a difference. Records are
// rewritten only when the punches give both a clock-in and a clock-out; the
// others are marked "check by hand". Closed months are never changed.
// Penalties, bonuses, consumption and absences are not touched. With --apply,
// the old records are copied to worktime_repair_backup first.
//
// Usage (reads MONGODB_URI from .env), after `npm run build`:
//   npm run repair:worktime -- --from=2026-11-01 --to=2026-11-30
//   npm run repair:worktime -- --from=2026-11-01 --to=2026-11-30 --employee=71
//   npm run repair:worktime -- --from=2026-11-01 --to=2026-11-30 --apply

const dns = require('dns');

dns.setServers(['1.1.1.1', '8.8.8.8']);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function options(argv) {
  const value = (name) =>
    argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const from = value('from');
  const to = value('to');
  if (!DAY.test(from ?? '') || !DAY.test(to ?? '') || from > to) {
    throw new Error('Give the period: --from=YYYY-MM-DD --to=YYYY-MM-DD');
  }
  const employee = value('employee');
  return {
    from,
    to,
    employee: employee ? Number(employee) : null,
    apply: argv.includes('--apply'),
  };
}

const times = (t) => `${t.clockIn ?? '--:--'} -> ${t.clockOut ?? '--:--'}`;

async function main() {
  const { from, to, employee, apply } = options(process.argv.slice(2));

  const { NestFactory } = require('@nestjs/core');
  const { getConnectionToken } = require('@nestjs/mongoose');
  const { AppModule } = require('../dist/app.module');
  const {
    WorktimeSyncService,
  } = require('../dist/worktime-sync/worktime-sync.service');
  const { runForCompany } = require('../dist/tenancy/tenant-context');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error'],
  });
  try {
    const db = app.get(getConnectionToken()).db;
    const sync = app.get(WorktimeSyncService);
    console.log(
      `Database "${db.databaseName}", ${from} to ${to}: ` +
        (apply ? 'REPAIRING' : 'listing only, nothing is changed'),
    );

    let found = 0;
    let repaired = 0;
    for (const company of await db.collection('companies').find().toArray()) {
      // Mongoose queries run when awaited: await inside the company's context
      await runForCompany(String(company._id), async () => {
        const list = (await sync.findMismatches(from, to)).filter(
          (m) => employee === null || m.empNumber === employee,
        );
        if (!list.length) return;
        console.log(`\n${company.name}`);
        for (const m of list) {
          found++;
          let result = m.repairable ? '' : '  [check by hand]';
          if (apply && m.repairable) {
            const { ObjectId } = require('mongoose').Types;
            const old = await db
              .collection('worktime')
              .findOne({ _id: new ObjectId(m.recordId) });
            await db.collection('worktime_repair_backup').insertOne({
              recordId: old._id,
              savedAt: new Date(),
              record: old,
            });
            const done = await sync.repair(m);
            if (done) repaired++;
            result = done ? '  [repaired]' : '  [month closed, not changed]';
          }
          console.log(
            `  ${m.date}  #${m.empNumber}  saved ${times(m.saved)} (${m.saved.workHours})` +
              `  punches ${times(m.punches)} (${m.punches.workHours})${result}`,
          );
        }
      });
    }
    console.log(
      `\n${found} record(s) differ` + (apply ? `, ${repaired} repaired.` : '.'),
    );
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
