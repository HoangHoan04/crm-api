import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { SUBJECT_TYPES } from '../privacy/privacy.rules';
import { CALL_OUTCOMES } from './call.rules';

const TYPES = SUBJECT_TYPES as unknown as string[];

export class SaveCallSettingDto {
  @ApiProperty() @IsInt() @Min(5) @Max(120) answerThresholdSeconds: number;
  @ApiProperty() @IsInt() @Min(1) @Max(3650) recordingRetentionDays: number;
  @ApiProperty() @IsInt() @Min(5) @Max(1440) callbackWithinMinutes: number;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) recordingNotice: string;
}
export class SaveAgentDto {
  @ApiProperty() @IsUUID() employeeId: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(20) extension: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(50) groupCode: string;
}
export class PresenceDto {
  @ApiProperty({ enum: ['available', 'busy', 'offline'] })
  @IsIn(['available', 'busy', 'offline'])
  presence: string;
}
export class DialDto {
  @ApiProperty({ enum: TYPES }) @IsIn(TYPES) subjectType: string;
  @ApiProperty() @IsUUID() subjectId: string;
  @ApiProperty({ enum: ['sales', 'service'] }) @IsIn(['sales', 'service']) purpose: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() callListItemId?: string;
}
/** Ghi tay một cuộc gọi đến khi chưa nối tổng đài. */
export class ManualInboundDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(30) phone: string;
}
export class AttachDto {
  @ApiProperty({ enum: TYPES }) @IsIn(TYPES) subjectType: string;
  @ApiProperty() @IsUUID() subjectId: string;
}
export class OutcomeDto {
  @ApiProperty({ enum: CALL_OUTCOMES }) @IsIn(CALL_OUTCOMES as any) outcome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) note?: string;
  @ApiPropertyOptional({ description: 'Bắt buộc khi hẹn lại' })
  @IsOptional()
  @IsDateString()
  callbackAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() resolvedFirstCall?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ticketId?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(7200) wrapSeconds?: number;
}
export class ListenDto {
  @ApiProperty({ description: 'Lý do nghe, lưu vào nhật ký (QT-87)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
export class CallFilterDto {
  @ApiPropertyOptional() direction?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() outcome?: string;
  @ApiPropertyOptional() agentEmployeeId?: string;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() phone?: string;
  @ApiPropertyOptional() from?: string;
  @ApiPropertyOptional() to?: string;
}
export class SaveCallListDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty({ enum: ['sales', 'service'] }) @IsIn(['sales', 'service']) purpose: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10000) script?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() campaignId?: string;
}
export class AddCallItemsDto {
  @ApiProperty({ enum: TYPES }) @IsIn(TYPES) subjectType: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  @IsUUID('4', { each: true })
  subjectIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerGroupId?: string;
  @ApiPropertyOptional({ description: 'Tiềm năng đang mở có điểm từ mức này' })
  @IsOptional()
  @IsInt()
  leadScoreMin?: number;
  @ApiPropertyOptional({ type: [String], description: 'Chia đều cho các nhân viên này' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  assigneeIds?: string[];
}
export class CallItemFilterDto {
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() mine?: boolean;
}
/** Sự kiện nhà cung cấp tổng đài gửi sang. */
export class CallEventDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) callId: string;
  @ApiProperty({ enum: ['ringing', 'answered', 'ended', 'recording'] })
  @IsIn(['ringing', 'answered', 'ended', 'recording'])
  event: string;
  @ApiPropertyOptional({ enum: ['inbound', 'outbound'] })
  @IsOptional()
  @IsIn(['inbound', 'outbound'])
  direction?: string;
  @ApiPropertyOptional({ description: 'Số của khách' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) extension?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() at?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) holdSeconds?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) recordingUrl?: string;
}
