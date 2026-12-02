import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import {
  CurrentUser,
  RequireFeature,
  RequirePage,
  Roles,
} from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.decorators';
import { MonthClosingService } from './month-closing.service';
import { PayrollService } from './payroll.service';

type CompanyRequest = { company?: { settings?: any } | null };

/**
 * Pay, calculated by the server (see payroll.calc.ts). The reporting pages
 * show these numbers as they are and calculate nothing themselves.
 * A closed month answers the payroll frozen when it closed.
 */
@Roles('admin', 'manager')
@RequireFeature('reporting')
@Controller('payroll')
export class PayrollController {
  constructor(
    private readonly payroll: PayrollService,
    private readonly closing: MonthClosingService,
  ) {}

  /**
   * GET /payroll/period?start=YYYY-MM-DD&end=YYYY-MM-DD[&empId=12]
   * One line per employee (hours, gross, deductions, net, weekly advance
   * offer) and the totals. Used by Monthly Payroll, Weekly Advances, the
   * employee's page and the Overview.
   */
  @Get('period')
  async period(
    @CurrentUser() user: AuthUser,
    @Req() req: CompanyRequest,
    @Query('start') start: unknown,
    @Query('end') end: unknown,
    @Query('empId') empId: unknown,
  ) {
    const period = this.payroll.period(start, end);
    const frozen = await this.closing.frozenPeriod(user, period, empId);
    if (frozen) return frozen;
    return {
      ...(await this.payroll.forPeriod(
        user,
        req.company ?? null,
        period,
        empId,
      )),
      closed: false,
    };
  }

  /**
   * GET /payroll/adjustments?start=&end=&empId=12
   * Every change of the employee's net to pay for the period, newest first:
   * who, when, the calculated net then, the amount and why.
   */
  @Get('adjustments')
  adjustments(
    @CurrentUser() user: AuthUser,
    @Query('start') start: unknown,
    @Query('end') end: unknown,
    @Query('empId') empId: unknown,
  ) {
    return this.payroll.adjustments(
      user,
      this.payroll.period(start, end),
      empId,
    );
  }

  /**
   * POST /payroll/adjustments { start, end, empId, amount, reason }
   * The exact net to pay the employee for the period (amount null: back to
   * the calculated net). Kept with the earlier ones; refused in a closed month.
   */
  @Post('adjustments')
  async adjust(
    @CurrentUser() user: AuthUser,
    @Req() req: CompanyRequest,
    @Body()
    body: {
      start?: unknown;
      end?: unknown;
      empId?: unknown;
      amount?: unknown;
      reason?: unknown;
    },
  ) {
    const period = this.payroll.period(body?.start, body?.end);
    // A closed month's pay is final
    await this.closing.assertOpen(period.start, period.end);
    return this.payroll.adjustNet(user, req.company ?? null, period, body);
  }

  /** GET /payroll/payslips?month=YYYY-MM: the amounts of each fiche de paie. */
  @RequirePage('payslips')
  @Get('payslips')
  async payslips(
    @CurrentUser() user: AuthUser,
    @Query('month') month: unknown,
  ) {
    const range = this.payroll.month(month);
    const frozen = await this.closing.frozenPayslips(user, range.month);
    if (frozen) return frozen;
    return { ...(await this.payroll.payslips(user, range)), closed: false };
  }

  /** GET /payroll/closings?year=2026: which months of the year are closed. */
  @Get('closings')
  closings(@Query('year') year: unknown) {
    return this.closing.year(year);
  }

  /** GET /payroll/closings/2026-10: whether that month is closed, by whom, or when it will. */
  @Get('closings/:month')
  closingOf(@Param('month') month: string) {
    return this.closing.status(month);
  }

  /** Closes a month that is over: its hours and pay can no longer change. */
  @Roles('admin')
  @Post('closings/:month/close')
  close(@CurrentUser() user: AuthUser, @Param('month') month: string) {
    return this.closing.close(user, month);
  }

  /** Reopens a closed month so a mistake can be corrected. */
  @Roles('admin')
  @Post('closings/:month/reopen')
  reopen(@CurrentUser() user: AuthUser, @Param('month') month: string) {
    return this.closing.reopen(user, month);
  }
}
