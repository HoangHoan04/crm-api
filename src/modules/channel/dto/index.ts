import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CreateCatalogDto, UpdateCatalogDto } from '../../catalog/dto';
import { MP_RANK, PAY_METHODS } from '../channel.rules';

const METHODS = PAY_METHODS as unknown as string[];

// ---------- Quầy ----------
export class SavePosProfileDto extends CreateCatalogDto {
  @ApiPropertyOptional() @IsOptional() @IsString() warehouseCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() priceListId?: string;
  @ApiProperty() @IsNumber() @Min(0) cashVarianceLimit: number;
  @ApiPropertyOptional({ description: 'Bỏ trống thì tự tạo khách lẻ cho quầy' })
  @IsOptional()
  @IsUUID()
  walkInCustomerId?: string;
}
export class UpdatePosProfileDto extends UpdateCatalogDto {
  @ApiPropertyOptional() @IsOptional() @IsString() warehouseCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() priceListId?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) cashVarianceLimit?: number;
}

export class MethodAmountDto {
  @ApiProperty({ enum: PAY_METHODS }) @IsIn(METHODS) method: string;
  @ApiProperty() @IsNumber() @Min(0) amount: number;
}

export class OpenShiftDto {
  @ApiProperty() @IsUUID() posProfileId: string;
  @ApiProperty({ type: [MethodAmountDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MethodAmountDto)
  opening: MethodAmountDto[];
}

export class CashMoveDto {
  @ApiProperty({ enum: ['in', 'out'] }) @IsIn(['in', 'out']) direction: string;
  @ApiProperty() @IsNumber() @Min(1) amount: number;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) reason: string;
}

export class CloseShiftDto {
  @ApiProperty({
    type: [MethodAmountDto],
    description: 'Số thực đếm, nhập trước khi thấy số hệ thống (QT-66)',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MethodAmountDto)
  counted: MethodAmountDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) varianceReason?: string;
}

export class ShiftFilterDto {
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() posProfileId?: string;
}

export class PosLineDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiProperty() @IsNumber() @Min(0.001) qty: number;
  @ApiPropertyOptional({ description: 'Giảm giá tay, cần quyền quản lý (QT-68)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;
}

export class CreatePosSaleDto {
  @ApiProperty({ type: [PosLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PosLineDto)
  lines: PosLineDto[];
  @ApiProperty({ type: [MethodAmountDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => MethodAmountDto)
  payments: MethodAmountDto[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) customerPhone?: string;
  @ApiPropertyOptional({
    description: 'Mã máy quầy sinh, gửi lại khi đồng bộ không tạo trùng (QT-70)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  clientRef?: string;
  @ApiPropertyOptional({ description: 'Giờ bán thực tế khi bán lúc mất mạng' })
  @IsOptional()
  @IsDateString()
  soldAt?: string;
  @ApiPropertyOptional({ type: [String], description: 'Mã giảm giá khách đưa (K-04)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  couponCodes?: string[];
  @ApiPropertyOptional({
    description:
      'Áp khuyến mại. Máy quầy bán lúc mất mạng không gửi cờ này vì đã thu theo giá thường',
  })
  @IsOptional()
  @IsBoolean()
  usePromotions?: boolean;
  @ApiPropertyOptional({ description: 'Số điểm đổi thành giảm giá (QT-52)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  redeemPoints?: number;
}

export class QuoteDto {
  @ApiProperty({ type: [PosLineDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PosLineDto)
  lines: PosLineDto[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) redeemPoints?: number;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  couponCodes?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() usePromotions?: boolean;
}

export class ReturnLineDto {
  @ApiProperty() @IsUUID() lineId: string;
  @ApiProperty() @IsNumber() @Min(0.001) qty: number;
}
export class PosReturnDto {
  @ApiProperty({ type: [ReturnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineDto)
  lines: ReturnLineDto[];
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) reason: string;
}

export class PosSaleFilterDto {
  @ApiPropertyOptional() shiftId?: string;
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() saleType?: string;
}

// ---------- Sàn ----------
export class SaveShopDto {
  @ApiProperty({ enum: ['shopee', 'lazada', 'tiktok', 'tiki'] })
  @IsIn(['shopee', 'lazada', 'tiktok', 'tiki'])
  platform: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) shopCode: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) stockSyncPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) stockThreshold?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() warehouseCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(90) settlementDays?: number;
}

export class SaveItemMapDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) platformSku: string;
  @ApiProperty() @IsUUID() productId: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.001) qtyPerSku?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) platformItemId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) platformModelId?: string;
}
export class ConnectShopDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200) clientId: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) clientSecret: string;
}
export class UpdateConnectionDto {
  @ApiProperty() @IsBoolean() autoPull: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() autoPushStock?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() autoSettle?: boolean;
}

export class StockItemDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiProperty() @IsNumber() available: number;
}
export class StockPushDto {
  @ApiPropertyOptional({ type: [StockItemDto], description: 'Trống thì lấy tồn từ Kho vận' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockItemDto)
  items?: StockItemDto[];
}

export class IngestLineDto {
  @ApiProperty() @IsString() @IsNotEmpty() platformSku: string;
  @ApiProperty() @IsString() @IsNotEmpty() itemName: string;
  @ApiProperty() @IsNumber() @Min(0.001) qty: number;
  @ApiProperty() @IsNumber() @Min(0) unitPrice: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) sellerDiscount?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) platformItemId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) platformModelId?: string;
}
export class IngestOrderDto {
  @ApiProperty() @IsUUID() shopId: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) platformOrderNo: string;
  @ApiProperty() @IsDateString() orderedAt: string;
  @ApiPropertyOptional() @IsOptional() @IsString() buyerName?: string;
  @ApiPropertyOptional({ enum: Object.keys(MP_RANK) })
  @IsOptional()
  @IsIn(Object.keys(MP_RANK))
  status?: string;
  @ApiProperty({ type: [IngestLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => IngestLineDto)
  lines: IngestLineDto[];
}
export class StatusEventDto {
  @ApiProperty() @IsUUID() shopId: string;
  @ApiProperty() @IsString() @IsNotEmpty() platformOrderNo: string;
  @ApiProperty({ enum: Object.keys(MP_RANK) }) @IsIn(Object.keys(MP_RANK)) status: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() at?: string;
}
export class ReceiveReturnDto {
  @ApiProperty({ description: 'Kết quả kiểm hàng hoàn' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  condition: string;
}
export class MpOrderFilterDto {
  @ApiPropertyOptional() shopId?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() needsMapping?: boolean;
  @ApiPropertyOptional({ description: 'Đã giao quá hạn mà sàn chưa trả tiền (QT-76)' })
  unpaidOverdue?: boolean;
  @ApiPropertyOptional() keyword?: string;
}

export class SettlementLineDto {
  @ApiProperty() @IsString() @IsNotEmpty() platformOrderNo: string;
  @ApiProperty() @IsNumber() saleAmount: number;
  @ApiProperty() @IsNumber() @Min(0) platformFee: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) shippingFee?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) otherFee?: number;
  @ApiProperty() @IsNumber() netAmount: number;
}
export class ImportSettlementDto {
  @ApiProperty() @IsUUID() shopId: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) settlementNo: string;
  @ApiProperty() @IsDateString() periodFrom: string;
  @ApiProperty() @IsDateString() periodTo: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() paidAt?: string;
  @ApiProperty({ type: [SettlementLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SettlementLineDto)
  lines: SettlementLineDto[];
}
export class SettlementFilterDto {
  @ApiPropertyOptional() shopId?: string;
}

// ---------- Nhà phân phối ----------
export class SaveDistributorDto {
  @ApiProperty() @IsUUID() customerId: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(5) level?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() parentDistributorId?: string;
  @ApiPropertyOptional({ enum: ['warn', 'block'] })
  @IsOptional()
  @IsIn(['warn', 'block'])
  stockPolicy?: string;
}
export class UpdateDistributorDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(5) level?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() parentDistributorId?: string;
  @ApiPropertyOptional({ enum: ['warn', 'block'] })
  @IsOptional()
  @IsIn(['warn', 'block'])
  stockPolicy?: string;
}
export class AssignOutletDto {
  @ApiProperty() @IsUUID() outletId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) itemGroupCode?: string;
  @ApiProperty() @IsDateString() effectiveFrom: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() effectiveTo?: string;
}
export class EndOutletDto {
  @ApiProperty() @IsDateString() effectiveTo: string;
}
export class StockMoveDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiProperty({ enum: ['opening', 'return_to_company', 'adjustment'] })
  @IsIn(['opening', 'return_to_company', 'adjustment'])
  moveType: string;
  @ApiProperty({ description: 'Số lượng; điều chỉnh kiểm kê nhập âm khi thiếu' })
  @IsNumber()
  qty: number;
  @ApiProperty() @IsDateString() moveDate: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) note?: string;
}
export class DistributorLineDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiProperty() @IsNumber() @Min(0.001) qty: number;
  @ApiProperty() @IsNumber() @Min(0) unitPrice: number;
}
export class SaveDistributorOrderDto {
  @ApiPropertyOptional({ description: 'Mã chống trùng do máy tạo khi mất mạng' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  clientRef?: string;
  @ApiProperty() @IsUUID() distributorId: string;
  @ApiProperty() @IsUUID() outletId: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() orderDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiProperty({ type: [DistributorLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => DistributorLineDto)
  lines: DistributorLineDto[];
}
export class DistributorReturnDto {
  @ApiProperty({ type: [ReturnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineDto)
  lines: ReturnLineDto[];
}
export class DistributorOrderFilterDto {
  distributorIds?: string[];
  @ApiPropertyOptional() unverified?: boolean;
  @ApiPropertyOptional() distributorId?: string;
  @ApiPropertyOptional() outletId?: string;
  @ApiPropertyOptional() employeeId?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() flagged?: boolean;
}
export class StockReportQueryDto {
  @ApiProperty() @IsDateString() from: string;
  @ApiProperty() @IsDateString() to: string;
}

// ---------- Thưởng nhà phân phối (QT-81) ----------
export class VerifyOrdersDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  ids: string[];
}
export class SaveBonusSchemeDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty() @IsNumber() @Min(0) minSellOut: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(100) ratePercent: number;
  @ApiProperty() @IsDateString() effectiveFrom: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() effectiveTo?: string;
}

// ---------- Cổng nhà phân phối (QT-83) ----------
export class CreatePortalAccountDto {
  @ApiProperty({ description: 'Tên đăng nhập' })
  @IsString()
  @MinLength(4)
  @MaxLength(50)
  @Matches(/^[a-zA-Z0-9._-]+$/)
  username: string;
}
export class PortalSellOutDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) clientRef?: string;
  @ApiProperty() @IsUUID() outletId: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() orderDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiProperty({ type: [DistributorLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => DistributorLineDto)
  lines: DistributorLineDto[];
}
export class PortalPurchaseLineDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiProperty() @IsNumber() @Min(0.001) qty: number;
}
export class PortalPurchaseDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString() expectedDeliveryDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) shipToAddress?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @ApiProperty({ type: [PortalPurchaseLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PortalPurchaseLineDto)
  lines: PortalPurchaseLineDto[];
}
