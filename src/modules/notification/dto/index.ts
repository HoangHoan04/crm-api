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
export class NotificationFilterDto {
  @ApiPropertyOptional() unreadOnly?: boolean;
}
