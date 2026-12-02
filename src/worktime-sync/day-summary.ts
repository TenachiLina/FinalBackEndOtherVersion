import {
  localDate,
  punchInstant,
  sessionMinutes,
  shiftBounds,
  type PunchSession,
} from '../attendance/punch-sessions';

// What the punches say a work day's record should hold. Pure: used both when
// a punch changes and by the repair of old records.

export interface Punch {
  timestamp: string;
  /** "in" or "out" when a manager said so (see punch-sessions.ts) */
  punchType?: 'in' | 'out' | null;
}

export interface DaySummary {
  shiftId: string | null;
  clockIn: string | null; // "HH:MM", company time
  clockOut: string | null;
  workHours: string; // "HH:MM"
  lateMinutes: number;
  overtimeMinutes: number;
}

const MINUTE = 60 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');

export const hoursText = (minutes: number) =>
  `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

/** "HH:MM" on the company's clock. */
export function localTime(timestamp: string, offsetMinutes: number): string {
  const at = punchInstant(timestamp, offsetMinutes);
  return new Date(at + offsetMinutes * MINUTE).toISOString().slice(11, 16);
}

/** One day's sessions (oldest first) as a single record. */
export function summarize(
  sessions: PunchSession<Punch>[],
  offsetMinutes: number,
): DaySummary {
  const first = sessions[0];
  const last = sessions[sessions.length - 1];
  const minute = (p: Punch) =>
    Math.floor(punchInstant(p.timestamp, offsetMinutes) / MINUTE);
  const late =
    first.shift && first.clockIn
      ? minute(first.clockIn) -
        shiftBounds(first.shift, offsetMinutes).start / MINUTE
      : 0;
  const overtime =
    last.shift && last.clockOut
      ? minute(last.clockOut) -
        shiftBounds(last.shift, offsetMinutes).end / MINUTE
      : 0;
  return {
    shiftId: first.shift?.shiftId ?? null,
    clockIn: first.clockIn
      ? localTime(first.clockIn.timestamp, offsetMinutes)
      : null,
    clockOut: last.clockOut
      ? localTime(last.clockOut.timestamp, offsetMinutes)
      : null,
    workHours: hoursText(
      sessions.reduce((n, s) => n + sessionMinutes(s, offsetMinutes), 0),
    ),
    lateMinutes: Math.max(0, late),
    overtimeMinutes: Math.max(0, overtime),
  };
}

/** Sessions by work day. Punches with an unreadable time are left out. */
export function byWorkDate(
  sessions: PunchSession<Punch>[],
): Map<string, PunchSession<Punch>[]> {
  const days = new Map<string, PunchSession<Punch>[]>();
  for (const s of sessions) {
    days.set(s.workDate, [...(days.get(s.workDate) ?? []), s]);
  }
  return days;
}

/**
 * The records a day should have: one per shift when the employee worked
 * several planned shifts that day (as the Clock-in page keeps them),
 * otherwise one for the whole day.
 */
export function dayRecords(
  sessions: PunchSession<Punch>[],
  offsetMinutes: number,
): DaySummary[] {
  const shifts = [...new Set(sessions.map((s) => s.shift?.shiftId))];
  if (shifts.length > 1 && shifts.every(Boolean)) {
    return shifts.map((id) =>
      summarize(
        sessions.filter((s) => s.shift?.shiftId === id),
        offsetMinutes,
      ),
    );
  }
  return [summarize(sessions, offsetMinutes)];
}

/**
 * The work days whose record differs because punches were added or removed.
 * Only those days are rewritten, so a day a manager corrected by hand is left
 * alone until its own punches change.
 */
export function changedDays(
  before: Map<string, PunchSession<Punch>[]>,
  after: Map<string, PunchSession<Punch>[]>,
  offsetMinutes: number,
): string[] {
  const text = (s?: PunchSession<Punch>[]) =>
    s ? JSON.stringify(dayRecords(s, offsetMinutes)) : '';
  return [...new Set([...before.keys(), ...after.keys()])]
    .filter((day) => text(before.get(day)) !== text(after.get(day)))
    .sort();
}

/** The company's days from `from` to `to` around the given instants. */
export function dayRange(
  instants: number[],
  offsetMinutes: number,
  margin: number,
): { from: string; to: string } {
  const day = 24 * 60 * MINUTE;
  return {
    from: localDate(Math.min(...instants) - margin * day, offsetMinutes),
    to: localDate(Math.max(...instants) + margin * day, offsetMinutes),
  };
}
