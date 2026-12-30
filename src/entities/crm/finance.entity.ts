import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { CustomerEntity } from './customer.entity';
import { ProductEntity } from './product.entity';
import { PaymentTermEntity } from './sales-catalog.entity';
import { SalesOrderEntity } from './sales-order.entity';

const money = { type: 'numeric', precision: 18, scale: 2, default: 0 } as const;
const qty = { type: 'numeric', precision: 18, scale: 4 } as const;

// ===================== NV-06: Hợp đồng =====================

/** Bảng `contracts` — Hợp đồng ghi cam kết; hợp đồng khung có nhiều đơn hàng. */
@Entity('contracts')
@Index('ux_contracts_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_contracts_end', ['status', 'endDate'])
export class ContractEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiPropertyOptional({ description: 'Số hợp đồng ghi trên giấy' })
  @Column({ type: 'varchar', length: 100, nullable: true })
  contractNo?: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) quotationId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) opportunityId?: string;
  @ApiProperty({ enum: ['single', 'framework'] })
  @Column({ type: 'varchar', length: 20, default: 'single' })
  contractType: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) title: string;
  @ApiProperty({ description: 'Giá trị cam kết; hợp đồng khung có thể là hạn mức' })
  @Column(money)
  contractValue: number;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) signedDate?: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) startDate?: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) endDate?: string;
  @ApiProperty({ enum: ['draft', 'legal_review', 'signed', 'expired', 'terminated'] })
  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) paymentTermId?: string;
  @ApiProperty() @Column({ type: 'uuid' }) ownerEmployeeId: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) note?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  terminateReason?: string;
  @ApiPropertyOptional({ description: 'Đã nhắc gia hạn trước 60 / 30 ngày' })
  @Column({ type: 'boolean', default: false })
  reminded60: boolean;
  @ApiPropertyOptional() @Column({ type: 'boolean', default: false }) reminded30: boolean;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) renewedFromId?: string;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'ownerEmployeeId' })
  ownerEmployee?: EmployeeEntity;
  @ManyToOne(() => PaymentTermEntity)
  @JoinColumn({ name: 'paymentTermId' })
  paymentTerm?: PaymentTermEntity;
}

export interface EInvoiceResult {
  invoiceNo: string;
  invoiceSymbol?: string;
  invoiceDate: string;
  taxAuthorityCode?: string;
  lookupCode?: string;
}

// ===================== NV-07: Hóa đơn, công nợ, thu tiền =====================

/**
 * Bảng `invoices` — Hóa đơn bán hàng và hóa đơn điều chỉnh giảm (trả hàng).
 * Kế toán giữ số gốc: CRM lập đề nghị khi đã giao, kế toán ghi số hóa đơn điện tử.
 */
@Entity('invoices')
@Index('ux_invoices_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_invoices_customer_due', ['customerId', 'status', 'dueDate'])
@Check(`"kind" IN ('invoice','credit_note')`)
@Check(`"adjustmentType" IS NULL OR "originalInvoiceId" IS NOT NULL`)
export class InvoiceEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty({ enum: ['invoice', 'credit_note'] })
  @Column({ type: 'varchar', length: 20, default: 'invoice' })
  kind: string;
  @ApiPropertyOptional({ description: 'Số hóa đơn điện tử do kế toán lập' })
  @Column({ type: 'varchar', length: 50, nullable: true })
  invoiceNo?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 20, nullable: true })
  invoiceSymbol?: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) salesOrderId?: string;
  @ApiPropertyOptional({ description: 'Hóa đơn bị điều chỉnh (với hóa đơn trả hàng)' })
  @Column({ type: 'uuid', nullable: true })
  originalInvoiceId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) salesReturnId?: string;
  @ApiPropertyOptional({
    enum: ['increase', 'decrease', 'info', 'replace'],
    description: 'Kế toán lập để xử lý sai sót; trống là hóa đơn thường hoặc trả hàng',
  })
  @Column({ type: 'varchar', length: 20, nullable: true })
  adjustmentType?: string | null;
  @ApiPropertyOptional({ description: 'Nội dung điều chỉnh, thay thế ghi trên hóa đơn' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  adjustmentReason?: string | null;
  @ApiPropertyOptional({ description: 'Hóa đơn thay thế cho hóa đơn này' })
  @Column({ type: 'uuid', nullable: true })
  replacedById?: string | null;
  @ApiProperty({ description: 'Ngày giao làm căn cứ lập hóa đơn (Điều 9 NĐ 254/2026)' })
  @Column({ type: 'date' })
  deliveryDate: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) invoiceDate?: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) dueDate?: string;
  @ApiProperty() @Column(money) subtotal: number;
  @ApiProperty() @Column(money) taxAmount: number;
  @ApiProperty() @Column(money) total: number;
  @ApiProperty({ description: 'Đã thu (gắn phiếu thu)' }) @Column(money) paidAmount: number;
  @ApiProperty({ description: 'Đã giảm do hóa đơn trả hàng' })
  @Column(money)
  creditedAmount: number;
  @ApiProperty({ enum: ['requested', 'issued', 'partially_paid', 'paid', 'cancelled'] })
  @Column({ type: 'varchar', length: 20, default: 'requested' })
  status: string;
  @ApiPropertyOptional({
    enum: ['sending', 'unknown', 'failed', 'issued'],
    description:
      'Phát hành qua nhà cung cấp; unknown = chưa rõ kết quả, phải tra lại trước khi gửi',
  })
  @Column({ type: 'varchar', length: 20, nullable: true })
  einvoiceStatus?: string | null;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) einvoiceSentAt?: Date;
  @ApiPropertyOptional({ description: 'Số, ký hiệu, ngày, mã cơ quan thuế do nhà cung cấp trả' })
  @Column({ type: 'jsonb', nullable: true })
  einvoiceResult?: EInvoiceResult | null;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  einvoiceError?: string | null;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) lastReminderDate?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 20, nullable: true })
  lastReminderStage?: string;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @ManyToOne(() => SalesOrderEntity)
  @JoinColumn({ name: 'salesOrderId' })
  salesOrder?: SalesOrderEntity;
  @OneToMany(() => InvoiceLineEntity, l => l.invoice) lines?: InvoiceLineEntity[];
}

