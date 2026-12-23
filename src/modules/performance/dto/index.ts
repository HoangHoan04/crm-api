import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const PERIOD = /^\d{4}-(0[1-9]|1[0-2]|Q[1-4])$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export class SaveTeamDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(50) code: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() leaderEmployeeId?: string;
  @ApiProperty({ type: [String] }) @IsArray() @IsUUID('4', { each: true }) memberIds: string[];
}

export class TargetItemDto {
  @ApiProperty({ enum: ['company', 'team', 'employee'] })
  @IsIn(['company', 'team', 'employee'])
  level: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() teamId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?: string;
  @ApiProperty() @IsNumber() @Min(0) targetAmount: number;
}
export class SaveTargetsDto {
  @ApiProperty({ example: '2027-01' }) @Matches(PERIOD) period: string;
  @ApiProperty({ enum: ['booked', 'revenue', 'collection'] })
  @IsIn(['booked', 'revenue', 'collection'])
  metric: string;
  @ApiProperty({ type: [TargetItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TargetItemDto)
  items: TargetItemDto[];
}
export class ProgressQueryDto {
  @ApiProperty() @Matches(PERIOD) period: string;
  @ApiPropertyOptional({ enum: ['booked', 'revenue', 'collection'] })
  @IsOptional()
  @IsIn(['booked', 'revenue', 'collection'])
  metric?: string;
}

export class SavePolicyDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty() @IsNumber() @Min(0) @Max(100) ratePercent: number;
  @ApiProperty() @IsDateString() effectiveFrom: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class SplitItemDto {
  @ApiProperty() @IsUUID() employeeId: string;
  @ApiProperty() @IsNumber() @Min(0.01) @Max(100) sharePercent: number;
}
export class SaveSplitsDto {
  @ApiProperty({ type: [SplitItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SplitItemDto)
  splits: SplitItemDto[];
}

export class PeriodDto {
  @ApiProperty({ example: '2027-01' }) @Matches(MONTH) period: string;
}
export class DisputeDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) note: string;
}
