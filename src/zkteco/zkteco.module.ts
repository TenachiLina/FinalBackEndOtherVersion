import { Module } from '@nestjs/common';
import { WorktimeSyncModule } from '../worktime-sync/worktime-sync.module';
import { MongooseModule } from '@nestjs/mongoose';
import { ZktecoController } from './zkteco.controller';
import { ZktecoService } from './zkteco.service';
import { CompaniesModule } from '../companies/companies.module';
import {
  ZktecoAttendanceEvent,
  ZktecoAttendanceEventSchema,
} from './schemas/zkteco-attendance-event.schema';
import { RawAttendanceLog, RawAttendanceLogSchema } from '../attendance/raw-attendance-log.schema';


@Module({
  imports: [
    CompaniesModule,
    WorktimeSyncModule,
    MongooseModule.forFeature([
      {
        name: ZktecoAttendanceEvent.name,
        schema: ZktecoAttendanceEventSchema,
      },
      { 
        name: RawAttendanceLog.name, 
        schema: RawAttendanceLogSchema 
      },
    ]),
  ],
  controllers: [ZktecoController],
  providers: [ZktecoService],
  exports: [ZktecoService],
})
export class ZktecoModule {}
