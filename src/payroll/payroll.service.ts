import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { AuthUser } from '../auth/auth.decorators';
import { Employee, EmployeeDocument } from '../employees/employee.shema';
import { ManagerVisibilityService } from '../employees/manager-visibility.service';
import { Planning, PlanningDocument } from '../planning/planning.shema';
import { Worktime, WorktimeDocument } from '../worktime/worktime.shema';
import { Advance, AdvanceDocument } from '../advances/advance.schema';
import { Bonus } from '../bonuses/bonus.schema';
import { PayAdjustment, PayAdjustmentDocument } from './pay-adjustment.schema';
import { PayPayment, PayPaymentDocument } from './pay-payment.schema';
import {
  exactPayLine,
  round2,
  payrollSettings,
  roundPayLine,
  payslipAmounts,
  payTotals,
  type PayLine,
  type PayrollSettings,
  type WorktimeLike,
} from './payroll.calc';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_DAYS = 366;

export interface Period {
  start: string; // "YYYY-MM-DD"
  end: string; // "YYYY-MM-DD", included
}

export interface PayrollRow extends PayLine {
  employeeId: string;
  empId: number;
  firstName: string;
  lastName: string;
  baseSalary: number;
  /** Has a planning entry in the period */
  scheduled: boolean;
  /** Advances given in the period (the weekly page gives one per week) */
  advancesCount: number;
  /** The advance to remove when the weekly advance is taken back */
  advanceId: string | null;
  bonusesCount: number;
  /** What is paid: the manager's amount when set, otherwise `net` */
  netToPay: number;
  /** The manager's amount in force, null when the calculated net is paid */
  adjustment: AdjustmentView | null;
}

/** A manager's decision on the net to pay, as the pages show it. */
export interface AdjustmentView {
  id: string;
  /** The net to pay, or null: back to the calculated net */
  amount: number | null;
  /** The calculated net when the decision was made */
  calculatedNet: number;
  reason: string;
  by: string | null;
  at: string | null;
}

const toView = (a: {
  _id?: unknown;
  amount?: number | null;
  calculatedNet?: number;
  reason?: string;
  by?: { name?: string } | null;
  createdAt?: Date | string;
}): AdjustmentView => ({
  id: String(a._id),
  amount: a.amount ?? null,
  calculatedNet: Number(a.calculatedNet ?? 0),
  reason: a.reason ?? '',
  by: a.by?.name ?? null,
  at: a.createdAt ? new Date(a.createdAt).toISOString() : null,
});

/** Whether a salary was given, as the pages show it. */
export interface PaymentView {
  id: string;
  /** The day it was given ("YYYY-MM-DD"), or null: marked as not paid */
  paidOn: string | null;
  /** The net to pay when it was marked */
  amount: number;
  by: string | null;
  at: string | null;
}

const paymentView = (p: {
  _id?: unknown;
  paidOn?: string | null;
  amount?: number;
  by?: { name?: string } | null;
  createdAt?: Date | string;
}): PaymentView => ({
  id: String(p._id),
  paidOn: p.paidOn ?? null,
  amount: Number(p.amount ?? 0),
  by: p.by?.name ?? null,
  at: p.createdAt ? new Date(p.createdAt).toISOString() : null,
});

/** A real "YYYY-MM-DD" day. */
const isDay = (v: unknown): v is string =>
  typeof v === 'string' &&
  ISO_DATE.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

type CompanyLike = { settings?: Partial<PayrollSettings> | null } | null;

/**
 * Pay for a period, calculated here and nowhere else (see payroll.calc.ts).
 * The tenant plugin limits every query to the current company; a manager
 * doesn't get the other managers (ManagerVisibilityService).
 */
@Injectable()
export class PayrollService {
  constructor(
    @InjectModel(Employee.name)
    private readonly employeeModel: Model<EmployeeDocument>,
    @InjectModel(Planning.name)
    private readonly planningModel: Model<PlanningDocument>,
    @InjectModel(Worktime.name)
    private readonly worktimeModel: Model<WorktimeDocument>,
    @InjectModel(Advance.name)
    private readonly advanceModel: Model<AdvanceDocument>,
    @InjectModel(Bonus.name) private readonly bonusModel: Model<Bonus>,
    @InjectModel(PayAdjustment.name)
    private readonly adjustmentModel: Model<PayAdjustmentDocument>,
    @InjectModel(PayPayment.name)
    private readonly paymentModel: Model<PayPaymentDocument>,
    private readonly visibility: ManagerVisibilityService,
  ) {}

