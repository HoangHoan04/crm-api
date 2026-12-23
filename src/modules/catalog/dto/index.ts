import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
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
} from 'class-validator';

export class CreateCatalogDto {
  @ApiProperty() @IsNotEmpty() @IsString() @MaxLength(50) code: string;
  @ApiProperty() @IsNotEmpty() @IsString() @MaxLength(255) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) description?: string;
}

export class UpdateCatalogDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) code?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) description?: string;
}

export class CatalogFilterDto {
  @ApiPropertyOptional() code?: string;
  @ApiPropertyOptional() name?: string;
  @ApiPropertyOptional() isActive?: boolean;
}

export const LEAD_CHANNELS = [
  'web',
  'social',
  'phone',
  'event',
  'referral',
  'marketplace',
  'other',
];
export const REASON_APPLIES_TO = ['lead_disqualify', 'opportunity_lost', 'return', 'ticket_close'];
export const STAGE_TYPES = ['open', 'won', 'lost'];

export class CreateLeadSourceDto extends CreateCatalogDto {
  @ApiProperty({ enum: LEAD_CHANNELS }) @IsIn(LEAD_CHANNELS) channel: string;
}
export class UpdateLeadSourceDto extends UpdateCatalogDto {
  @ApiPropertyOptional({ enum: LEAD_CHANNELS }) @IsOptional() @IsIn(LEAD_CHANNELS) channel?: string;
}

export class CreateReasonCodeDto extends CreateCatalogDto {
  @ApiProperty({ enum: REASON_APPLIES_TO }) @IsIn(REASON_APPLIES_TO) appliesTo: string;
}
export class UpdateReasonCodeDto extends UpdateCatalogDto {
  @ApiPropertyOptional({ enum: REASON_APPLIES_TO })
  @IsOptional()
  @IsIn(REASON_APPLIES_TO)
  appliesTo?: string;
}

export class CreateTerritoryDto extends CreateCatalogDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() parentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() managerEmployeeId?: string;
}
export class UpdateTerritoryDto extends UpdateCatalogDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() parentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() managerEmployeeId?: string;
}

export class CreateSalesStageDto extends CreateCatalogDto {
  @ApiProperty() @IsInt() @Min(1) stageOrder: number;
  @ApiProperty({ enum: STAGE_TYPES }) @IsIn(STAGE_TYPES) stageType: string;
  @ApiProperty() @IsNumber() @Min(0) @Max(100) probability: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) entryCriteria?: string;
}
export class UpdateSalesStageDto extends UpdateCatalogDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) stageOrder?: number;
  @ApiPropertyOptional({ enum: STAGE_TYPES }) @IsOptional() @IsIn(STAGE_TYPES) stageType?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) probability?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) entryCriteria?: string;
}

export class SetActiveDto {
  @ApiProperty() @IsBoolean() isActive: boolean;
}
