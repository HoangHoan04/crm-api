import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CHANNELS, SUBJECT_TYPES } from '../privacy/privacy.rules';
import { CONDITIONS, EXITS, STEP_TYPES, TRIGGERS } from './automation.rules';

const list = (x: readonly string[]) => x as string[];
/** Kịch bản gửi được qua các kênh này; gọi điện là việc giao cho người. */
const SEND_CHANNELS = CHANNELS.filter(c => c !== 'call');

export class TriggerDto {
  @ApiProperty({ enum: TRIGGERS }) @IsIn(list(TRIGGERS)) type: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(730) days?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() leadSourceId?: string;
}
export class ConditionDto {
  @ApiProperty({ enum: CONDITIONS }) @IsIn(list(CONDITIONS)) type: string;
  @ApiPropertyOptional() @IsOptional() value?: string | number;
}
export class ExitDto {
  @ApiProperty({ enum: EXITS }) @IsIn(list(EXITS)) type: string;
  @ApiPropertyOptional() @IsOptional() value?: string | number;
}
export class StepDto {
  @ApiProperty({ enum: STEP_TYPES }) @IsIn(list(STEP_TYPES)) type: any;
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['always', 'clicked_last', 'not_clicked_last'])
  onlyIf?: any;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(365) days?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(8760) hours?: number;
  @ApiPropertyOptional() @IsOptional() @IsIn(SEND_CHANNELS) channel?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) subject?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) body?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() abTestId?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(-10000) @Max(10000) delta?: number;
}
export class SaveScenarioDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @ApiProperty() @ValidateNested() @Type(() => TriggerDto) trigger: TriggerDto;
  @ApiProperty({ type: [ConditionDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConditionDto)
  conditions: ConditionDto[];
  @ApiProperty({ type: [ExitDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExitDto)
  exitConditions: ExitDto[];
  @ApiProperty({ type: [StepDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => StepDto)
  steps: StepDto[];
}
export class EnrollDto {
  @ApiProperty() @IsIn(list(SUBJECT_TYPES)) subjectType: string;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @IsUUID('4', { each: true })
  subjectIds: string[];
}
export class EnrollmentFilterDto {
  @ApiPropertyOptional() status?: string;
}
export class SaveAbTestDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty({ enum: ['click_rate', 'conversion_rate'] })
  @IsIn(['click_rate', 'conversion_rate'])
  metric: string;
  @ApiProperty() @IsInt() @Min(30) @Max(1_000_000) sampleSize: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) subjectA?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(5000) bodyA: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) subjectB?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(5000) bodyB: string;
}
export class ChooseAttributionDto {
  @ApiProperty() @IsInt() @Min(2020) @Max(2100) year: number;
  @ApiProperty({ enum: ['first', 'last', 'even'] }) @IsIn(['first', 'last', 'even']) model: string;
}
