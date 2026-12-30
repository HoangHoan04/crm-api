import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { AppSettingRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { AppSettingService } from './app-setting.service';
import { CompanyProfileService } from './company-profile.service';

@ChildModule({
  providers: [AppSettingService, CompanyProfileService],
  controllers: [],
  imports: [TypeOrmExModule.forCustomRepository([AppSettingRepo]), ActionLogModule],
  exports: [AppSettingService, CompanyProfileService],
})
export class AppSettingModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
