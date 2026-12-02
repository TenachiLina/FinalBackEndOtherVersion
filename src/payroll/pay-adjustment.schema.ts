import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { tenantPlugin } from '../tenancy/tenant.plugin';

export type PayAdjustmentDocument = HydratedDocument<PayAdjustment>;

@Schema({ _id: false })
export class AdjustmentActor {
  @Prop() id?: string;
  @Prop() name?: string;
}
const AdjustmentActorSchema = SchemaFactory.createForClass(AdjustmentActor);

/**
 * The exact net a manager decided to pay an employee for a period, instead of
 * the calculated one (e.g. 34 567.89 paid as 34 500).
 *
 * Never changed or deleted: every decision is a new record, so the history
 * says who changed the amount, when, from what to what and why. The latest
 * record of an employee and period is the one that counts; an `amount` of
 * null means "back to the calculated net".
 */
@Schema({ collection: 'pay_adjustments', timestamps: true })
export class PayAdjustment {
  // Employee number
  @Prop({ required: true }) empId!: number;

  // The pay period, as the payroll page asks for it: "YYYY-MM-DD", end included
  @Prop({ required: true }) start!: string;
  @Prop({ required: true }) end!: string;

  // The net to pay, or null to go back to the calculated net
  @Prop({ type: Number, default: null }) amount!: number | null;

  // The calculated net when the decision was made
  @Prop({ required: true }) calculatedNet!: number;

  @Prop({ default: '' }) reason!: string;

  @Prop({ type: AdjustmentActorSchema }) by?: AdjustmentActor;

  createdAt?: Date;
}

export const PayAdjustmentSchema = SchemaFactory.createForClass(PayAdjustment);
// Each record belongs to one company; see tenancy/tenant.plugin.ts
PayAdjustmentSchema.plugin(tenantPlugin);
PayAdjustmentSchema.index({
  companyId: 1,
  start: 1,
  end: 1,
  empId: 1,
  createdAt: -1,
});
