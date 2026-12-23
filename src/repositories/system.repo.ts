import { AppSettingEntity, ApprovalLogEntity, NumberSeriesEntity } from '~/entities/system';
import { CustomRepository } from '~/typeorm';
import { PrimaryRepo } from './primary.repo';

@CustomRepository(AppSettingEntity)
export class AppSettingRepo extends PrimaryRepo<AppSettingEntity> {}

@CustomRepository(NumberSeriesEntity)
export class NumberSeriesRepo extends PrimaryRepo<NumberSeriesEntity> {}

@CustomRepository(ApprovalLogEntity)
export class ApprovalLogRepo extends PrimaryRepo<ApprovalLogEntity> {}
