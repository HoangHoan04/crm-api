import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class RegisterDeviceDto {
  @ApiProperty({ example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]' })
  @Matches(/^Expo(nent)?PushToken\[.+\]$/)
  @MaxLength(255)
  pushToken: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) platform?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) deviceName?: string;
}
/** Chỉ gửi tới máy chủ đẩy của các trình duyệt, không để người dùng trỏ máy chủ gọi tới địa chỉ khác. */
export const PUSH_HOSTS =
  /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
export class WebPushDto {
  @ApiProperty() @Matches(PUSH_HOSTS) @MaxLength(1000) endpoint: string;
  @ApiProperty() @IsString() @Matches(/^[\w-]+=*$/) @MaxLength(200) p256dh: string;
  @ApiProperty() @IsString() @Matches(/^[\w-]+=*$/) @MaxLength(100) auth: string;
}
export class NotificationFilterDto {
  @ApiPropertyOptional() unreadOnly?: boolean;
}
