import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateRoleDto {
  @ApiProperty()
  @IsNotEmpty()
  code: string;

  @ApiProperty()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Danh sách permission key (JSON array hoặc csv)' })
  @IsOptional()
  @IsString()
  permissionKeys?: string;

  @ApiPropertyOptional({ description: 'API allow paths, vd /api/admin/*' })
  @IsOptional()
  @IsString()
  apiAllowPaths?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apiDenyPaths?: string;
}

export class UpdateRoleDto extends CreateRoleDto {}

export class FilterRoleDto {
  @ApiPropertyOptional() code?: string;
  @ApiPropertyOptional() name?: string;
  @ApiPropertyOptional() isDeleted?: boolean;
}
