import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PrimaryBaseEntity } from '../base.entity';
import { CustomerEntity } from './customer.entity';

/** Bảng `contacts` — Người liên hệ của khách hàng. */
@Entity('contacts')
@Index('ix_contacts_phone_normalized', ['phoneNormalized'])
@Index('ix_contacts_email', ['email'])
export class ContactEntity extends PrimaryBaseEntity {
  @ApiPropertyOptional() @Column({ type: 'uuid', nullable: true }) customerId?: string;

  @ApiProperty() @Column({ type: 'varchar', length: 255 }) fullName: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 255, nullable: true })
  jobTitle?: string;

  @ApiPropertyOptional({ description: 'user | influencer | decision_maker | payer | other' })
  @Column({ type: 'varchar', length: 30, nullable: true })
  buyingRole?: string;

  @ApiPropertyOptional() @Column({ type: 'varchar', length: 20, nullable: true }) phone?: string;
  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 20, nullable: true })
  phoneNormalized?: string;
  @ApiPropertyOptional() @Column({ type: 'varchar', length: 255, nullable: true }) email?: string;

  @ApiProperty() @Column({ type: 'boolean', default: false }) isPrimary: boolean;

  @ManyToOne(() => CustomerEntity, { nullable: true })
  @JoinColumn({ name: 'customerId' })
  customer?: CustomerEntity;
}
