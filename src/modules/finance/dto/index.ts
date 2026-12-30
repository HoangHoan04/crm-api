import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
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

export class SaveContractDto {
  @ApiProperty() @IsUUID() customerId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() quotationId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() opportunityId?: string;
  @ApiProperty({ enum: ['single', 'framework'] })
  @IsIn(['single', 'framework'])
  contractType: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) title: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) contractValue?: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() paymentTermId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
}
export class SignContractDto {
  @ApiProperty() @IsDateString() signedDate: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) contractNo?: string;
}
export class ContractFilterDto {
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() expiringDays?: number;
  @ApiPropertyOptional() keyword?: string;
}

export class IssueInvoiceDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(50) invoiceNo: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) invoiceSymbol?: string;
  @ApiProperty() @IsDateString() invoiceDate: string;
}
export class QrAccountDto {
  @ApiProperty({ description: 'Mã BIN ngân hàng do NAPAS cấp' })
  @Matches(/^\d{6}$/)
  bankBin: string;
  @ApiProperty() @Matches(/^[A-Za-z0-9]{4,19}$/) accountNo: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) accountName: string;
  @ApiProperty() @IsBoolean() autoConfirm: boolean;
}
export class AdjustmentLineDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() salesOrderLineId?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) description: string;
  @ApiProperty() @IsNumber() @Min(0.0001) qty: number;
  @ApiProperty({ description: 'Điều chỉnh: phần chênh lệch, luôn nhập số dương' })
  @IsNumber()
  @Min(0)
  unitPrice: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(100) taxRate: number;
}
export class AdjustInvoiceDto {
  @ApiProperty({ enum: ['increase', 'decrease', 'info', 'replace'] })
  @IsIn(['increase', 'decrease', 'info', 'replace'])
  type: 'increase' | 'decrease' | 'info' | 'replace';
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) reason: string;
  @ApiPropertyOptional({ type: [AdjustmentLineDto], description: 'Bỏ trống khi type = info' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AdjustmentLineDto)
  lines?: AdjustmentLineDto[];
}
export class InvoiceFilterDto {
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() salesOrderId?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() kind?: string;
  @ApiPropertyOptional() openOnly?: boolean;
  @ApiPropertyOptional() overdue?: boolean;
  @ApiPropertyOptional() keyword?: string;
}

export class AllocationInputDto {
  @ApiProperty() @IsUUID() invoiceId: string;
  @ApiProperty() @IsNumber() @Min(0.01) amount: number;
}
export class CreatePaymentDto {
  @ApiProperty() @IsUUID() customerId: string;
  @ApiProperty() @IsNumber() @Min(1) amount: number;
  @ApiProperty() @IsDateString() receivedDate: string;
  @ApiProperty({ enum: ['cash', 'transfer', 'card'] })
  @IsIn(['cash', 'transfer', 'card'])
  method: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiPropertyOptional({ description: 'Tiền cọc cho đơn này' })
  @IsOptional()
  @IsUUID()
  salesOrderId?: string;
  @ApiPropertyOptional({ type: [AllocationInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AllocationInputDto)
  allocations?: AllocationInputDto[];
  @ApiPropertyOptional({
    default: true,
    description: 'Phần còn lại tự gắn vào hóa đơn đến hạn sớm nhất',
  })
  @IsOptional()
  @IsBoolean()
  autoAllocate?: boolean;
}
export class AllocatePaymentDto {
  @ApiPropertyOptional({ type: [AllocationInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AllocationInputDto)
  allocations?: AllocationInputDto[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() autoAllocate?: boolean;
}
export class PaymentFilterDto {
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() kind?: string;
  @ApiPropertyOptional() hasUnallocated?: boolean;
  @ApiPropertyOptional() from?: string;
  @ApiPropertyOptional() to?: string;
}

export class ReturnLineInputDto {
  @ApiProperty() @IsUUID() salesOrderLineId: string;
  @ApiProperty() @IsNumber() @Min(0.0001) qty: number;
}
export class CreateReturnDto {
  @ApiProperty() @IsUUID() salesOrderId: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
  @ApiProperty({ enum: ['exchange', 'offset_debt', 'refund'] })
  @IsIn(['exchange', 'offset_debt', 'refund'])
  resolution: string;
  @ApiProperty({ type: [ReturnLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineInputDto)
  lines: ReturnLineInputDto[];
}
export class ReturnFilterDto {
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() salesOrderId?: string;
  @ApiPropertyOptional() status?: string;
}

export class CollectionNoteDto {
  @ApiProperty() @IsUUID() customerId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() invoiceId?: string;
  @ApiProperty({ enum: ['call', 'meeting', 'reminder', 'escalate'] })
  @IsIn(['call', 'meeting', 'reminder', 'escalate'])
  noteType: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(1000) note: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() promiseDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) promiseAmount?: number;
}
export class AgingQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() ownerEmployeeId?: string;
}

export class BankFilterDto {
  @ApiPropertyOptional({ enum: ['new', 'matched', 'ignored'] }) status?: string;
  @ApiPropertyOptional({ enum: ['in', 'out'] }) direction?: string;
  @ApiPropertyOptional() keyword?: string;
}
export class ConfirmBankTxDto {
  @ApiProperty() @IsUUID() customerId: string;
  @ApiPropertyOptional({ description: 'Tiền cọc cho đơn này' })
  @IsOptional()
  @IsUUID()
  salesOrderId?: string;
  @ApiPropertyOptional({ type: [AllocationInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AllocationInputDto)
  allocations?: AllocationInputDto[];
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() autoAllocate?: boolean;
}
export class AccountingExportDto {
  @ApiProperty() @Matches(/^\d{4}-\d{2}-\d{2}$/) from: string;
  @ApiProperty() @Matches(/^\d{4}-\d{2}-\d{2}$/) to: string;
}
/** Nội dung SePay gửi; trường lạ hoặc thiếu không được làm hỏng việc nhận. */
export class SepayEventDto {
  @ApiProperty() id: number | string;
  @ApiPropertyOptional() gateway?: string;
  @ApiProperty() transactionDate: string;
  @ApiProperty() accountNumber: string;
  @ApiPropertyOptional() content?: string;
  @ApiProperty({ enum: ['in', 'out'] }) transferType: string;
  @ApiPropertyOptional() description?: string;
  @ApiProperty() transferAmount: number;
  @ApiPropertyOptional() referenceCode?: string;
}
