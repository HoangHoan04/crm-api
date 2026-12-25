import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { FileDto } from '~/dto';

export class CreateEmployeeDto {
  @ApiProperty({ description: 'Mã nhân viên' })
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  code: string;

  @ApiProperty({ description: 'Tên nhân viên' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  fullName: string;

  @ApiProperty({ description: 'Giới tính' })
  @IsString()
  @MaxLength(10)
  gender: string;

  @ApiProperty({ description: 'Ngày sinh', required: false })
  @IsOptional()
  @IsDateString()
  birthday?: Date;

  @ApiProperty({ description: 'Email', required: false })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiProperty({ description: 'Số điện thoại', required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ description: 'Mô tả', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ description: 'Hình ảnh URL', required: false })
  avatar?: FileDto[];

  @ApiProperty({ description: 'Danh sách ID các role', type: [String] })
  @IsArray()
  @IsUUID(4, { each: true })
  roleIds: string[];
}

export class ChangePasswordEmployeeDto {
  @ApiProperty({ description: 'Mật khẩu mới' })
  @IsString()
  @MinLength(6)
  @MaxLength(50)
  newPassword: string;

  @ApiProperty({ description: 'Xác nhận mật khẩu mới' })
  @IsString()
  @MinLength(6)
  @MaxLength(50)
  confirmPassword: string;
}

export class UpdateEmployeeDto extends CreateEmployeeDto {}

export class FilterEmployeeDto {
  @ApiPropertyOptional({ description: 'Mã nhân viên' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional({ description: 'Tên nhân viên' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: 'Số điện thoại' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ description: 'ID vai trò' })
  @IsOptional()
  @IsUUID()
  roleId?: string;

  @ApiPropertyOptional({ description: 'Giới tính' })
  @IsOptional()
  @IsString()
  gender?: string;

  @ApiPropertyOptional({ description: 'Trạng thái' })
  @IsOptional()
  isDeleted?: boolean;
}

export class HandoverDto {
  @ApiProperty({ description: 'Người nhận bàn giao' })
  @IsUUID()
  toEmployeeId: string;
}
