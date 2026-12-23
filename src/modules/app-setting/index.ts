import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { AppSettingRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { AppSettingService } from './app-setting.service';

@ChildModule({
  providers: [AppSettingService],
  controllers: [],
  imports: [TypeOrmExModule.forCustomRepository([AppSettingRepo]), ActionLogModule],
  exports: [AppSettingService],
})
export class AppSettingModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