  /** Reads ?start=&end= ("YYYY-MM-DD", both included). Throws 400 when wrong. */
  period(start: unknown, end: unknown): Period {
    const valid = (v: unknown): v is string =>
      typeof v === 'string' &&
      ISO_DATE.test(v) &&
      !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
      new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
    if (!valid(start) || !valid(end)) {
      throw new BadRequestException('start and end must be YYYY-MM-DD dates');
    }
    const days =
      (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
        86_400_000 +
      1;
    if (days < 1) {
      throw new BadRequestException('start must be on or before end');
    }
    if (days > MAX_DAYS) {
      throw new BadRequestException('The period can be at most 366 days');
    }
    return { start, end };
  }

  /** Reads ?month=YYYY-MM into that calendar month. Throws 400 when wrong. */
  month(month: unknown): Period & { month: string } {
    if (typeof month !== 'string' || !ISO_MONTH.test(month)) {
      throw new BadRequestException('month must be YYYY-MM (e.g. 2026-11)');
    }
    const [y, m] = month.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return {
      month,
      start: `${month}-01`,
      end: `${month}-${String(last).padStart(2, '0')}`,
    };
  }

  /**
   * Every employee's pay for the period: the ones planned in it or with
   * worked time in it (hours worked without a planning entry are still paid).
   * `empId` limits the answer to one employee number, planned or not.
   */
  async forPeriod(
    user: AuthUser,
    company: CompanyLike,
    period: Period,
    empId?: unknown,
  ) {
    const settings = payrollSettings(company?.settings);
    const only =
      empId === undefined || empId === null || empId === ''
        ? null
        : Number(empId);
    if (only !== null && !Number.isFinite(only)) {
      throw new BadRequestException('empId must be an employee number');
    }
    // Planning, work time and advance dates are stored as midnight UTC of the day
    const dates = {
      $gte: new Date(`${period.start}T00:00:00.000Z`),
      $lte: new Date(`${period.end}T23:59:59.999Z`),
    };
    const byEmp = only === null ? {} : { emp_id: only };

    const [hidden, employees, worktime, advances, bonuses, planning, adjusted] =
      await Promise.all([
        this.visibility.hiddenFor(user),
        this.employeeModel
          .find(only === null ? {} : { empNumber: only })
          .select('empNumber firstName lastName baseSalary')
          .sort({ empNumber: 1 })
          .lean()
          .exec(),
        this.worktimeModel
          .find({ ...byEmp, work_date: dates })
          .select(
            'emp_id work_hours late_minutes overtime_minutes penalty consomation absent',
          )
          .lean()
          .exec(),
        this.advanceModel
          .find({ ...byEmp, date: dates })
          .sort({ date: -1 })
          .lean()
          .exec(),
        // Bonus dates are stored as "YYYY-MM-DD" text
        this.bonusModel
          .find({ ...byEmp, date: { $gte: period.start, $lte: period.end } })
          .lean()
          .exec(),
        this.planningModel
          .find({ planDate: dates })
          .select('empId')
          .lean()
          .exec(),
        // The manager's amounts for this exact period, newest first
        this.adjustmentModel
          .find({ ...(only === null ? {} : { empId: only }), ...period })
          .sort({ createdAt: -1, _id: -1 })
          .lean()
          .exec(),
      ]);

    // The latest decision of each employee is the one in force
    const latest = new Map<number, AdjustmentView>();
    for (const a of adjusted) {
      if (!latest.has(a.empId)) latest.set(a.empId, toView(a));
    }

    const group = <T extends { emp_id?: unknown }>(records: T[]) => {
      const map = new Map<number, T[]>();
      for (const r of records) {
        const key = Number(r.emp_id);
        const list = map.get(key);
        if (list) list.push(r);
        else map.set(key, [r]);
      }
      return map;
    };
    const workByEmp = group(
      worktime as (WorktimeLike & { emp_id?: unknown })[],
    );
    const advancesByEmp = group(advances);
    const bonusesByEmp = group(
      bonuses as { emp_id?: unknown; amount: number }[],
    );
    const scheduled = new Set(planning.map((p) => String(p.empId)));

    const exact: PayrollRow[] = employees
      .filter((e) => !hidden.ids.has(String(e._id)))
      .map((e) => {
        const number = Number(e.empNumber);
        const rowsOf = workByEmp.get(number) ?? [];
        const advancesOf = advancesByEmp.get(number) ?? [];
        const bonusesOf = bonusesByEmp.get(number) ?? [];
        const isScheduled = scheduled.has(String(e._id));
        return {
          employeeId: String(e._id),
          empId: number,
          firstName: e.firstName ?? '',
          lastName: e.lastName ?? '',
          baseSalary: Number(e.baseSalary || 0),
          scheduled: isScheduled,
          ...exactPayLine(
            {
              baseSalary: e.baseSalary,
              rows: rowsOf,
              advances: advancesOf.reduce(
                (sum, a) => sum + Number(a.amount || 0),
                0,
              ),
              bonuses: bonusesOf.reduce(
                (sum, b) => sum + Number(b.amount || 0),
                0,
              ),
            },
            settings,
          ),
          advancesCount: advancesOf.length,
          advanceId: advancesOf[0] ? String(advancesOf[0]._id) : null,
          bonusesCount: bonusesOf.length,
        };
      })
      .filter((r) => only !== null || r.scheduled || r.records > 0)
      .map((r) => {
        const decision = latest.get(r.empId);
        // A decision "back to the calculated net" leaves nothing in force
        const adjustment =
          decision && decision.amount !== null ? decision : null;
        return {
          ...r,
          netToPay: adjustment ? (adjustment.amount as number) : r.net,
          adjustment,
        };
      });

    return {
      start: period.start,
      end: period.end,
      settings,
      rows: exact.map((r) => ({
        ...r,
        ...roundPayLine(r),
        netToPay: round2(r.netToPay),
      })),
      totals: {
        ...payTotals(exact),
        netToPay: round2(exact.reduce((sum, r) => sum + r.netToPay, 0)),
        adjustedCount: exact.filter((r) => r.adjustment).length,
        advancesCount: exact.reduce((n, r) => n + r.advancesCount, 0),
        bonusesCount: exact.reduce((n, r) => n + r.bonusesCount, 0),
      },
    };
  }

  /**
   * Sets the exact net to pay an employee for a period (`amount`), or goes
   * back to the calculated net (`amount` null). Saved as a new record next
   * to the earlier ones, never over them: see PayAdjustment.
   */
  async adjustNet(
    user: AuthUser,
    company: CompanyLike,
    period: Period,
    body: { empId?: unknown; amount?: unknown; reason?: unknown },
  ) {
    const empId = Number(body?.empId);
    if (!Number.isInteger(empId) || empId < 1) {
      throw new BadRequestException('empId must be an employee number');
    }
    const amount =
      body.amount === null || body.amount === undefined || body.amount === ''
        ? null
        : Number(body.amount);
    if (
      amount !== null &&
      (!Number.isFinite(amount) || Math.abs(amount) > 1_000_000_000)
    ) {
      throw new BadRequestException('amount must be a number');
    }
    const reason =
      typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';
    await this.visibility.assertVisible(user, empId);
    if (!(await this.employeeModel.exists({ empNumber: empId }))) {
      throw new NotFoundException('Employee not found');
    }

    const { rows } = await this.forPeriod(user, company, period, empId);
    const calculatedNet = rows[0]?.net ?? 0;
    const saved = await this.adjustmentModel.create({
      empId,
      start: period.start,
      end: period.end,
      amount: amount === null ? null : round2(amount),
      calculatedNet,
      reason,
      by: { id: user.id, name: user.name },
    });
    return {
      adjustment: toView(saved.toObject()),
      history: await this.adjustments(user, period, empId),
    };
  }

  /** Every decision on an employee's net for the period, newest first. */
  async adjustments(user: AuthUser, period: Period, empId: unknown) {
    const number = Number(empId);
    if (!Number.isInteger(number) || number < 1) {
      throw new BadRequestException('empId must be an employee number');
    }
    await this.visibility.assertVisible(user, number);
    const list = await this.adjustmentModel
      .find({ empId: number, start: period.start, end: period.end })
      .sort({ createdAt: -1, _id: -1 })
      .lean()
      .exec();
    return list.map(toView);
  }

  /**
   * Adds to each row whether the salary was given (`payment`, null when
   * not), and to the totals how many were and for how much. Applied to a
   * closed month's frozen payroll too: paying comes after closing.
   */
  async withPayments<
    R extends { rows: { empId: number; netToPay?: number; net: number }[] },
  >(result: R, period: Period) {
    const marks = await this.paymentModel
      .find({ start: period.start, end: period.end })
      .sort({ createdAt: -1, _id: -1 })
      .lean()
      .exec();
    const latest = new Map<number, PaymentView>();
    for (const m of marks) {
      if (!latest.has(m.empId)) latest.set(m.empId, paymentView(m));
    }
    const rows = result.rows.map((r) => {
      const mark = latest.get(Number(r.empId));
      return { ...r, payment: mark && mark.paidOn ? mark : null };
    });
    const paid = rows.filter((r) => r.payment);
    return {
      ...result,
      rows,
      totals: {
        ...(result as { totals?: object }).totals,
        paidCount: paid.length,
        paidAmount: round2(
          paid.reduce((sum, r) => sum + (r.payment?.amount ?? 0), 0),
        ),
      },
    };
  }

  /**
   * Marks the employee's salary for the period as given on `paidOn`
   * ("YYYY-MM-DD"), or as not given with `paidOn` null. `amount` is the
   * net to pay at that moment. Saved next to the earlier marks.
   */
  async markPaid(
    user: AuthUser,
    period: Period,
    empId: number,
    paidOn: unknown,
    amount: number,
  ) {
    if (paidOn !== null && !isDay(paidOn)) {
      throw new BadRequestException('paidOn must be a YYYY-MM-DD date');
    }
    const saved = await this.paymentModel.create({
      empId,
      start: period.start,
      end: period.end,
      paidOn,
      amount: round2(amount),
      by: { id: user.id, name: user.name },
    });
    return {
      payment: paymentView(saved.toObject()),
      history: await this.payments(user, period, empId),
    };
  }

  /** 404 for an employee who doesn't exist, 403 for one the user can't see. */
  async assertEmployee(user: AuthUser, empId: number) {
    await this.visibility.assertVisible(user, empId);
    if (!(await this.employeeModel.exists({ empNumber: empId }))) {
      throw new NotFoundException('Employee not found');
    }
  }

  /** Every mark of the employee's salary for the period, newest first. */
  async payments(user: AuthUser, period: Period, empId: unknown) {
    const number = Number(empId);
    if (!Number.isInteger(number) || number < 1) {
      throw new BadRequestException('empId must be an employee number');
    }
    await this.visibility.assertVisible(user, number);
    const list = await this.paymentModel
      .find({ empId: number, start: period.start, end: period.end })
      .sort({ createdAt: -1, _id: -1 })
      .lean()
      .exec();
    return list.map(paymentView);
  }

  /** Payslip amounts (fiche de paie) of every employee, for one month. */
  async payslips(user: AuthUser, month: Period & { month: string }) {
    const [hidden, employees] = await Promise.all([
      this.visibility.hiddenFor(user),
      this.employeeModel
        .find()
        .select(
          'empNumber firstName lastName jobTitle familyStatus birthDate hireDate socialSecurityNumber insured baseSalary declaredSalary',
        )
        .sort({ empNumber: 1 })
        .lean()
        .exec(),
    ]);
    return {
      month: month.month,
      payslips: employees
        .filter((e) => !hidden.ids.has(String(e._id)))
        .map((e) => ({
          employeeId: String(e._id),
          empId: Number(e.empNumber),
          firstName: e.firstName ?? '',
          lastName: e.lastName ?? '',
          insured: !!e.insured,
          ...payslipAmounts(e),
        })),
    };
  }
}
