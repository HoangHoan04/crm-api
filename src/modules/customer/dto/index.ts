import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export const CUSTOMER_TYPES = ['company', 'individual'];
export const CHANNEL_ROLES = ['direct', 'distributor', 'outlet', 'marketplace_buyer'];
export const BUYING_ROLES = ['user', 'influencer', 'decision_maker', 'payer', 'other'];

/** Giờ phút, hoặc trống để xóa. */
const HM = /^(([01]\d|2[0-3]):[0-5]\d)?$/;

export class CreateCustomerDto {
  @ApiPropertyOptional({ description: 'Bỏ trống để hệ thống tự đánh số' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiProperty() @IsNotEmpty() @IsString() @MaxLength(255) name: string;
  @ApiProperty({ enum: CUSTOMER_TYPES }) @IsIn(CUSTOMER_TYPES) customerType: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) taxCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerGroupId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() territoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() leadSourceId?: string;

  @ApiPropertyOptional({ description: 'Bỏ trống thì lấy nhân viên đang đăng nhập' })
  @IsOptional()
  @IsUUID()
  ownerEmployeeId?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID() parentCustomerId?: string;
  @ApiPropertyOptional({ enum: CHANNEL_ROLES })
  @IsOptional()
  @IsIn(CHANNEL_ROLES)
  channelRole?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) rank?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) industry?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(HM) openFrom?: string | null;
  @ApiPropertyOptional() @IsOptional() @Matches(HM) openTo?: string | null;
}

export class UpdateCustomerDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) name?: string;
  @ApiPropertyOptional({ enum: CUSTOMER_TYPES })
  @IsOptional()
  @IsIn(CUSTOMER_TYPES)
  customerType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) taxCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerGroupId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() territoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() parentCustomerId?: string;
  @ApiPropertyOptional({ enum: CHANNEL_ROLES })
  @IsOptional()
  @IsIn(CHANNEL_ROLES)
  channelRole?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) rank?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) industry?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(HM) openFrom?: string | null;
  @ApiPropertyOptional() @IsOptional() @Matches(HM) openTo?: string | null;
}

export class ChangeOwnerDto {
  @ApiProperty() @IsUUID() ownerEmployeeId: string;
  @ApiPropertyOptional({ description: 'Chuyển luôn các cơ hội đang mở (mặc định có)' })
  @IsOptional()
  @IsBoolean()
  includeOpenOpportunities?: boolean;
}

export class CustomerFilterDto {
  @ApiPropertyOptional() code?: string;
  @ApiPropertyOptional() name?: string;
  @ApiPropertyOptional() taxCode?: string;
  @ApiPropertyOptional() phone?: string;
  @ApiPropertyOptional() customerType?: string;
  @ApiPropertyOptional() customerGroupId?: string;
  @ApiPropertyOptional() territoryId?: string;
  @ApiPropertyOptional() ownerEmployeeId?: string;
  @ApiPropertyOptional() channelRole?: string;
  @ApiPropertyOptional() isActive?: boolean;
}

export class DuplicateCheckDto {
  @ApiPropertyOptional() @IsOptional() @IsString() phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() taxCode?: string;
}

export class CreateContactDto {
  @ApiProperty() @IsNotEmpty() @IsString() @MaxLength(255) fullName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) jobTitle?: string;
  @ApiPropertyOptional({ enum: BUYING_ROLES })
  @IsOptional()
  @IsIn(BUYING_ROLES)
  buyingRole?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPrimary?: boolean;
}

export class UpdateContactDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) jobTitle?: string;
  @ApiPropertyOptional({ enum: BUYING_ROLES })
  @IsOptional()
  @IsIn(BUYING_ROLES)
  buyingRole?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPrimary?: boolean;
}

export class CreateMergeRequestDto {
  @ApiProperty({ description: 'Hồ sơ giữ lại' }) @IsUUID() targetCustomerId: string;
  @ApiProperty({ description: 'Hồ sơ bị gộp' }) @IsUUID() sourceCustomerId: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}
export class DecideMergeDto {
  @ApiProperty() @IsBoolean() approve: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class MergeFilterDto {
  @ApiPropertyOptional() status?: string;
}
