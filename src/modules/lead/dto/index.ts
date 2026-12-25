import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { LEAD_SIGNALS } from '../lead.rules';
import { CreateContactDto, CreateCustomerDto } from '../../customer/dto';

export const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'nurturing',
  'disqualified',
  'converted',
];
export const LEAD_RATINGS = ['hot', 'warm', 'cold'];

export class BantDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) budget?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) authority?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) need?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) timeline?: string;
}

export class CreateLeadDto {
  @ApiProperty() @IsNotEmpty() @IsString() @MaxLength(255) fullName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) companyName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) taxCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) jobTitle?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() need?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) expectedAmount?: number;
  @ApiProperty() @IsUUID() leadSourceId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() campaignId?: string;
  @ApiPropertyOptional({ description: 'Bỏ trống thì giao cho người tạo' })
  @IsOptional()
  @IsUUID()
  ownerEmployeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100) score?: number;
  @ApiPropertyOptional({ enum: LEAD_RATINGS }) @IsOptional() @IsIn(LEAD_RATINGS) rating?: string;
  @ApiPropertyOptional({ enum: LEAD_SIGNALS, isArray: true, description: 'Dấu hiệu chấm điểm' })
  @IsOptional()
  @IsArray()
  @IsIn(LEAD_SIGNALS as any, { each: true })
  signals?: string[];
  @ApiPropertyOptional({ type: BantDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BantDto)
  bant?: BantDto;
  @ApiPropertyOptional() @IsOptional() @IsUUID() territoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() productId?: string;
  @ApiPropertyOptional({ description: 'Phân người theo quy tắc thay vì giao cho người tạo' })
  @IsOptional()
  @IsBoolean()
  autoAssign?: boolean;
}

export class UpdateLeadDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) companyName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) taxCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) jobTitle?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() need?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) expectedAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100) score?: number;
  @ApiPropertyOptional({ enum: LEAD_RATINGS }) @IsOptional() @IsIn(LEAD_RATINGS) rating?: string;
  @ApiPropertyOptional({ enum: LEAD_SIGNALS, isArray: true, description: 'Dấu hiệu chấm điểm' })
  @IsOptional()
  @IsArray()
  @IsIn(LEAD_SIGNALS as any, { each: true })
  signals?: string[];
  @ApiPropertyOptional({ type: BantDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BantDto)
  bant?: BantDto;
  @ApiPropertyOptional() @IsOptional() @IsUUID() territoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() productId?: string;
}

export class AssignLeadDto {
  @ApiProperty() @IsUUID() ownerEmployeeId: string;
}

export class NurtureLeadDto {
  @ApiProperty({ example: '2027-03-01' }) @IsDateString() nurtureUntil: string;
}

export class DisqualifyLeadDto {
  @ApiProperty() @IsUUID() reasonId: string;
}

export class ConvertOpportunityDto {
  @ApiPropertyOptional({ description: 'Bỏ trống thì lấy tên tiềm năng' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;
  @ApiPropertyOptional({ description: 'Bỏ trống thì lấy giai đoạn mở đầu tiên' })
  @IsOptional()
  @IsUUID()
  salesStageId?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) amount?: number;
  @ApiProperty({ example: '2027-02-28' }) @IsDateString() expectedCloseDate: string;
}

/**
 * QT-12/13: chuyển đổi tiềm năng.
 * Có existingCustomerId thì gắn vào khách cũ, không thì tạo khách mới từ newCustomer (hoặc từ dữ liệu tiềm năng).
 * opportunity bỏ trống thì chỉ tạo khách và liên hệ.
 */
export class ConvertLeadDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() existingCustomerId?: string;
  @ApiPropertyOptional({ type: CreateCustomerDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateCustomerDto)
  newCustomer?: CreateCustomerDto;
  @ApiPropertyOptional({ description: 'Gắn vào liên hệ có sẵn của khách cũ' })
  @IsOptional()
  @IsUUID()
  existingContactId?: string;
  @ApiPropertyOptional({ type: CreateContactDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateContactDto)
  newContact?: CreateContactDto;
  @ApiPropertyOptional({ type: ConvertOpportunityDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ConvertOpportunityDto)
  opportunity?: ConvertOpportunityDto;
}

export class LeadFilterDto {
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional({ enum: LEAD_STATUSES }) status?: string;
  @ApiPropertyOptional() leadSourceId?: string;
  @ApiPropertyOptional() ownerEmployeeId?: string;
  @ApiPropertyOptional() rating?: string;
  @ApiPropertyOptional({ description: 'Chỉ lấy tiềm năng đã quá hạn liên hệ lần đầu' })
  overdueFirstContact?: boolean;
}

export class ScoringRuleDto {
  @ApiProperty({ enum: LEAD_SIGNALS }) @IsIn(LEAD_SIGNALS as any) signal: string;
  @ApiProperty() @IsInt() @Min(-100) @Max(100) points: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class SaveScoringDto {
  @ApiProperty({ type: [ScoringRuleDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ScoringRuleDto)
  rules: ScoringRuleDto[];
}
export class SaveAssignmentRuleDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) priority?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() leadSourceId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() territoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() productId?: string;
  @ApiProperty({ enum: ['round_robin', 'least_busy'] })
  @IsIn(['round_robin', 'least_busy'])
  method: string;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  employeeIds: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class SaveWebFormDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty() @IsUUID() leadSourceId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() campaignId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) consentText?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsIn(['sms', 'call', 'email', 'zalo'], { each: true })
  consentChannels?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class SubmitWebFormDto {
  @ApiProperty() @IsNotEmpty() @IsString() @MaxLength(255) fullName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) companyName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) jobTitle?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) need?: string;
  @ApiPropertyOptional({ description: 'Khách tự tích ô đồng ý nhận quảng cáo' })
  @IsOptional()
  @IsBoolean()
  consent?: boolean;
  @ApiPropertyOptional({ description: 'Ô bẫy, người thật không thấy' })
  @IsOptional()
  @IsString()
  website?: string;
}
