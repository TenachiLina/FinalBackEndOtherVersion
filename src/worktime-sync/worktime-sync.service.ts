import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  groupPunchesIntoSessions,
  localDate,
  plannedShiftsByEmployee,
  type PlannedShift,
  type PlanningLike,
} from '../attendance/punch-sessions';
import {
  RawAttendanceLog,
  RawAttendanceLogDocument,
} from '../attendance/raw-attendance-log.schema';
import { CompaniesService } from '../companies/companies.service';
import { Employee, EmployeeDocument } from '../employees/employee.shema';
import { PlanningService } from '../planning/planning.service';
import { currentCompanyId } from '../tenancy/tenant-context';
import { WorktimeService } from '../worktime/worktime.service';
import {
  byWorkDate,
  changedDays,
  dayRange,
  dayRecords,
  type DaySummary,
  type Punch,
} from './day-summary';

/** A punch that was added, edited or deleted. */
export interface PunchChange {
  deviceUserId: string;
  added?: Date;
  removed?: Date;
  /** The removed punch's type, so a change of type alone is seen */
  removedType?: 'in' | 'out' | null;
}

/** A saved record that disagrees with the punches. */
export interface Mismatch {
  empNumber: number;
  date: string;
  recordId: string;
  saved: { clockIn: string | null; clockOut: string | null; workHours: string };
  punches: DaySummary;
  /** The punches give both times, so the repair may rewrite the record. */
  repairable: boolean;
}

// Punches this many days around a change are read: enough for a session to be
// complete (a night shift ends the next day).
const MARGIN_DAYS = 3;

// A punch also fills in this many past days of the employee that have punches
// but no record (see fillMissing)
const FILL_BACK_DAYS = 35;
// ...and every employee's, at most this often per company
const FILL_EVERY_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const offsetMinutesOf = (utcOffset?: string) => {
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(utcOffset || '+01:00');
  if (!m) return 60;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
};

