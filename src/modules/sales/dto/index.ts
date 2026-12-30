import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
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
  ValidateNested,
} from 'class-validator';
import { CreateCatalogDto, UpdateCatalogDto } from '../../catalog/dto';

// ---------- Hàng hóa ----------
export class CreateProductDto extends CreateCatalogDto {
  @ApiProperty() @IsString() @MaxLength(50) uomCode: string;
  @ApiProperty() @IsNumber() @Min(0) @Max(100) vatRate: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) standardCost?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) warrantyMonths?: number;
}
export class UpdateProductDto extends UpdateCatalogDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) uomCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) vatRate?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) standardCost?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) warrantyMonths?: number;
}

// ---------- Điều khoản thanh toán ----------
export const DUE_BASIS = ['order_date', 'invoice_date', 'delivery_date'];
export class CreatePaymentTermDto extends CreateCatalogDto {
  @ApiProperty() @IsNumber() @Min(0) @Max(100) depositPercent: number;
  @ApiProperty() @IsInt() @Min(0) creditDays: number;
  @ApiProperty({ enum: DUE_BASIS }) @IsIn(DUE_BASIS) dueBasis: string;
}
export class UpdatePaymentTermDto extends UpdateCatalogDto {
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) depositPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) creditDays?: number;
  @ApiPropertyOptional({ enum: DUE_BASIS }) @IsOptional() @IsIn(DUE_BASIS) dueBasis?: string;
}

// ---------- Ma trận duyệt ----------
export class ApprovalRuleItemDto {
  @ApiProperty() @IsInt() @Min(0) level: number;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty() @IsNumber() @Min(0) @Max(100) maxDiscountPercent: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) approverRoleCode?: string;
}
export class SaveApprovalRulesDto {
  @ApiProperty({ type: [ApprovalRuleItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ApprovalRuleItemDto)
  rules: ApprovalRuleItemDto[];
}

// ---------- Bảng giá ----------
export class PriceListItemDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) uomCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.0001) minQty?: number;
  @ApiProperty() @IsNumber() @Min(0) unitPrice: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) floorPrice?: number;
}
export class SavePriceListDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) code?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty() @IsDateString() validFrom: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() validTo?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerGroupId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiProperty({ type: [PriceListItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PriceListItemDto)
  items: PriceListItemDto[];
}
export class PriceLookupDto {
  @ApiProperty() @IsUUID() customerId: string;
  @ApiProperty({ type: [String] }) @IsArray() @IsUUID('4', { each: true }) productIds: string[];
  @ApiPropertyOptional() @IsOptional() @IsDateString() date?: string;
}

// ---------- Hạn mức nợ ----------
export const CREDIT_CONTROL = ['block', 'warn', 'allow'];
export class SetCreditDto {
  @ApiProperty() @IsNumber() @Min(0) creditLimit: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) maxOverdueDays?: number;
  @ApiProperty({ enum: CREDIT_CONTROL }) @IsIn(CREDIT_CONTROL) controlLevel: string;
  @ApiPropertyOptional({ description: 'Mặc định hôm nay' })
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;
}

// ---------- Báo giá ----------
export class QuotationLineDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) description?: string;
  @ApiProperty() @IsNumber() @Min(0.0001) qty: number;
  @ApiPropertyOptional({ description: 'Bỏ trống thì lấy theo bảng giá (QT-28)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  listPrice?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) lineDiscountPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
}
export class SaveQuotationDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() opportunityId?: string;
  @ApiPropertyOptional({ description: 'Bắt buộc nếu không có cơ hội' })
  @IsOptional()
  @IsUUID()
  customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() contactId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() quoteDate?: string;
  @ApiProperty() @IsDateString() validUntil: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) orderDiscountPercent?: number;
  @ApiPropertyOptional({ description: 'Số điểm khách muốn đổi (QT-52)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  redeemPoints?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() terms?: string;
  @ApiProperty({ type: [QuotationLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => QuotationLineDto)
  lines: QuotationLineDto[];
}
export class CommentDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) comment?: string;
}
export class RequiredCommentDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) comment: string;
}
export class RejectQuotationDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() reasonId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) comment?: string;
}
export class ExtendQuotationDto {
  @ApiProperty() @IsDateString() validUntil: string;
}
export class QuotationFilterDto {
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() opportunityId?: string;
  @ApiPropertyOptional() ownerEmployeeId?: string;
  @ApiPropertyOptional({ description: 'Chỉ bản mới nhất của mỗi mã (mặc định có)' })
  latestOnly?: boolean;
  @ApiPropertyOptional({ description: 'Chỉ báo giá tôi duyệt được' }) awaitingMyApproval?: boolean;
}

// ---------- Đơn hàng ----------
export class OrderLineDto extends QuotationLineDto {
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) overDeliveryPercent?: number;
}
export class SaveOrderDto {
  @ApiPropertyOptional({ description: 'Hợp đồng (NV-06)' })
  @IsOptional()
  @IsUUID()
  contractId?: string;
  @ApiProperty() @IsUUID() customerId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() contactId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() opportunityId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() orderDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() expectedDeliveryDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) shipToAddress?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() paymentTermId?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) orderDiscountPercent?: number;
  @ApiPropertyOptional({ description: 'Số điểm khách muốn đổi (QT-52)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  redeemPoints?: number;
  @ApiPropertyOptional({ type: [String], description: 'Mã giảm giá khách đưa (K-04)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  couponCodes?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
  @ApiProperty({ type: [OrderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  lines: OrderLineDto[];
}
export class OrderFromQuotationDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString() expectedDeliveryDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) shipToAddress?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() paymentTermId?: string;
}
export class DeliveryLineDto {
  @ApiProperty() @IsUUID() lineId: string;
  @ApiProperty() @IsNumber() @Min(0.0001) qty: number;
}
export class RecordDeliveryDto {
  @ApiProperty({ type: [DeliveryLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => DeliveryLineDto)
  lines: DeliveryLineDto[];
  @ApiPropertyOptional({ description: 'Số phiếu xuất bên Kho vận' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;
}
export class OrderFilterDto {
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() ownerEmployeeId?: string;
  @ApiPropertyOptional() deliveryStatus?: string;
  @ApiPropertyOptional() dateFrom?: string;
  @ApiPropertyOptional() dateTo?: string;
}

// ---------- Báo giá trực tuyến ----------
export class QuoteAskDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) name: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(2000) text: string;
}
export class QuoteReplyDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(2000) text: string;
}
export class QuoteDecideDto {
  @ApiProperty({ enum: ['accepted', 'rejected'] })
  @IsIn(['accepted', 'rejected'])
  decision: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) text?: string;
}
