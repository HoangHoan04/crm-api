import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class CoreTicketDto {
  @IsString() @Length(20, 100) ticket: string;
  @IsString() @Length(20, 200) verifier: string;
}

export class CoreUserDto {
  @IsString() @IsNotEmpty() @MaxLength(100) coreUserId: string;
  @IsString() @IsNotEmpty() @MaxLength(100) username: string;
  @IsOptional() @IsString() @MaxLength(255) email?: string | null;
  @IsOptional() @IsString() @MaxLength(20) phone?: string | null;
  @IsOptional() @IsString() @MaxLength(255) fullName?: string | null;
  @IsOptional() @IsString() @MaxLength(50) employeeCode?: string | null;
  @IsOptional() @IsString() jobTitle?: string | null;
  @IsIn(['ACTIVE', 'LOCKED', 'DISABLED']) status: string;
  @IsOptional() @IsArray() @IsString({ each: true }) roles?: string[] | null;
}
export class CoreUsersSyncDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => CoreUserDto)
  users: CoreUserDto[];
}
export class CoreLogoutDto {
  @IsString() @IsNotEmpty() coreUserId: string;
  @IsOptional() @IsString() sid?: string | null;
}

export class PrivacyFindDto {
  @IsOptional() @IsString() email?: string | null;
  @IsOptional() @IsString() phone?: string | null;
  @IsOptional() @IsString() idNumber?: string | null;
  @IsOptional() @IsString() fullName?: string | null;
}
export class PrivacyRecordDto {
  @IsString() category: string;
  @IsString() recordId: string;
}
export class PrivacyExecuteDto {
  @IsString() @MaxLength(100) requestId: string;
  @IsIn(['ERASE', 'RESTRICT']) action: 'ERASE' | 'RESTRICT';
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PrivacyRecordDto)
  records: PrivacyRecordDto[];
}
export class DecideDto {
  @IsIn(['APPROVE', 'REJECT']) action: 'APPROVE' | 'REJECT';
  @IsOptional() @IsString() @MaxLength(500) comment?: string | null;
  @IsOptional() @IsString() @MaxLength(200) idempotencyKey?: string | null;
}
