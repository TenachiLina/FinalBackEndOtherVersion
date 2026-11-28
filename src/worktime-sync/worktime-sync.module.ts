import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  RawAttendanceLog,
  RawAttendanceLogSchema,
} from '../attendance/raw-attendance-log.schema';
import { CompaniesModule } from '../companies/companies.module';
import { Employee, EmployeeSchema } from '../employees/employee.shema';
import { PlanningModule } from '../planning/planning.module';
import { WorktimeModule } from '../worktime/worktime.module';
import { WorktimeSyncService } from './worktime-sync.service';

@Module({
  imports: [
    WorktimeModule,
    PlanningModule,
    CompaniesModule,
    MongooseModule.forFeature([
      { name: RawAttendanceLog.name, schema: RawAttendanceLogSchema },
      { name: Employee.name, schema: EmployeeSchema },
    ]),
  ],
  providers: [WorktimeSyncService],
  exports: [WorktimeSyncService],
})
export class WorktimeSyncModule {}
