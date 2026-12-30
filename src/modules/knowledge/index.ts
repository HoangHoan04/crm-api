import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { KbArticleRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { AppSettingModule } from '../app-setting';
import { KnowledgeService } from './kb.service';

/** K-07: kho kiến thức. */
@ChildModule({
  providers: [KnowledgeService],
  imports: [TypeOrmExModule.forCustomRepository([KbArticleRepo]), AppSettingModule],
  exports: [KnowledgeService, AppSettingModule],
})
export class KnowledgeModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
