import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/** Loại yêu cầu khách tự gửi được; yêu cầu về dữ liệu cá nhân đi theo quy trình riêng. */
export const CUSTOMER_TICKET_TYPES = ['question', 'complaint', 'technical', 'warranty', 'return'];

export class PortalTicketDto {
  @ApiProperty({ enum: CUSTOMER_TICKET_TYPES })
  @IsIn(CUSTOMER_TICKET_TYPES)
  ticketType: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) subject: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(5000) description: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() salesOrderId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() warrantyId?: string;
}
export class PortalReplyDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(5000) body: string;
}
