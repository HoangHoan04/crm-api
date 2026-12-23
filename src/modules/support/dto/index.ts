import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateCatalogDto, UpdateCatalogDto } from '../../catalog/dto';

export const PRIORITIES = ['urgent', 'high', 'normal', 'low'];
export const TYPES = ['question', 'complaint', 'technical', 'warranty', 'return', 'data_request'];
export const CHANNELS = ['phone', 'email', 'chat', 'portal', 'visit'];

export class SaveCalendarDto extends CreateCatalogDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) timezone?: string;
  @ApiProperty({
    example: {
      '1': [
        ['08:00', '12:00'],
        ['13:00', '17:00'],
      ],
    },
  })
  @IsObject()
  weeklyHours: Record<string, [string, string][]>;
}
export class UpdateCalendarDto extends UpdateCatalogDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) timezone?: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() weeklyHours?: Record<string, [string, string][]>;
}
export class HolidayDto {
  @ApiProperty() @IsDateString() holidayDate: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
}
export class SaveHolidaysDto {
  @ApiProperty({ type: [HolidayDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HolidayDto)
  holidays: HolidayDto[];
}

export class CreateSlaPolicyDto extends CreateCatalogDto {
  @ApiProperty({ enum: PRIORITIES }) @IsIn(PRIORITIES) priority: string;
  @ApiProperty() @IsInt() @Min(1) firstResponseMinutes: number;
  @ApiProperty() @IsInt() @Min(1) resolutionMinutes: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) @Max(99) warnAtPercent?: number;
  @ApiProperty() @IsUUID() businessCalendarId: string;
}
export class UpdateSlaPolicyDto extends UpdateCatalogDto {
  @ApiPropertyOptional({ enum: PRIORITIES }) @IsOptional() @IsIn(PRIORITIES) priority?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) firstResponseMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) resolutionMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) @Max(99) warnAtPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() businessCalendarId?: string;
}

export class CreateTicketDto {
  @ApiProperty() @IsUUID() customerId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() contactId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() salesOrderId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() productId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) serialNo?: string;
  @ApiPropertyOptional({ description: 'Phiếu cũ (QT-48)' })
  @IsOptional()
  @IsUUID()
  parentTicketId?: string;
  @ApiProperty({ enum: TYPES }) @IsIn(TYPES) ticketType: string;
  @ApiProperty({ enum: CHANNELS }) @IsIn(CHANNELS) channel: string;
  @ApiProperty({ enum: PRIORITIES }) @IsIn(PRIORITIES) priority: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) subject: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() assigneeEmployeeId?: string;
  @ApiPropertyOptional({ description: 'Thời điểm nhận yêu cầu, mặc định bây giờ' })
  @IsOptional()
  @IsDateString()
  receivedAt?: string;
}
export class UpdateTicketDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() contactId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() salesOrderId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() productId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) serialNo?: string;
  @ApiPropertyOptional({ enum: TYPES }) @IsOptional() @IsIn(TYPES) ticketType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) subject?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
}
export class AssignTicketDto {
  @ApiProperty() @IsUUID() assigneeEmployeeId: string;
}
export class PriorityDto {
  @ApiProperty({ enum: PRIORITIES }) @IsIn(PRIORITIES) priority: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}
export class CommentDto {
  @ApiProperty({ enum: ['reply', 'internal', 'auto', 'customer'] })
  @IsIn(['reply', 'internal', 'auto', 'customer'])
  kind: string;
  @ApiProperty() @IsString() @IsNotEmpty() body: string;
}
export class WaitDto {
  @ApiProperty({ description: 'Đang chờ khách việc gì (QT-45)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  waitingFor: string;
}
export class ResolveDto {
  @ApiProperty() @IsString() @IsNotEmpty() resolution: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) rootCause?: string;
}
export class CsatDto {
  @ApiProperty() @IsInt() @Min(1) @Max(5) score: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) comment?: string;
}
export class ReopenDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}
export class TicketFilterDto {
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional({ description: 'open = chưa giải quyết' }) openOnly?: boolean;
  @ApiPropertyOptional() priority?: string;
  @ApiPropertyOptional() ticketType?: string;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() assigneeEmployeeId?: string;
  @ApiPropertyOptional() unassigned?: boolean;
  @ApiPropertyOptional({ description: 'warning | breached' }) slaState?: string;
}
