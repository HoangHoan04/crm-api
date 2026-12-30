import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsHexColor,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class LeadFormDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(50) formId: string;
  @ApiProperty() @IsUUID() campaignId: string;
}
export class InboxConfigDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() leadSourceId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() campaignId?: string | null;
  @ApiPropertyOptional({ type: [LeadFormDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LeadFormDto)
  leadForms?: LeadFormDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) greeting?: string;
  @ApiPropertyOptional() @IsOptional() @IsHexColor() color?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() askPhone?: boolean;
}
class ChannelBaseDto {
  @ApiPropertyOptional({ type: InboxConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => InboxConfigDto)
  config?: InboxConfigDto;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  employeeIds?: string[];
}
export class ConnectFacebookDto extends ChannelBaseDto {
  @ApiProperty({ description: 'Mã truy cập trang dài hạn, lấy ở Meta Business' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  pageAccessToken: string;
}
export class CreateWebChatDto extends ChannelBaseDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
}
export class UpdateChannelDto extends ChannelBaseDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class ConversationFilterDto {
  @ApiPropertyOptional() channelId?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional({ enum: ['mine', 'none'] }) assigned?: string;
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() unread?: boolean;
}
export class SendTextDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(2000) text: string;
}
export class AssignDto {
  @ApiPropertyOptional({ description: 'Bỏ trống để trả về chưa ai nhận' })
  @IsOptional()
  @IsUUID()
  employeeId?: string | null;
}
export class LinkDto {
  @ApiProperty({ enum: ['customer', 'lead'] }) @IsIn(['customer', 'lead']) type: string;
  @ApiPropertyOptional({ description: 'Bỏ trống để gỡ' }) @IsOptional() @IsUUID() id?:
    string | null;
}
export class LeadFromChatDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) fullName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) need?: string;
  @ApiProperty() @IsUUID() leadSourceId: string;
}

// ---------- Ô chat website ----------
export class ChatStartDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(2000) text: string;
}
