import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { tenantPlugin } from '../tenancy/tenant.plugin';

export type PayPaymentDocument = HydratedDocument<PayPayment>;

@Schema({ _id: false })
export class PaymentActor {
  @Prop() id?: string;
  @Prop() name?: string;
}
const PaymentActorSchema = SchemaFactory.createForClass(PaymentActor);

/**
 * Whether an employee's salary for a period was handed over, and on which
 * day. Never changed or deleted: each mark is a new record, so the history
 * says who marked it, when, for which day and amount. The latest record of an
 * employee and period counts; a `paidOn` of null means "not paid" (a mark
 * taken back).
 *
 * Allowed in a closed month: the pay is final, handing it over comes after.
 */
@Schema({ collection: 'pay_payments', timestamps: true })
export class PayPayment {
  // Employee number
  @Prop({ required: true }) empId!: number;

  // The pay period, as the payroll page asks for it: "YYYY-MM-DD", end included
  @Prop({ required: true }) start!: string;
  @Prop({ required: true }) end!: string;

  // The day the salary was given ("YYYY-MM-DD"), or null: not paid
  @Prop({ type: String, default: null }) paidOn!: string | null;

  // The net to pay when it was marked
  @Prop({ required: true }) amount!: number;

  @Prop({ type: PaymentActorSchema }) by?: PaymentActor;

  createdAt?: Date;
}

export const PayPaymentSchema = SchemaFactory.createForClass(PayPayment);
// Each record belongs to one company; see tenancy/tenant.plugin.ts
PayPaymentSchema.plugin(tenantPlugin);
PayPaymentSchema.index({
  companyId: 1,
  start: 1,
  end: 1,
  empId: 1,
  createdAt: -1,
});
