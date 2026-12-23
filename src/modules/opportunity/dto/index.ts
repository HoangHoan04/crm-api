import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export const OPPORTUNITY_TYPES = ['new', 'upsell', 'renewal'];
export const FORECAST_CATEGORIES = ['pipeline', 'best_case', 'commit', 'omitted'];

export class CreateOpportunityDto {
  @ApiProperty() @IsNotEmpty() @IsString() @MaxLength(255) name: string;
  @ApiProperty() @IsUUID() customerId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() contactId?: string;
  @ApiPropertyOptional({ description: 'Bỏ trống thì lấy giai đoạn mở đầu tiên' })
  @IsOptional()
  @IsUUID()
  salesStageId?: string;
  @ApiPropertyOptional({ enum: OPPORTUNITY_TYPES })
  @IsOptional()
  @IsIn(OPPORTUNITY_TYPES)
  opportunityType?: string;
  @ApiProperty() @IsNumber() @Min(0) amount: number;
  @ApiProperty({ example: '2027-02-28' }) @IsDateString() expectedCloseDate: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) nextStep?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() nextStepDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ownerEmployeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() leadSourceId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() campaignId?: string;
}

export class UpdateOpportunityDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() contactId?: string;
  @ApiPropertyOptional({ enum: OPPORTUNITY_TYPES })
  @IsOptional()
  @IsIn(OPPORTUNITY_TYPES)
  opportunityType?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) amount?: number;
  @ApiPropertyOptional({ enum: FORECAST_CATEGORIES })
  @IsOptional()
  @IsIn(FORECAST_CATEGORIES)
  forecastCategory?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) nextStep?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() nextStepDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) competitor?: string;
}

export class ChangeStageDto {
  @ApiProperty() @IsUUID() salesStageId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class CloseLostDto {
  @ApiProperty() @IsUUID() reasonId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) competitor?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class CloseWonDto {
  @ApiPropertyOptional({ description: 'Giá trị chốt cuối, bỏ trống thì giữ nguyên' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ChangeCloseDateDto {
  @ApiProperty({ example: '2027-03-31' }) @IsDateString() expectedCloseDate: string;
  @ApiProperty() @IsNotEmpty() @IsString() @MaxLength(500) reason: string;
}

export class ReopenDto {
  @ApiProperty() @IsUUID() salesStageId: string;
  @ApiProperty() @IsNotEmpty() @IsString() @MaxLength(500) reason: string;
}

export class OpportunityFilterDto {
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() salesStageId?: string;
  @ApiPropertyOptional() ownerEmployeeId?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() closeFrom?: string;
  @ApiPropertyOptional() closeTo?: string;
}

export class ForecastQueryDto {
  @ApiProperty({ example: '2027-01-01' }) @IsDateString() from: string;
  @ApiProperty({ example: '2027-03-31' }) @IsDateString() to: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ownerEmployeeId?: string;
}
