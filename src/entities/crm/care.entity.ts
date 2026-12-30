import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { CustomerEntity } from './customer.entity';

/** Bảng `kb_articles`: kho kiến thức, câu trả lời mẫu (K-07). */
@Entity('kb_articles')
@Index('ux_kb_articles_slug', ['slug'], { unique: true, where: '"isDeleted" = false' })
@Check(`"visibility" IN ('internal','public')`)
export class KbArticleEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) title: string;
  @ApiProperty({ description: 'Phần cuối địa chỉ trang tự tra cứu' })
  @Column({ type: 'varchar', length: 150 })
  slug: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100, default: '' }) category: string;
  @ApiProperty({ description: 'Đánh dấu nhẹ: ## tiêu đề, - gạch đầu dòng, **đậm**, đường dẫn' })
  @Column({ type: 'text' })
  content: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) keywords?:
    string | null;
  @ApiProperty({ enum: ['internal', 'public'] })
  @Column({ type: 'varchar', length: 10, default: 'internal' })
  visibility: string;
  @ApiProperty() @Column({ type: 'int', default: 0 }) viewCount: number;
  @ApiProperty({ description: 'Số lần nhân viên chèn vào câu trả lời' })
  @Column({ type: 'int', default: 0 })
  useCount: number;
  @ApiProperty() @Column({ type: 'int', default: 0 }) helpfulYes: number;
  @ApiProperty() @Column({ type: 'int', default: 0 }) helpfulNo: number;
}

/** Bảng `nps_surveys`: đợt khảo sát mức độ sẵn lòng giới thiệu (K-11). */
@Entity('nps_surveys')
@Check(`"status" IN ('draft','sending','done')`)
@Check(`"channel" IN ('email','sms','zalo')`)
export class NpsSurveyEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 255 }) name: string;
  @ApiProperty() @Column({ type: 'varchar', length: 500 }) question: string;
  @ApiProperty() @Column({ type: 'varchar', length: 10 }) channel: string;
  @ApiProperty({ description: 'Nội dung tin, có {ten} và {duong_dan}' })
  @Column({ type: 'text' })
  message: string;
  @ApiPropertyOptional({ description: 'Trống là mọi nhóm khách' })
  @Column({ type: 'uuid', nullable: true })
  customerGroupId?: string | null;
  @ApiProperty({ description: 'Chỉ hỏi khách có mua trong số tháng này; 0 là không lọc' })
  @Column({ type: 'int', default: 12 })
  boughtWithinMonths: number;
  @ApiProperty({ description: 'Bỏ qua khách đã được hỏi trong số ngày này' })
  @Column({ type: 'int', default: 90 })
  cooldownDays: number;
  @ApiProperty({ description: 'Điểm từ mức này trở xuống thì tạo việc chăm sóc' })
  @Column({ type: 'int', default: 6 })
  lowScore: number;
  @ApiProperty() @Column({ type: 'varchar', length: 10, default: 'draft' }) status: string;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) startedAt?: Date;
}

/** Bảng `nps_invites`: một khách được hỏi trong một đợt, kèm câu trả lời. */
@Entity('nps_invites')
@Index('ux_nps_invites_token', ['token'], { unique: true })
@Index('ux_nps_invites_customer', ['surveyId', 'customerId'], {
  unique: true,
  where: '"isDeleted" = false',
})
@Index('ix_nps_invites_status', ['surveyId', 'status'])
@Index('ix_nps_invites_customer', ['customerId'])
@Check(`"score" IS NULL OR "score" BETWEEN 0 AND 10`)
export class NpsInviteEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) surveyId: string;
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @Column({ type: 'varchar', length: 64 }) token: string;
  @ApiProperty({ enum: ['pending', 'sent', 'blocked', 'answered'] })
  @Column({ type: 'varchar', length: 10, default: 'pending' })
  status: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 30, nullable: true })
  blockReason?: string | null;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) sentAt?: Date;
  @ApiPropertyOptional() @Column({ type: 'int', nullable: true }) score?: number;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) comment?: string | null;
  @ApiPropertyOptional() @Column({ type: 'timestamptz', nullable: true }) answeredAt?: Date;
  @ManyToOne(() => NpsSurveyEntity) @JoinColumn({ name: 'surveyId' }) survey?: NpsSurveyEntity;
  @ManyToOne(() => CustomerEntity) @JoinColumn({ name: 'customerId' }) customer?: CustomerEntity;
}

/** Bảng `membership_tiers`: hạng thành viên theo doanh số (K-09). */
@Entity('membership_tiers')
@Index('ux_membership_tiers_code', ['code'], { unique: true, where: '"isDeleted" = false' })
@Index('ux_membership_tiers_min', ['minRevenue'], { unique: true, where: '"isDeleted" = false' })
@Check(`"pointMultiplier" >= 1 AND "pointMultiplier" <= 10`)
export class MembershipTierEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'varchar', length: 50 }) code: string;
  @ApiProperty() @Column({ type: 'varchar', length: 100 }) name: string;
  @ApiProperty({ description: 'Doanh số trước thuế tối thiểu trong kỳ xét' })
  @Column({ type: 'numeric', precision: 18, scale: 2 })
  minRevenue: number;
  @ApiProperty({ description: 'Hệ số nhân điểm tích' })
  @Column({ type: 'numeric', precision: 4, scale: 2, default: 1 })
  pointMultiplier: number;
  @ApiPropertyOptional() @Column({ type: 'text', nullable: true }) benefits?: string | null;
  @ApiProperty() @Column({ type: 'varchar', length: 9, default: '#6b7280' }) color: string;
}

/** Bảng `customer_tier_logs`: lịch sử lên, xuống hạng. */
@Entity('customer_tier_logs')
@Index('ix_customer_tier_logs_customer', ['customerId', 'createdDate'])
export class CustomerTierLogEntity extends PrimaryBaseEntity {
  @ApiProperty() @Column({ type: 'uuid' }) customerId: string;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) fromTierId?: string | null;
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) toTierId?: string | null;
  @ApiProperty() @Column({ type: 'numeric', precision: 18, scale: 2 }) revenue: number;
  @ApiProperty({ description: 'auto: hệ thống xét; manual: người xếp tay' })
  @Column({ type: 'varchar', length: 10 })
  source: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 500, nullable: true }) note?:
    string | null;
}
