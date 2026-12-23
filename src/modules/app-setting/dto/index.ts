import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateAppSettingDto {
  @ApiProperty()
  @IsNotEmpty()
  settingKey: string;

  @ApiProperty()
  @IsNotEmpty()
  tab: string;

  @ApiProperty()
  @IsNotEmpty()
  fieldType: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  value?: string;
}

export class UpdateAppSettingDto extends CreateAppSettingDto {}

export class FilterAppSettingDto {
  @ApiPropertyOptional() settingKey?: string;
  @ApiPropertyOptional() tab?: string;
  @ApiPropertyOptional() isDeleted?: boolean;
}

export class UpsertAppSettingDto extends CreateAppSettingDto {}