/** Bảng `invoice_lines`. Đơn giá là giá thực sau mọi chiết khấu của dòng đơn (QT-37). */
@Entity('invoice_lines')
export class InvoiceLineEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) invoiceId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) salesOrderLineId?: string;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) description: string;
  @ApiProperty() @Column(qty) qty: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 4 }) unitPrice: number;
  @ApiProperty() @Column(money) netAmount: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 }) taxRate: number;
  @ApiProperty() @Column(money) taxAmount: number;
  @ApiProperty() @Column(money) total: number;
  @ManyToOne(() => InvoiceEntity, i => i.lines)
  @JoinColumn({ name: 'invoiceId' })
  invoice?: InvoiceEntity;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}

/** Bảng `payments` — Phiếu thu (số dương) hoặc phiếu chi hoàn tiền cho khách (kind = refund). */
@Entity('payments')
@Index('ux_payments_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ix_payments_customer', ['customerId', 'receivedDate'])
export class PaymentEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty({ enum: ['receipt', 'refund'] })
  @Column({ type: 'varchar', length: 20, default: 'receipt' })
  kind: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional({ description: 'Tiền cọc của đơn; tự gắn vào hóa đơn của đơn khi có' })
  @Column({ type: 'uuid', nullable: true })
  salesOrderId?: string;
  @ApiProperty() @Column({ type: 'date' }) receivedDate: string;
  @ApiProperty() @Column(money) amount: number;
  @ApiProperty({ description: 'Phần chưa gắn hóa đơn = trả trước của khách (QT-39)' })
  @Column(money)
  unallocatedAmount: number;
  @ApiProperty({ enum: ['cash', 'transfer', 'card', 'offset'] })
  @Column({ type: 'varchar', length: 20 })
  method: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 100, nullable: true })
  reference?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) note?: string;
  @ApiProperty({ enum: ['posted', 'cancelled'] })
  @Column({ type: 'varchar', length: 20, default: 'posted' })
  status: string;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @OneToMany(() => PaymentAllocationEntity, a => a.payment) allocations?: PaymentAllocationEntity[];
}

/** Bảng `payment_allocations` — Gắn tiền vào từng hóa đơn. Hoàn tiền là dòng âm. */
@Entity('payment_allocations')
@Index('ix_payment_allocations_invoice', ['invoiceId'])
export class PaymentAllocationEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) paymentId: string;
  @ApiProperty() @Column({ type: 'uuid' }) invoiceId: string;
  @ApiProperty() @Column(money) amount: number;
  @ApiProperty({ description: 'Ngày ghi nhận dùng cho hoa hồng' })
  @Column({ type: 'date' })
  allocatedDate: string;
  @ManyToOne(() => PaymentEntity, p => p.allocations)
  @JoinColumn({ name: 'paymentId' })
  payment?: PaymentEntity;
  @ManyToOne(() => InvoiceEntity) @JoinColumn({ name: 'invoiceId' }) invoice?: InvoiceEntity;
}

