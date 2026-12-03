import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';

import { AttendanceDeviceService } from '../attendance-device/attendance-device.service';
import { CompaniesService } from '../companies/companies.service';
import { currentCompanyId } from '../tenancy/tenant-context';

import {
  Employee,
  EmployeeDocument,
} from '../employees/employee.shema';

import {
  RawAttendanceLog,
  RawAttendanceLogDocument,
} from './raw-attendance-log.schema';
import {
  WorktimeSyncService,
  type PunchChange,
} from '../worktime-sync/worktime-sync.service';

/**
 * node-zklib reads the machine's clock (the company's local time) and builds a
 * Date in the server's own time zone, so on a UTC server 15:00 in Algeria came
 * out as 15:00Z, one hour late. Read the wall-clock parts back and attach the
 * company's offset to get the real instant, the same one the ADMS push stores
 * (src/zkteco), so a punch pulled by Sync and pushed by the machine match.
 */
export function machineTimeToUtc(
  recordTime: unknown,
  offset: string,
): Date {
  const local = new Date(recordTime as string | number | Date);
  if (Number.isNaN(local.getTime())) return local;

  const pad = (n: number) => String(n).padStart(2, '0');
  return new Date(
    `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}` +
      `T${pad(local.getHours())}:${pad(local.getMinutes())}:${pad(local.getSeconds())}` +
      offset,
  );
}

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(
    AttendanceService.name,
  );

  constructor(
    @InjectModel(RawAttendanceLog.name)
    private rawLogModel: Model<RawAttendanceLogDocument>,

    @InjectModel(Employee.name)
    private employeeModel: Model<EmployeeDocument>,

    private deviceService: AttendanceDeviceService,

    private companiesService: CompaniesService,

    private worktimeSync: WorktimeSyncService,
  ) {}

  // The company's clock, as in "+01:00"; Algeria when it can't be read
  private async utcOffset() {
    const companyId = currentCompanyId();
    const company = companyId
      ? await this.companiesService.findById(companyId)
      : null;
    const offset = company?.settings?.utcOffset ?? '';

    return /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : '+01:00';
  }

 async updateDeviceLog(id: string, timestamp: string, punchType?: unknown) {
  if (!Types.ObjectId.isValid(id)) {
    throw new BadRequestException('Invalid attendance log ID');
  }

  const date = new Date(timestamp);

  if (!timestamp || Number.isNaN(date.getTime())) {
    throw new BadRequestException('Invalid timestamp');
  }

  const type = readPunchType(punchType);

  const before = await this.rawLogModel.findById(id).lean().exec();

  const updatedLog = await this.rawLogModel
    .findByIdAndUpdate(
      id,
      {
        $set: {
          timestamp: date,
          // Left as it was when the request doesn't say
          ...(type !== undefined ? { punchType: type } : {}),
        },
      },
      { new: true, runValidators: true },
    )
    .exec();

  if (!updatedLog) {
    throw new NotFoundException('Attendance log not found');
  }

  await this.worktimeSync.punchesChanged([
    {
      deviceUserId: updatedLog.deviceUserId,
      added: updatedLog.timestamp,
      removed: before?.timestamp,
      removedType: before?.punchType ?? null,
    },
  ]);

  return {
    status: 'success',
    message: 'Attendance time updated successfully',
    data: updatedLog,
  };
}

  // ============================================================
  // SYNC LOGS FROM THE PHYSICAL ATTENDANCE DEVICE
  // ============================================================

  async syncLogs() {
    const logs =
      await this.deviceService.getAttendanceLogs();

    let newCount = 0;
    const newPunches: PunchChange[] = [];
    let skippedCount = 0;
    const offset = await this.utcOffset();

    for (const log of logs) {
      const deviceUserId = String(log.deviceUserId ?? '');
      const timestamp = machineTimeToUtc(log.recordTime, offset);

      if (
        !deviceUserId ||
        Number.isNaN(timestamp.getTime())
      ) {
        this.logger.warn(
          'Skipping invalid log entry',
          log,
        );

        skippedCount++;

        continue;
      }

      // A punch is known by employee + machine time: the machine's record
      // number (userSn) starts again at 1 when its log is cleared. The time is
      // kept in the id because a manager can correct the punch's timestamp, and
      // that punch must not come back on the next sync. Punches saved before
      // this have the record number as id: those match on the timestamp.
      const deviceLogId = `${deviceUserId}-${timestamp.getTime()}`;
      // Punches synced before the UTC fix were saved with the machine's local
      // time read as UTC (one hour late in Algeria): match those too, or every
      // punch still on the machine would come back as a duplicate.
      const legacyTimestamp = new Date(log.recordTime);
      const legacyDeviceLogId = `${deviceUserId}-${legacyTimestamp.getTime()}`;

      const exists =
        await this.rawLogModel.findOne({
          $or: [
            { deviceLogId },
            { deviceUserId, timestamp },
            { deviceLogId: legacyDeviceLogId },
            { deviceUserId, timestamp: legacyTimestamp },
          ],
        });

      if (!exists) {
        await this.rawLogModel.create({
          deviceUserId,
          timestamp,
          deviceLogId,
          processed: false,
        });

        newCount++;
        newPunches.push({ deviceUserId, added: timestamp });
      }
    }

    await this.worktimeSync.punchesChanged(newPunches);

    this.logger.log(
      `Sync complete — ${newCount} new logs saved out of ${logs.length} total, ${skippedCount} skipped`,
    );
  }

  // ============================================================
  // MANUAL PUNCH
  // ============================================================

  /**
   * `syncWorktime: false` is for the kiosk, which saves the day's record
   * itself from the button pressed.
   */
 async createDeviceLog(data: {
  deviceUserId: string;
  timestamp: string;
  processed?: boolean;
  punchType?: unknown;
}, { syncWorktime = true }: { syncWorktime?: boolean } = {}) {
  const deviceUserId = String(data.deviceUserId ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim();

  const timestamp = new Date(data.timestamp);

  if (!deviceUserId) {
    throw new BadRequestException(
      "deviceUserId is required",
    );
  }

  if (Number.isNaN(timestamp.getTime())) {
    throw new BadRequestException(
      "Invalid timestamp",
    );
  }

  // Generate a unique ID for manually-created punches.
  // Device punches use the employee and the machine's time as deviceLogId.
  const deviceLogId = `manual-${Date.now()}-${Math.random()
    .toString(36)
    .substring(2, 8)}`;

  const log = await this.rawLogModel.create({
    deviceUserId,
    timestamp,
    deviceLogId,
    processed: data.processed ?? false,
    punchType: readPunchType(data.punchType) ?? null,
  });

  this.logger.log(
    `Manual punch created — employee ${deviceUserId} at ${timestamp.toISOString()} — ID: ${deviceLogId}`,
  );

  if (syncWorktime) {
    await this.worktimeSync.punchesChanged([
      { deviceUserId, added: timestamp },
    ]);
  }

  return log;
}
  // ============================================================
  // GET DEVICE LOGS BY SINGLE DATE
  // ============================================================

  async getDeviceLogs(date?: string) {
    const query: any = {};

    if (date) {
      const start = new Date(
        `${date}T00:00:00.000Z`,
      );

      const end = new Date(start);

      end.setUTCDate(
        end.getUTCDate() + 1,
      );

      query.timestamp = {
        $gte: start,
        $lt: end,
      };
    }

    return this.rawLogModel
      .find(query)
      .sort({ timestamp: 1 })
      .lean()
      .exec();
  }

  // ============================================================
  // GET LOGS BY DATE RANGE
  // ============================================================

  async getLogsByDateRange(
    from?: string,
    to?: string,
  ) {
    const filter: any = {};

    if (from || to) {
      // Days are the company's days, not UTC ones: at 00:30 in Algeria, UTC
      // is still on the day before.
      const offset = await this.utcOffset();

      filter.timestamp = {};

      if (from) {
        filter.timestamp.$gte = new Date(
          `${from}T00:00:00.000${offset}`,
        );
      }

      if (to) {
        filter.timestamp.$lte = new Date(
          `${to}T23:59:59.999${offset}`,
        );
      }
    }

    const logs =
      await this.rawLogModel
        .find(filter)
        .sort({ timestamp: 1 })
        .lean()
        .exec();

    const employees =
      await this.employeeModel
        .find({})
        .select(
          'empNumber firstName lastName',
        )
        .lean()
        .exec();

    // ==========================================================
    // EMPLOYEE LOOKUP
    // ==========================================================

    const employeeMap = new Map(
      employees.map((employee) => [
        String(employee.empNumber)
          .replace(
            /[\u0000-\u001F\u007F]/g,
            '',
          )
          .trim(),

        employee,
      ]),
    );

    // ==========================================================
    // RETURN LOGS + EMPLOYEE INFORMATION
    // ==========================================================

    return logs.map((log) => {
      const cleanedDeviceUserId =
        String(log.deviceUserId)
          .replace(
            /[\u0000-\u001F\u007F]/g,
            '',
          )
          .trim();

      const employee =
        employeeMap.get(
          cleanedDeviceUserId,
        );

      return {
        ...log,

        deviceUserId:
          cleanedDeviceUserId,

        employeeNumber: employee
          ? String(employee.empNumber)
          : undefined,

        firstName:
          employee?.firstName,

        lastName:
          employee?.lastName,

        employeeFound:
          !!employee,
      };
    });
  }

  
  /** See WorktimeSyncService.fillMissing. At most 93 days at once. */
  async fillMissingDays(from: unknown, to: unknown) {
    const day = (v: unknown): v is string =>
      typeof v === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
    if (!day(from) || !day(to) || from > to) {
      throw new BadRequestException('from and to must be YYYY-MM-DD dates, from first');
    }
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
    if (days > 92) {
      throw new BadRequestException('The period can be at most 93 days');
    }
    return this.worktimeSync.fillMissing(from, to);
  }

  async deleteDeviceLog(id: string) {
    // Validate that the ID is a valid MongoDB ObjectId.
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException(
        'Invalid attendance log ID',
      );
    }

    // Delete the attendance log from MongoDB.
    const deletedLog =
      await this.rawLogModel.findByIdAndDelete(id).exec();

    if (!deletedLog) {
      throw new NotFoundException(
        'Attendance log not found',
      );
    }

    await this.worktimeSync.punchesChanged([
      {
        deviceUserId: deletedLog.deviceUserId,
        removed: deletedLog.timestamp,
        removedType: deletedLog.punchType ?? null,
      },
    ]);

    this.logger.log(
      `Attendance log deleted — MongoDB ID: ${id}`,
    );

    return {
      status: 'success',
      message: 'Attendance log deleted successfully',
      id,
    };
  }

}

/**
 * "in" or "out" as sent; null clears it; undefined when not sent. Anything
 * else is refused.
 */
function readPunchType(value: unknown): 'in' | 'out' | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (value === 'in' || value === 'out') return value;
  throw new BadRequestException('punchType must be "in" or "out"');
}