const cleanId = (id: unknown) =>
  String(id ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();

const time = (t?: string | null) => (t ? t.slice(0, 5) : null);

/**
 * Keeps the worktime records (what payroll and the employee app read) in step
 * with the punches. The punches are grouped into sessions on the planned
 * shifts, exactly as Clock-in History does.
 *
 * Penalties, bonuses, consumption, absence comments and backups are never
 * touched, a day marked absent is left to the manager, and a closed month is
 * refused by WorktimeService.
 */
@Injectable()
export class WorktimeSyncService {
  private readonly logger = new Logger(WorktimeSyncService.name);

  constructor(
    @InjectModel(RawAttendanceLog.name)
    private readonly rawLogModel: Model<RawAttendanceLogDocument>,
    @InjectModel(Employee.name)
    private readonly employeeModel: Model<EmployeeDocument>,
    private readonly worktimeService: WorktimeService,
    private readonly planningService: PlanningService,
    private readonly companiesService: CompaniesService,
  ) {}

  /**
   * Call after punches are saved, edited or deleted. Never throws: the punch
   * is already saved, and a failure here must not undo or refuse it.
   */
  async punchesChanged(changes: PunchChange[]): Promise<void> {
    const byEmployee = new Map<string, PunchChange[]>();
    for (const change of changes) {
      const id = cleanId(change.deviceUserId);
      byEmployee.set(id, [...(byEmployee.get(id) ?? []), change]);
    }
    for (const [id, own] of byEmployee) {
      try {
        await this.syncEmployee(id, own);
      } catch (err) {
        this.logger.error(
          `Couldn't update the worked time of employee ${id}`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }
    await this.fillEveryoneNowAndThen();
  }

  /** When each company last filled everyone's missing days (see below). */
  private readonly lastFill = new Map<string, number>();

  /**
   * Any punch also fills the missing days of every employee of the company
   * for the last FILL_BACK_DAYS, at most once every FILL_EVERY_MS: nobody has
   * to run it, and a day nobody saved (or worked before the employee was
   * added) reaches payroll by itself. Never throws.
   */
  private async fillEveryoneNowAndThen() {
    const company = currentCompanyId() ?? '';
    const now = Date.now();
    if (now - (this.lastFill.get(company) ?? 0) < FILL_EVERY_MS) return;
    this.lastFill.set(company, now);
    try {
      const offset = await this.offsetMinutes();
      const created = await this.fillMissing(
        localDate(now - FILL_BACK_DAYS * DAY_MS, offset),
        localDate(now, offset),
      );
      if (created.length) {
        this.logger.log(
          `Filled ${created.length} missing day(s) of worked time`,
        );
      }
    } catch (err) {
      this.logger.error(
        "Couldn't fill the missing days of worked time",
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  private async syncEmployee(deviceUserId: string, changes: PunchChange[]) {
    const empNumber = Number(deviceUserId);
    if (!deviceUserId || !Number.isInteger(empNumber)) return;
    if (!(await this.employeeModel.exists({ empNumber }))) return;

    const added = changes.flatMap((c) => (c.added ? [c.added.getTime()] : []));
    const removedPunches = changes.flatMap((c) =>
      c.removed
        ? [{ at: c.removed.getTime(), punchType: c.removedType ?? null }]
        : [],
    );
    const removed = removedPunches.map((p) => p.at);
    if (!added.length && !removed.length) return;

    const offset = await this.offsetMinutes();
    const range = dayRange([...added, ...removed], offset, MARGIN_DAYS);
    const current = (await this.punches(range, offset, deviceUserId)).get(
      deviceUserId,
    );
    const now = current ?? [];
    // The punches as they were before this change
    const previous = [...now];
    for (const at of added) {
      const i = previous.findIndex((p) => Date.parse(p.timestamp) === at);
      if (i >= 0) previous.splice(i, 1);
    }
    previous.push(
      ...removedPunches.map(({ at, punchType }) => ({
        timestamp: new Date(at).toISOString(),
        punchType,
      })),
    );

    const planned = (await this.planned(range)).get(String(empNumber)) ?? [];
    const before = this.sessions(previous, planned, offset);
    const after = this.sessions(now, planned, offset);
    for (const date of changedDays(before, after, offset)) {
      const sessions = after.get(date);
      await this.saveDay(
        empNumber,
        date,
        sessions ? dayRecords(sessions, offset) : [],
      );
    }

    // Days worked before the employee existed in the app (or before the
    // server kept the records itself) have punches but no record: payroll
    // would skip them. The employee's last weeks are filled in here.
    const today = Date.now();
    await this.fillMissing(
      localDate(today - FILL_BACK_DAYS * DAY_MS, offset),
      localDate(today, offset),
      empNumber,
    );
  }

  /**
   * Creates the record of every day between `from` and `to` (YYYY-MM-DD,
   * both included) that has punches but no record, from the punches. Days
   * with a record (a manager's, an absence…) and days still in progress are
   * left alone; a closed month is refused by WorktimeService. `empNumber`
   * limits it to one employee. Returns the days created.
   */
  async fillMissing(
    from: string,
    to: string,
    empNumber?: number,
  ): Promise<{ empNumber: number; date: string }[]> {
    const offset = await this.offsetMinutes();
    const range = dayRange(
      [Date.parse(`${from}T12:00:00Z`), Date.parse(`${to}T12:00:00Z`)],
      offset,
      MARGIN_DAYS,
    );
    const only = empNumber === undefined ? {} : { empNumber };
    const [punches, planned, employees, records] = await Promise.all([
      this.punches(
        range,
        offset,
        empNumber === undefined ? undefined : String(empNumber),
      ),
      this.planned(range),
      this.employeeModel.find(only).select('empNumber').lean().exec(),
      this.worktimeService.findForReport({
        start: range.from,
        end: range.to,
        ...(empNumber === undefined ? {} : { emp_id: empNumber }),
      }),
    ]);
    const saved = new Set(
      records.map(
        (r) => `${Number(r.emp_id)}|${r.work_date?.toISOString().slice(0, 10)}`,
      ),
    );
    const created: { empNumber: number; date: string }[] = [];
    for (const employee of employees) {
      const number = Number(employee.empNumber);
      const key = String(number);
      const days = this.sessions(
        punches.get(key) ?? [],
        planned.get(key) ?? [],
        offset,
      );
      for (const [date, sessions] of days) {
        if (date < from || date > to || saved.has(`${number}|${date}`)) {
          continue;
        }
        if (sessions.some((s) => s.open)) continue;
        await this.saveDay(number, date, dayRecords(sessions, offset));
        created.push({ empNumber: number, date });
      }
    }
    return created.sort(
      (a, b) => a.date.localeCompare(b.date) || a.empNumber - b.empNumber,
    );
  }

  private async saveDay(empNumber: number, date: string, wanted: DaySummary[]) {
    const records = await this.worktimeService.findAll({
      emp_id: empNumber,
      work_date: date,
    });

    try {
      // Every punch of the day was removed: the times go, the rest stays
      if (!wanted.length) {
        for (const r of records) {
          if (r.absent) continue;
          await this.worktimeService.update(String(r._id), {
            clock_in: null,
            clock_out: null,
            work_hours: '00:00',
            late_minutes: '0',
            overtime_minutes: '0',
          });
        }
        return;
      }

      for (const day of wanted) {
        const record =
          records.find((r) => (r.shift_id ?? null) === day.shiftId) ??
          // One record for the day, whatever shift it was saved with
          (wanted.length === 1 && records.length === 1 ? records[0] : null);
        if (record?.absent) continue;
        const values = this.values(day);
        if (record) {
          await this.worktimeService.update(String(record._id), {
            ...values,
            ...(day.shiftId ? { shift_id: day.shiftId } : {}),
          });
        } else if (wanted.length > 1 || !records.length) {
          await this.worktimeService.create({
            emp_id: empNumber,
            work_date: new Date(date),
            ...(day.shiftId ? { shift_id: day.shiftId } : {}),
            ...values,
          });
        }
      }
    } catch (err) {
      // A closed month keeps its hours; anything else is logged by the caller
      if ((err as { status?: number })?.status !== 409) throw err;
      this.logger.warn(
        `Worked time of employee ${empNumber} on ${date} not changed: the month is closed`,
      );
    }
  }

  private values(day: DaySummary) {
    return {
      clock_in: day.clockIn,
      clock_out: day.clockOut,
      work_hours: day.workHours,
      late_minutes: String(day.lateMinutes),
      overtime_minutes: String(day.overtimeMinutes),
    };
  }

  // ── Repair of records saved before (scripts/repair-worktime.js) ─────────

  /**
   * Saved records between two days (YYYY-MM-DD, both included) whose clock-in
   * or clock-out is not what the punches say. Reads only. Days without
   * punches, days marked absent and days still in progress are not listed.
   */
  async findMismatches(from: string, to: string): Promise<Mismatch[]> {
    const offset = await this.offsetMinutes();
    const records = await this.worktimeService.findForReport({
      start: from,
      end: to,
    });
    if (!records.length) return [];

    const range = dayRange(
      [Date.parse(`${from}T12:00:00Z`), Date.parse(`${to}T12:00:00Z`)],
      offset,
      MARGIN_DAYS,
    );
    const [punches, planned] = await Promise.all([
      this.punches(range, offset),
      this.planned(range),
    ]);
    const sessions = new Map<string, ReturnType<typeof byWorkDate>>();
    const result: Mismatch[] = [];

    for (const record of records) {
      const empNumber = Number(record.emp_id);
      const key = String(empNumber);
      if (record.absent || !record.work_date) continue;
      if (!sessions.has(key)) {
        sessions.set(
          key,
          this.sessions(punches.get(key) ?? [], planned.get(key) ?? [], offset),
        );
      }
      const date = record.work_date.toISOString().slice(0, 10);
      const day = sessions.get(key)!.get(date);
      if (!day || day.some((s) => s.open)) continue;

      const wanted = dayRecords(day, offset);
      const match =
        wanted.find((w) => w.shiftId === (record.shift_id ?? null)) ??
        (wanted.length === 1 ? wanted[0] : null);
      if (!match) continue;
      const saved = {
        clockIn: time(record.clock_in),
        clockOut: time(record.clock_out),
        workHours: record.work_hours ?? '00:00',
      };
      if (
        saved.clockIn === match.clockIn &&
        saved.clockOut === match.clockOut
      ) {
        continue;
      }
      result.push({
        empNumber,
        date,
        recordId: String(record._id),
        saved,
        punches: match,
        repairable: !!match.clockIn && !!match.clockOut,
      });
    }
    return result.sort(
      (a, b) => a.date.localeCompare(b.date) || a.empNumber - b.empNumber,
    );
  }

  /**
   * Rewrites one mismatched record from the punches. False when it was left
   * alone: a time is missing in the punches, or the month is closed.
   */
  async repair(mismatch: Mismatch): Promise<boolean> {
    if (!mismatch.repairable) return false;
    try {
      await this.worktimeService.update(
        mismatch.recordId,
        this.values(mismatch.punches),
      );
      return true;
    } catch (err) {
      if ((err as { status?: number })?.status !== 409) throw err;
      return false;
    }
  }

  // ── Reading punches and planning ───────────────────────────────────────

  private async offsetMinutes() {
    const id = currentCompanyId();
    const company = id ? await this.companiesService.findById(id) : null;
    return offsetMinutesOf(company?.settings?.utcOffset);
  }

  /** Punches of the days in the range, by employee number. */
  private async punches(
    { from, to }: { from: string; to: string },
    offsetMinutes: number,
    deviceUserId?: string,
  ): Promise<Map<string, Punch[]>> {
    const shift = offsetMinutes * 60_000;
    const logs = await this.rawLogModel
      .find({
        timestamp: {
          $gte: new Date(Date.parse(`${from}T00:00:00.000Z`) - shift),
          $lte: new Date(Date.parse(`${to}T23:59:59.999Z`) - shift),
        },
        ...(deviceUserId ? { deviceUserId } : {}),
      })
      .select('deviceUserId timestamp punchType')
      .sort({ timestamp: 1 })
      .lean()
      .exec();
    const byEmployee = new Map<string, Punch[]>();
    for (const log of logs) {
      const key = cleanId(log.deviceUserId);
      byEmployee.set(key, [
        ...(byEmployee.get(key) ?? []),
        {
          timestamp: log.timestamp.toISOString(),
          punchType: log.punchType ?? null,
        },
      ]);
    }
    return byEmployee;
  }

  /** Planned shifts in the range, by employee number. */
  private async planned({
    from,
    to,
  }: {
    from: string;
    to: string;
  }): Promise<Map<string, PlannedShift[]>> {
    const records = await this.planningService.findAll({ from, to });
    return plannedShiftsByEmployee(records as unknown as PlanningLike[]);
  }

  private sessions(
    punches: Punch[],
    planned: PlannedShift[],
    offsetMinutes: number,
  ) {
    return byWorkDate(
      groupPunchesIntoSessions(punches, planned, { offsetMinutes }),
    );
  }
}
