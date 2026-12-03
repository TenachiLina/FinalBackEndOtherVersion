import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Delete,
  Param,
  Patch,
} from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { RequireFeature, Roles } from '../auth/auth.decorators';

@RequireFeature('clockin')
@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly attendanceService: AttendanceService,
  ) {}


  /**
   * POST /attendance/fill-missing-days { from, to } (admins)
   * Creates the worked-time record of every day with punches but no record,
   * from the punches: days payroll would otherwise skip. Existing records
   * are left alone. Answers the days created.
   */
  @Roles('admin')
  @Post('fill-missing-days')
  async fillMissingDays(@Body() body: { from?: unknown; to?: unknown }) {
    const created = await this.attendanceService.fillMissingDays(
      body?.from,
      body?.to,
    );
    return { created: created.length, days: created };
  }

  @Post('sync')
  async sync() {
    try {
      await this.attendanceService.syncLogs();

      return {
        status: 'success',
        message: 'Sync completed',
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : String(err);

      return {
        status: 'error',
        message,
      };
    }
  }


  @Delete('device-logs/:id')
  async deleteDeviceLog(@Param('id') id: string) {
    return this.attendanceService.deleteDeviceLog(id);
  }

  /**
   * Manually create an attendance punch.
   *
   * POST /attendance/device-logs
   */
  @Post('device-logs')
  async createDeviceLog(
    @Body()
    body: {
      deviceUserId: string;
      timestamp: string;
      processed?: boolean;
      /** "in" or "out": what the manager says this punch is */
      punchType?: 'in' | 'out' | null;
    },
  ) {
    try {
      const log =
        await this.attendanceService.createDeviceLog(body);

      return {
        status: 'success',
        message: 'Punch created successfully',
        data: log,
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : String(err);

      return {
        status: 'error',
        message,
      };
    }
  }

 @Patch('device-logs/:id')
async updateDeviceLog(
  @Param('id') id: string,
  @Body() body: { timestamp: string; punchType?: 'in' | 'out' | null },
) {
  return this.attendanceService.updateDeviceLog(
    id,
    body.timestamp,
    body.punchType,
  );
}

  /**
   * Get attendance logs.
   *
   * GET /attendance/device-logs?from=YYYY-MM-DD&to=YYYY-MM-DD
   */
  @Get('device-logs')
  async getDeviceLogs(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    try {
      const logs =
        await this.attendanceService.getLogsByDateRange(
          from,
          to,
        );

      return {
        status: 'success',
        count: logs.length,
        data: logs,
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : String(err);

      return {
        status: 'error',
        message,
      };
    }
  }
}