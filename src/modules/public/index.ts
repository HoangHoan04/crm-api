import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { CallCenterModule } from '../call-center';
import { ChannelModule } from '../channel';
import { FinanceModule } from '../finance';
import { LeadModule } from '../lead';
import { PrivacyModule } from '../privacy';
import { PublicController } from './public.controller';

@ChildModule({
  prefix: 'public',
  controllers: [PublicController],
  imports: [LeadModule, PrivacyModule, CallCenterModule, ChannelModule, FinanceModule],
})
export class PublicModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