/** Bảng `sales_returns` — Trả hàng: duyệt → kho nhận → hoàn tất (giảm công nợ hoặc hoàn tiền). */
@Entity('sales_returns')
@Index('ux_sales_returns_code', ['code'], { unique: true, where: '"isDeleted" = false' })
export class SalesReturnEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'uuid' }) salesOrderId: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiProperty() @Column({ type: 'date' }) requestDate: string;
  @ApiProperty() @Column({ type: 'varchar', length: 500 }) reason: string;
  @ApiProperty({ enum: ['exchange', 'offset_debt', 'refund'] })
  @Column({ type: 'varchar', length: 20 })
  resolution: string;
  @ApiProperty({ enum: ['draft', 'approved', 'received', 'completed', 'rejected'] })
  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;
  @ApiProperty() @Column(money) subtotal: number;
  @ApiProperty() @Column(money) taxAmount: number;
  @ApiProperty() @Column(money) total: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  approvedByName?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) approvedAt?: Date;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  qualityNote?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) creditNoteId?: string;
  @ManyToOne(() => SalesOrderEntity)
  @JoinColumn({ name: 'salesOrderId' })
  salesOrder?: SalesOrderEntity;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @OneToMany(() => SalesReturnLineEntity, l => l.salesReturn) lines?: SalesReturnLineEntity[];
}

/** Bảng `sales_return_lines`. */
@Entity('sales_return_lines')
export class SalesReturnLineEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) salesReturnId: string;
  @ApiProperty() @Column({ type: 'uuid' }) salesOrderLineId: string;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty() @Column(qty) qty: number;
  @ApiProperty({ description: 'Giá thực của dòng gốc (QT-37)' })
  @Column({ type: 'numeric', precision: 18, scale: 4 })
  unitPrice: number;
  @ApiProperty() @Column(money) netAmount: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 }) taxRate: number;
  @ApiProperty() @Column(money) taxAmount: number;
  @ApiProperty() @Column(money) total: number;
  @ManyToOne(() => SalesReturnEntity, r => r.lines)
  @JoinColumn({ name: 'salesReturnId' })
  salesReturn?: SalesReturnEntity;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}

/** Bảng `collection_notes` — Ghi chú nhắc nợ, ngày hẹn trả. */
@Entity('collection_notes')
@Index('ix_collection_notes_customer', ['customerId', 'createdDate'])
export class CollectionNoteEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) invoiceId?: string;
  @ApiProperty({ enum: ['reminder', 'call', 'meeting', 'escalate', 'auto'] })
  @Column({ type: 'varchar', length: 20 })
  noteType: string;
  @ApiProperty() @Column({ type: 'varchar', length: 1000 }) note: string;
  @ApiPropertyOptional() @Column({ type: 'date', nullable: true }) promiseDate?: string;
  @ApiPropertyOptional()
  @Column({ ...money, nullable: true, default: null })
  promiseAmount?: number;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  authorName?: string;
}

/** Bảng `bank_transactions` — Giao dịch ngân hàng (từ SePay hoặc sao kê) chờ kế toán xác nhận thành phiếu thu. */
@Entity('bank_transactions')
@Index('ux_bank_transactions_external', ['source', 'accountNumber', 'externalId'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Index('ix_bank_transactions_status', ['status', 'transactedAt'])
@Check(`"amount" > 0`)
export class BankTransactionEntity extends PrimaryBaseEntity {
  @ApiProperty({ enum: ['sepay', 'statement'] })
  @Column({ type: 'varchar', length: 20 })
  source: string;
  @ApiProperty({ description: 'Mã giao dịch ở nguồn, khóa chống trùng' })
  @Column({ type: 'varchar', length: 100 })
  externalId: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 100, nullable: true })
  bankName?: string;
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) accountNumber: string;
  @ApiProperty() @Column({ type: 'timestamptz' }) transactedAt: Date;
  @ApiProperty({ enum: ['in', 'out'] })
  @Column({ type: 'varchar', length: 5 })
  direction: string;
  @ApiProperty() @Column(money) amount: number;
  @ApiProperty() @Column({ type: 'varchar', length: 1000, default: '' }) content: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 100, nullable: true })
  referenceCode?: string;
  @ApiProperty({ enum: ['new', 'matched', 'ignored'] })
  @Column({ type: 'varchar', length: 20, default: 'new' })
  status: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) paymentId?: string | null;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 500, nullable: true })
  note?: string | null;
  @ManyToOne(() => PaymentEntity) @JoinColumn({ name: 'paymentId' }) payment?: PaymentEntity;
}
