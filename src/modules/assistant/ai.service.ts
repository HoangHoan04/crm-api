import { Injectable } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { AppSettingRepo } from '~/repositories';
import { CoreClientService, CoreError } from '../core-link/core-client.service';
import { parseJson } from './assistant.rules';

const KEY = 'AI_ASSISTANT';
const AI_TIMEOUT = 120_000;

export class CriterionDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200) name: string;
  @ApiProperty() @IsInt() @Min(1) @Max(100) weight: number;
}
export class AiSettingDto {
  @ApiProperty({ description: 'Tóm tắt khách, soạn báo giá' }) @IsBoolean() sales: boolean;
  @ApiProperty({ description: 'Đọc danh thiếp' }) @IsBoolean() card: boolean;
  @ApiProperty({ description: 'Chấm điểm cuộc gọi' }) @IsBoolean() calls: boolean;
  @ApiProperty({ description: 'Tự chấm mọi cuộc có ghi âm' }) @IsBoolean() autoScore: boolean;
  @ApiPropertyOptional({ description: 'Xác nhận đã được pháp lý duyệt việc ghi âm và chấm điểm' })
  @IsOptional()
  @IsBoolean()
  legalConfirmed?: boolean;
  @ApiProperty({ type: [CriterionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(15)
  @ValidateNested({ each: true })
  @Type(() => CriterionDto)
  criteria: CriterionDto[];
}
export interface AiConfig extends AiSettingDto {
  legalBy?: string;
  legalAt?: string;
  /** Chỉ tự chấm cuộc gọi phát sinh sau khi bật. */
  autoSince?: string;
}
const DEFAULT: AiConfig = {
  sales: false,
  card: false,
  calls: false,
  autoScore: false,
  criteria: [
    { name: 'Chào hỏi, xưng tên và công ty', weight: 10 },
    { name: 'Hỏi rõ nhu cầu trước khi tư vấn', weight: 25 },
    { name: 'Tư vấn đúng nhu cầu, thông tin rõ ràng', weight: 25 },
    { name: 'Xử lý thắc mắc hoặc từ chối', weight: 15 },
    { name: 'Chốt bước tiếp theo có thời hạn', weight: 15 },
    { name: 'Thái độ lịch sự, không ngắt lời', weight: 10 },
  ],
};

/** Cài đặt AI và một cửa gọi AI qua Core; CRM không giữ khóa của nhà cung cấp nào. */
@Injectable()
export class AiService {
  constructor(
    private readonly settings: AppSettingRepo,
    private readonly core: CoreClientService,
  ) {}

  async config(): Promise<AiConfig> {
    const s = await this.settings.findOne({ where: { settingKey: KEY, isDeleted: false } });
    return s?.value ? { ...DEFAULT, ...JSON.parse(s.value) } : DEFAULT;
  }

  async status() {
    const c = await this.config();
    const on = this.core.enabled;
    return { data: { core: on, sales: on && c.sales, card: on && c.card, calls: on && c.calls } };
  }

  async save(user: UserDto, d: AiSettingDto) {
    const old = await this.config();
    if (d.calls && !old.legalAt && !d.legalConfirmed)
      throw new BusinessException(
        'Cần xác nhận bộ phận pháp lý đã duyệt việc ghi âm và chấm điểm cuộc gọi',
      );
    const now = new Date().toISOString();
    const auto = d.calls && d.autoScore;
    // Tắt rồi bật lại thì phải xác nhận lại.
    const kept = old.calls && old.legalAt;
    const value = JSON.stringify({
      sales: d.sales,
      card: d.card,
      calls: d.calls,
      autoScore: auto,
      criteria: d.criteria.map(c => ({ name: c.name.trim(), weight: c.weight })),
      legalBy: d.calls ? (kept ? old.legalBy : (user.name ?? user.username)) : undefined,
      legalAt: d.calls ? (kept ? old.legalAt : now) : undefined,
      autoSince: auto ? (old.autoScore ? old.autoSince : now) : undefined,
    });
    const s = await this.settings.findOne({ where: { settingKey: KEY } });
    if (s) await this.settings.update(s.id!, { value, isDeleted: false, updatedBy: user.id });
    else
      await this.settings.insert({
        settingKey: KEY,
        tab: 'ai',
        fieldType: 'json',
        value,
        createdBy: user.id,
      } as any);
    return { message: 'Đã lưu cài đặt AI' };
  }

  async need(part: 'sales' | 'card' | 'calls') {
    if (!this.core.enabled)
      throw new BusinessException('CRM chưa nối với Core nên chưa dùng được AI');
    const c = await this.config();
    if (!c[part])
      throw new BusinessException('Quản trị viên chưa bật tính năng này ở Cài đặt trợ lý AI');
    return c;
  }

  /** Lỗi của Core đổi thành câu người dùng hiểu được. */
  private async guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e: any) {
      if (e instanceof CoreError) {
        if (e.code === 'AI_NOT_CONFIGURED')
          throw new BusinessException('Core chưa cấu hình AI. Quản trị viên cần thêm ở Core Admin');
        if (e.status === 404 && !e.code)
          throw new BusinessException('Bản Core đang chạy chưa hỗ trợ việc này, cần nâng cấp Core');
        throw new BusinessException(e.message);
      }
      if (e?.name === 'TimeoutError')
        throw new BusinessException('AI trả lời quá lâu, vui lòng thử lại');
      throw new BusinessException('Không kết nối được Core, vui lòng thử lại');
    }
  }

  private async coreUser(user?: UserDto) {
    if (!user) return null;
    const [r] = await this.settings.query(`SELECT "coreUserId" FROM users WHERE id = $1`, [
      user.id,
    ]);
    return r?.coreUserId ?? null;
  }

  /** Hỏi AI và nhận về một đối tượng JSON đã đọc được bằng `read`; đọc hỏng thì hỏi lại một lần. */
  async ask<T>(p: {
    purpose: string;
    system: string;
    input: string;
    user?: UserDto;
    read: (j: any) => T | null;
  }): Promise<T> {
    const coreUserId = await this.coreUser(p.user);
    for (let i = 0; i < 2; i++) {
      const r = await this.guard(() =>
        this.core.call<{ content: unknown }>(
          'POST',
          '/module/ai/complete',
          {
            purpose: p.purpose,
            system: p.system,
            input: p.input.slice(0, 60_000),
            json: true,
            maxOutputTokens: 4000,
            coreUserId,
          },
          AI_TIMEOUT,
        ),
      );
      // Core trả sẵn đối tượng; vẫn đọc được bản trả chuỗi.
      const c = r?.content;
      const j = c && typeof c === 'object' ? c : parseJson(String(c ?? ''));
      const out = j && p.read(j);
      if (out) return out;
    }
    throw new BusinessException('AI trả lời không đúng dạng, vui lòng thử lại');
  }

  async transcribe(file: Blob, name: string): Promise<string> {
    const f = new FormData();
    f.append('file', file, name);
    f.append('language', 'vi');
    f.append('purpose', 'crm.call_transcribe');
    const r = await this.guard(() =>
      this.core.call<{ text: string }>('POST', '/module/ai/transcribe', f, 5 * 60_000),
    );
    return String(r?.text ?? '').trim();
  }

  async extract(type: string, file: { buffer: Buffer; originalname: string }, user: UserDto) {
    const f = new FormData();
    f.append('file', new Blob([new Uint8Array(file.buffer)]), file.originalname || 'image.jpg');
    f.append('type', type);
    const id = await this.coreUser(user);
    if (id) f.append('coreUserId', id);
    return this.guard(() =>
      this.core.call<{
        fields: Record<string, { value: any; confidence: number }>;
        warnings: string[];
      }>('POST', '/module/extract', f, AI_TIMEOUT),
    );
  }
}
