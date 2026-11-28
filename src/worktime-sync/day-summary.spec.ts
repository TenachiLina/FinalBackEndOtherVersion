import {
  groupPunchesIntoSessions,
  type PlannedShift,
} from '../attendance/punch-sessions';
import {
  byWorkDate,
  changedDays,
  dayRange,
  dayRecords,
  hoursText,
  localTime,
} from './day-summary';

// Punches in Algerian time (UTC+1)
const punch = (local: string) => ({
  timestamp: new Date(`${local}:00+01:00`).toISOString(),
});
const evening = (workDate: string): PlannedShift => ({
  workDate,
  start: '16:00',
  end: '00:00',
  shiftId: 'evening',
});
const days = (punches: string[], planned: PlannedShift[]) =>
  byWorkDate(groupPunchesIntoSessions(punches.map(punch), planned));

const NIGHTS = [evening('2026-03-08'), evening('2026-03-09')];

describe('dayRecords', () => {
  it("keeps a clock-out after midnight on the shift's own day", () => {
    const all = days(
      [
        '2026-03-08T16:18',
        '2026-03-09T00:11',
        '2026-03-09T16:32',
        '2026-03-09T23:52',
      ],
      NIGHTS,
    );
    expect(dayRecords(all.get('2026-03-08')!, 60)).toEqual([
      {
        shiftId: 'evening',
        clockIn: '16:18',
        clockOut: '00:11',
        workHours: '07:53',
        lateMinutes: 18,
        overtimeMinutes: 11,
      },
    ]);
    expect(dayRecords(all.get('2026-03-09')!, 60)).toEqual([
      {
        shiftId: 'evening',
        clockIn: '16:32',
        clockOut: '23:52',
        workHours: '07:20',
        lateMinutes: 32,
        overtimeMinutes: 0,
      },
    ]);
  });

  it('leaves a missing time empty, with no late or overtime to count', () => {
    const all = days(['2026-03-08T00:30'], []);
    expect(dayRecords(all.get('2026-03-08')!, 60)).toEqual([
      {
        shiftId: null,
        clockIn: '00:30',
        clockOut: null,
        workHours: '00:00',
        lateMinutes: 0,
        overtimeMinutes: 0,
      },
    ]);
  });

  it('gives one record per planned shift when a day has two', () => {
    const all = days(
      [
        '2026-03-08T08:00',
        '2026-03-08T11:00',
        '2026-03-08T18:00',
        '2026-03-08T22:00',
      ],
      [
        {
          workDate: '2026-03-08',
          start: '08:00',
          end: '11:00',
          shiftId: 'am',
        },
        {
          workDate: '2026-03-08',
          start: '18:00',
          end: '22:00',
          shiftId: 'pm',
        },
      ],
    );
    expect(
      dayRecords(all.get('2026-03-08')!, 60).map((r) => [
        r.shiftId,
        r.clockIn,
        r.clockOut,
        r.workHours,
      ]),
    ).toEqual([
      ['am', '08:00', '11:00', '03:00'],
      ['pm', '18:00', '22:00', '04:00'],
    ]);
  });
});

describe('changedDays', () => {
  it('names only the days a new punch changes', () => {
    const before = days(['2026-03-08T16:18'], NIGHTS);
    const after = days(['2026-03-08T16:18', '2026-03-09T00:11'], NIGHTS);
    expect(changedDays(before, after, 60)).toEqual(['2026-03-08']);

    const later = days(
      ['2026-03-08T16:18', '2026-03-09T00:11', '2026-03-09T16:32'],
      NIGHTS,
    );
    expect(changedDays(after, later, 60)).toEqual(['2026-03-09']);
    expect(changedDays(later, later, 60)).toEqual([]);
  });
});

describe('helpers', () => {
  it('formats durations and company times, and widens a range', () => {
    expect(hoursText(473)).toBe('07:53');
    expect(localTime('2026-03-08T23:11:59.000Z', 60)).toBe('00:11');
    expect(dayRange([Date.parse('2026-03-08T23:30:00Z')], 60, 1)).toEqual({
      from: '2026-03-08',
      to: '2026-03-10',
    });
  });
});
