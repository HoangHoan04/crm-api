import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { CallCenterModule } from '../call-center';
import { LeadModule } from '../lead';
import { PrivacyModule } from '../privacy';
import { PublicController } from './public.controller';

@ChildModule({
  prefix: 'public',
  controllers: [PublicController],
  imports: [LeadModule, PrivacyModule, CallCenterModule],
})
export class PublicModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
