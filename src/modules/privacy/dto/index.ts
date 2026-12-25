import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CHANNELS, CONSENT_SOURCES, DSR_TYPES, PURPOSES, SUBJECT_TYPES } from '../privacy.rules';

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class SubjectRefDto {
  @ApiProperty({ enum: SUBJECT_TYPES })
  @IsIn(SUBJECT_TYPES as unknown as string[])
  subjectType: string;
  @ApiProperty() @IsUUID() subjectId: string;
}

export class GrantConsentDto extends SubjectRefDto {
  @ApiProperty({ enum: CHANNELS }) @IsIn(CHANNELS as unknown as string[]) channel: string;
  @ApiProperty({ enum: PURPOSES }) @IsIn(PURPOSES as unknown as string[]) purpose: string;
  @ApiProperty({ enum: CONSENT_SOURCES })
  @IsIn(CONSENT_SOURCES as unknown as string[])
  source: string;
  @ApiProperty({ description: 'Nội dung người đó đã đồng ý (QT-09)' })
  @IsString()
  @IsNotEmpty()
  consentText: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) evidence?: string;
  @ApiPropertyOptional({ description: 'Thời điểm đồng ý thực tế, mặc định là bây giờ' })
  @IsOptional()
  @IsDateString()
  occurredAt?: string;
}

export class RevokeConsentDto extends SubjectRefDto {
  @ApiPropertyOptional({ description: 'Bỏ trống = rút mọi kênh' })
  @IsOptional()
  @IsIn(CHANNELS as unknown as string[])
  channel?: string;
  @ApiPropertyOptional({ enum: PURPOSES, default: 'marketing' })
  @IsOptional()
  @IsIn(PURPOSES as unknown as string[])
  purpose?: string;
  @ApiProperty() @IsString() @IsNotEmpty() source: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) evidence?: string;
}

export class ConsentFilterDto {
  @ApiPropertyOptional() channel?: string;
  @ApiPropertyOptional() purpose?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() subjectType?: string;
}

export class AddDncDto {
  @ApiProperty({ enum: [...CHANNELS, 'all'] }) @IsIn([...CHANNELS, 'all']) channel: string;
  @ApiProperty() @IsString() @IsNotEmpty() address: string;
  @ApiProperty() @IsIn(['national_registry', 'customer_request', 'internal']) source: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ImportDncDto {
  @ApiProperty({ enum: [...CHANNELS, 'all'] }) @IsIn([...CHANNELS, 'all']) channel: string;
  @ApiProperty() @IsIn(['national_registry', 'customer_request', 'internal']) source: string;
  @ApiProperty({ description: 'Mỗi dòng một số hoặc email; chấp nhận cả dấu phẩy' })
  @IsString()
  @IsNotEmpty()
  addresses: string;
}

export class DncFilterDto {
  @ApiPropertyOptional() channel?: string;
  @ApiPropertyOptional() keyword?: string;
}

export class SaveSendingRuleDto {
  @ApiProperty({ enum: CHANNELS }) @IsIn(CHANNELS as unknown as string[]) channel: string;
  @ApiProperty() @IsInt() @Min(0) @Max(100) maxPer24h: number;
  @ApiPropertyOptional() @IsOptional() @Matches(HM) allowedFrom?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(HM) allowedTo?: string;
  @ApiProperty() @IsDateString() effectiveFrom: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) legalBasis?: string;
}

export class CheckSendDto extends SubjectRefDto {
  @ApiProperty({ enum: CHANNELS }) @IsIn(CHANNELS as unknown as string[]) channel: string;
  @ApiProperty({ enum: PURPOSES }) @IsIn(PURPOSES as unknown as string[]) purpose: string;
}

export class SendMessageDto extends CheckSendDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(2000) body: string;
  @ApiPropertyOptional({ description: 'Tiêu đề email' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  subject?: string;
}

export class MessageFilterDto {
  @ApiPropertyOptional() channel?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() subjectType?: string;
  @ApiPropertyOptional() subjectId?: string;
  @ApiPropertyOptional() campaignId?: string;
}

export class SaveCampaignDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiPropertyOptional({ description: 'Mục tiêu (NV-01)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  objective?: string;
  @ApiProperty({ enum: CHANNELS }) @IsIn(CHANNELS as unknown as string[]) channel: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(2000) messageBody: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) budget?: number;
}

export class AddMembersDto {
  @ApiProperty({ enum: SUBJECT_TYPES })
  @IsIn(SUBJECT_TYPES as unknown as string[])
  subjectType: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  @IsUUID('4', { each: true })
  subjectIds?: string[];
  @ApiPropertyOptional({ description: 'Thêm mọi khách thuộc loại khách này' })
  @IsOptional()
  @IsUUID()
  customerGroupId?: string;
  @ApiPropertyOptional({ description: 'Chỉ thêm người đã đồng ý kênh của chiến dịch' })
  @IsOptional()
  @IsBoolean()
  onlyConsented?: boolean;
}

export class CampaignFilterDto {
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() keyword?: string;
}

export class MemberFilterDto {
  @ApiPropertyOptional() status?: string;
}

export class CreateDsrDto extends SubjectRefDto {
  @ApiProperty({ enum: DSR_TYPES }) @IsIn(DSR_TYPES as unknown as string[]) requestType: string;
  @ApiProperty({ description: 'email | phone | paper | in_store | web_form' })
  @IsString()
  @IsNotEmpty()
  channel: string;
  @ApiPropertyOptional() @IsOptional() @IsString() detail?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() involvesProcessor?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsDateString() receivedAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() handlerEmployeeId?: string;
}

export class NoteDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(2000) note: string;
}

export class ExtendDsrDto {
  @ApiProperty() @IsInt() @Min(1) days: number;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}

export class DsrFilterDto {
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() requestType?: string;
  @ApiPropertyOptional() overdue?: boolean;
  @ApiPropertyOptional() openOnly?: boolean;
  @ApiPropertyOptional() keyword?: string;
}

export class CampaignCostDto {
  @ApiProperty({ description: 'Chi phí thực tế lũy kế' }) @IsNumber() @Min(0) actualCost: number;
}
