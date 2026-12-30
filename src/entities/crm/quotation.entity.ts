import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { EmployeeEntity } from '../auth/employee.entity';
import { PrimaryBaseEntity } from '../base.entity';
import { ContactEntity } from './contact.entity';
import { CustomerEntity } from './customer.entity';
import { OpportunityEntity } from './opportunity.entity';
import { PriceListEntity } from './price-list.entity';
import { ProductEntity } from './product.entity';

export const QUOTATION_STATUSES = [
  'draft',
  'pending',
  'approved',
  'sent',
  'accepted',
  'rejected',
  'expired',
  'superseded',
];

/**
 * Bảng `quotations` — Báo giá; mỗi phiên bản là một dòng cùng mã, khác revision (QT-30).
 * QT-32: một cơ hội chỉ có một báo giá được chấp nhận (chỉ mục duy nhất một phần).
 */
@Entity('quotations')
@Index('ux_quotations_code_revision', ['code', 'revision'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Index('ux_quotations_accepted_per_opportunity', ['opportunityId'], {
  unique: true,
  where: `"isDeleted" = false AND "status" = 'accepted'`,
})
@Index('ix_quotations_customer', ['customerId'])
@Check(`"validUntil" >= "quoteDate"`)
@Check(`"orderDiscountPercent" BETWEEN 0 AND 100`)
@Check(
  `"status" IN ('draft','pending','approved','sent','accepted','rejected','expired','superseded')`,
)
@Check(`"revision" >= 1`)
export class QuotationEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'int', default: 1 }) revision: number;
  @ApiPropertyOptional({ description: 'Phiên bản trước mà bản này thay thế' })
  @Column({ type: 'uuid', nullable: true })
  supersedesId?: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) opportunityId?: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) contactId?: string;
  @ApiProperty() @Column({ type: 'uuid' }) ownerEmployeeId: string;
  @ApiProperty() @Column({ type: 'date' }) quoteDate: string;
  @ApiProperty() @Column({ type: 'date' }) validUntil: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) priceListId?: string;
  @ApiProperty() @Column({ type: 'varchar', length: 20, default: 'draft' }) status: string;

  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  grossAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  lineDiscountAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 7, scale: 4, default: 0 })
  orderDiscountPercent: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  orderDiscountAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  netAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  taxAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  grandTotal: number;
  @ApiProperty({ description: 'Số điểm khách đổi (QT-52)' })
  @Column({ type: 'int', default: 0 })
  redeemPoints: number;
  @ApiProperty({ description: 'Tiền giảm do đổi điểm, trước thuế' })
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  redeemAmount: number;
  @ApiProperty({ description: 'Tổng giảm so với giá gốc (%), dùng để duyệt (QT-29)' })
  @Column({ type: 'numeric', precision: 7, scale: 4, default: 0 })
  totalDiscountPercent: number;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true })
  unitCostTotal?: number;
  @ApiProperty({ description: 'Có dòng bán dưới giá sàn' })
  @Column({ type: 'boolean', default: false })
  belowFloor: boolean;
  @ApiProperty({ description: 'Mức duyệt cần có theo ma trận' })
  @Column({ type: 'int', default: 0 })
  requiredApprovalLevel: number;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) approvedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) approvedBy?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) sentAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) acceptedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) rejectReasonId?: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) note?: string;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) terms?: string;

  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
  @ManyToOne(() => ContactEntity, { nullable: true })
  @JoinColumn({ name: 'contactId' })
  contact?: ContactEntity;
  @ManyToOne(() => OpportunityEntity, { nullable: true })
  @JoinColumn({ name: 'opportunityId' })
  opportunity?: OpportunityEntity;
  @ManyToOne(() => EmployeeEntity)
  @JoinColumn({ name: 'ownerEmployeeId' })
  ownerEmployee?: EmployeeEntity;
  @ManyToOne(() => PriceListEntity, { nullable: true })
  @JoinColumn({ name: 'priceListId' })
  priceList?: PriceListEntity;
  @OneToMany(() => QuotationLineEntity, l => l.quotation) lines?: QuotationLineEntity[];
}

/** Bảng `quotation_lines` — Dòng báo giá; chiết khấu đơn được phân bổ về từng dòng. */
@Entity('quotation_lines')
@Index('ux_quotation_lines_no', ['quotationId', 'lineNo'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Check(`"qty" > 0`)
@Check(`"lineDiscountPercent" BETWEEN 0 AND 100`)
@Check(`"listPrice" >= 0`)
export class QuotationLineEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) quotationId: string;
  @ApiProperty() @Column({ type: 'int' }) lineNo: number;
  @ApiProperty() @Column({ type: 'uuid' }) productId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) description: string;
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) uomCode: string;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 4 }) qty: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) listPrice: number;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true })
  floorPrice?: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 7, scale: 4, default: 0 })
  lineDiscountPercent: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) lineAmount: number;
  @ApiProperty()
  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  allocatedOrderDiscount: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) netAmount: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 7, scale: 4 }) taxRate: number;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) taxAmount: number;
  @ApiPropertyOptional()
  @Column({ type: 'numeric', precision: 18, scale: 2, nullable: true })
  unitCost?: number;

  @ManyToOne(() => QuotationEntity, q => q.lines)
  @JoinColumn({ name: 'quotationId' })
  quotation?: QuotationEntity;
  @ManyToOne(() => ProductEntity) @JoinColumn({ name: 'productId' }) product?: ProductEntity;
}

/** Bảng `quotation_links`: đường dẫn riêng để khách mở báo giá, hỏi lại và chấp nhận (K-06). */
@Entity('quotation_links')
@Index('ux_quotation_links_token', ['token'], { unique: true })
@Index('ux_quotation_links_quotation', ['quotationId'], {
  unique: true,
  where: '"isDeleted" = false',
})
export class QuotationLinkEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) quotationId: string;
  @Column({ type: 'varchar', length: 64 }) token: string;
  @ApiProperty() @Column({ type: 'int', default: 0 }) viewCount: number;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) firstViewedAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) lastViewedAt?: Date;
  @ApiPropertyOptional({ enum: ['accepted', 'rejected'] })
  @Column({ type: 'varchar', length: 10, nullable: true })
  decision?: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) decidedAt?: Date;
  @ApiPropertyOptional({ description: 'Tên người bấm chấp nhận hoặc từ chối' })
  @Column({ type: 'varchar', length: 255, nullable: true })
  decidedName?: string;
  @ApiPropertyOptional({ description: 'Địa chỉ mạng và trình duyệt lúc bấm, giữ làm bằng chứng' })
  @Column({ type: 'varchar', length: 500, nullable: true })
  decidedFrom?: string;
  @ManyToOne(() => QuotationEntity)
  @JoinColumn({ name: 'quotationId' })
  quotation?: QuotationEntity;
}

/** Bảng `quotation_comments`: trao đổi giữa khách và người bán ngay trên báo giá. */
@Entity('quotation_comments')
@Index('ix_quotation_comments_quotation', ['quotationId', 'createdDate'])
@Check(`"side" IN ('customer','staff')`)
export class QuotationCommentEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) quotationId: string;
  @ApiProperty() @Column({ type: 'varchar', length: 10 }) side: string;
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) authorName: string;
  @ApiProperty() @Column({ type: 'text' }) text: string;
}
