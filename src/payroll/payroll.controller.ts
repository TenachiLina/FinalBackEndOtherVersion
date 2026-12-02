import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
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

/** The request's company, or null. */
const companyOf = (req: CompanyRequest) => req.company ?? null;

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
    // Whether each salary was given is added, closed month or not
    return this.payroll.withPayments(
      await this.payOf(user, req, period, empId),
      period,
    );
  }

  /** The period's pay: frozen when it is a closed month, live otherwise. */
  private async payOf(
    user: AuthUser,
    req: CompanyRequest,
    period: { start: string; end: string },
    empId: unknown,
  ) {
    const frozen = await this.closing.frozenPeriod(user, period, empId);
    if (frozen) return frozen;
    return {
      ...(await this.payroll.forPeriod(user, companyOf(req), period, empId)),
      closed: false,
    };
  }

  /**
   * GET /payroll/payments?start=&end=&empId=12
   * Every time the employee's salary for the period was marked as given (or
   * not), newest first: who, when, which day and amount.
   */
  @Get('payments')
  payments(
    @CurrentUser() user: AuthUser,
    @Query('start') start: unknown,
    @Query('end') end: unknown,
    @Query('empId') empId: unknown,
  ) {
    return this.payroll.payments(user, this.payroll.period(start, end), empId);
  }

  /**
   * POST /payroll/payments { start, end, empId, paidOn }
   * The salary was given on paidOn ("YYYY-MM-DD"); paidOn null: not given.
   * Kept with the earlier marks. Allowed in a closed month: paying comes
   * after closing.
   */
  @Post('payments')
  async markPaid(
    @CurrentUser() user: AuthUser,
    @Req() req: CompanyRequest,
    @Body()
    body: { start?: unknown; end?: unknown; empId?: unknown; paidOn?: unknown },
  ) {
    const period = this.payroll.period(body?.start, body?.end);
    const empId = Number(body?.empId);
    if (!Number.isInteger(empId) || empId < 1) {
      throw new BadRequestException('empId must be an employee number');
    }
    await this.payroll.assertEmployee(user, empId);
    // The amount handed over is the period's net to pay, as the page shows it
    const { rows } = await this.payOf(user, req, period, empId);
    const row = rows[0] as { net?: number; netToPay?: number } | undefined;
    const amount = Number(row?.netToPay ?? row?.net ?? 0);
    return this.payroll.markPaid(
      user,
      period,
      empId,
      body?.paidOn ?? null,
      amount,
    );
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
    return this.payroll.adjustNet(user, companyOf(req), period, body);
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
