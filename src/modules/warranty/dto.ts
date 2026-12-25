import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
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

export class RegisterWarrantyDto {
  @ApiProperty({ type: [String], description: 'Danh sách số sê-ri' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(100, { each: true })
  serialNos: string[];
  @ApiProperty() @IsUUID() productId: string;
  @ApiProperty() @IsUUID() customerId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() salesOrderId?: string;
  @ApiProperty() @IsDateString() deliveredDate: string;
  @ApiPropertyOptional({ description: 'Bỏ trống thì lấy theo sản phẩm' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(240)
  warrantyMonths?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class WarrantyFilterDto {
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() productId?: string;
  @ApiPropertyOptional({ description: 'Sắp hết hạn trong số ngày này' }) expiringDays?: number;
}
export class CreateClaimDto {
  @ApiProperty() @IsUUID() warrantyId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ticketId?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(4000) issue: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) defectLocation?: string;
}
export class UpdateClaimDto {
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional({ enum: ['repair', 'replace', 'paid_repair'] })
  @IsOptional()
  @IsIn(['repair', 'replace', 'paid_repair'])
  resolution?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) repairFee?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) replacementSerialNo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) defectLocation?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) workNote?: string;
}
export class ClaimFilterDto {
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() warrantyId?: string;
}
