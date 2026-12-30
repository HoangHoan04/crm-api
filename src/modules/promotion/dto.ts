import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PROMOTION_CHANNELS, PROMOTION_TYPES } from '~/entities';
import { CreateCatalogDto } from '../catalog/dto';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Dùng cho cả tạo và sửa: màn hình luôn gửi đủ các trường. */
export class SavePromotionDto extends CreateCatalogDto {
  @ApiProperty({ enum: PROMOTION_TYPES }) @IsIn(PROMOTION_TYPES) promoType: string;
  @ApiProperty() @IsDateString() validFrom: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() validTo?: string | null;
  @ApiPropertyOptional() @IsOptional() @Matches(HHMM) timeFrom?: string | null;
  @ApiPropertyOptional() @IsOptional() @Matches(HHMM) timeTo?: string | null;
  @ApiPropertyOptional({ type: [Number] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays?: number[];
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(PROMOTION_CHANNELS, { each: true })
  channels: string[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerGroupId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() minTierId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minAmount?: number;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID(undefined, { each: true })
  productIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) discountPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) discountAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) maxDiscount?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.001) buyQty?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.001) getQty?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() getProductId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requiresCode?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() stackable?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(9999) priority?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) usageLimit?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) perCustomerLimit?: number | null;
}

export class CreateCodesDto {
  @ApiPropertyOptional({ description: 'Một mã tự đặt, dùng chung cho mọi khách' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  code?: string;
  @ApiPropertyOptional({ description: 'Số mã ngẫu nhiên cần sinh' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5000)
  count?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) prefix?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) usageLimit?: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() expiresOn?: string;
}
export class PromotionFilterDto {
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() promoType?: string;
  @ApiPropertyOptional() running?: boolean;
}
export class CodeFilterDto {
  @ApiPropertyOptional() keyword?: string;
}
