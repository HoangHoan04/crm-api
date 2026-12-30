import {
  Body,
  Param,
  ParseUUIDPipe,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CurrentUser, DefController, DefGet, DefPost, DefPut } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { AiService, AiSettingDto } from './ai.service';
import { AssistantService, DraftQuoteDto } from './assistant.service';
import { CallScoreService, ScoreCallDto } from './call-score.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('ai')
export class AdminAiController {
  constructor(
    private readonly ai: AiService,
    private readonly service: AssistantService,
  ) {}
  @DefGet('status') status() {
    return this.ai.status();
  }
  @DefPost('customer-brief/:id', { summary: 'Tóm tắt khách và gợi ý bước tiếp (K-12)' }) brief(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.brief(user, id);
  }
  @DefPost('draft-quote', { summary: 'Soạn dòng báo giá từ tin nhắn (K-12)' }) draft(
    @Body() dto: DraftQuoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.draftQuote(user, dto);
  }
  @DefPost('business-card', { summary: 'Đọc danh thiếp (K-20)' })
  @UseInterceptors(
    FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  card(@UploadedFile() file: any, @CurrentUser() user: UserDto) {
    return this.service.businessCard(user, file);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('ai-settings')
export class AdminAiSettingController {
  constructor(private readonly ai: AiService) {}
  @DefGet('') async get() {
    return { data: await this.ai.config() };
  }
  @DefPut('') save(@Body() dto: AiSettingDto, @CurrentUser() user: UserDto) {
    return this.ai.save(user, dto);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('call-scores')
export class AdminCallScoreController {
  constructor(private readonly service: CallScoreService) {}
  @DefGet('report') report(
    @Query('from') from: string,
    @Query('to') to: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.report(user, from, to);
  }
  @DefGet(':callId') detail(
    @Param('callId', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.detail(user, id);
  }
  @DefPost(':callId', { summary: 'Chấm điểm cuộc gọi (K-13)' }) score(
    @Param('callId', ParseUUIDPipe) id: string,
    @Body() dto: ScoreCallDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.score(user, id, dto);
  }
}

export const ASSISTANT_CONTROLLERS = [
  AdminAiController,
  AdminAiSettingController,
  AdminCallScoreController,
];
