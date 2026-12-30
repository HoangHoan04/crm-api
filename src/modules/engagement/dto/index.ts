import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class SaveActivityDto {
  @ApiProperty({ enum: ['call', 'meeting', 'task', 'email', 'visit'] })
  @IsIn(['call', 'meeting', 'task', 'email', 'visit'])
  activityType: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) subject: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() leadId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() opportunityId?: string;
  @ApiPropertyOptional({ description: 'Bỏ trống = giao cho mình' })
  @IsOptional()
  @IsUUID()
  ownerEmployeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dueAt?: string;
  @ApiPropertyOptional({ enum: ['low', 'normal', 'high'] })
  @IsOptional()
  @IsIn(['low', 'normal', 'high'])
  priority?: string;
  @ApiPropertyOptional({ enum: ['inbound', 'outbound'] })
  @IsOptional()
  @IsIn(['inbound', 'outbound'])
  callDirection?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) durationMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) location?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) participants?: string;
  @ApiPropertyOptional({ description: 'Ghi luôn là đã làm' })
  @IsOptional()
  @IsBoolean()
  done?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() result?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) nextStep?: string;
}

export class NextActivityDto {
  @ApiProperty({ enum: ['call', 'meeting', 'task', 'email', 'visit'] })
  @IsIn(['call', 'meeting', 'task', 'email', 'visit'])
  activityType: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) subject: string;
  @ApiProperty() @IsDateString() dueAt: string;
}

export class CompleteActivityDto {
  @ApiProperty({ description: 'Kết quả (QT-43)' }) @IsString() @IsNotEmpty() result: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) durationMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) nextStep?: string;
  @ApiPropertyOptional({
    type: NextActivityDto,
    description: 'Bắt buộc nếu cơ hội còn mở mà chưa có việc kế tiếp (QT-43)',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => NextActivityDto)
  nextActivity?: NextActivityDto;
}

export class ActivityFilterDto {
  @ApiPropertyOptional() ownerEmployeeId?: string;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() leadId?: string;
  @ApiPropertyOptional() opportunityId?: string;
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() activityType?: string;
  @ApiPropertyOptional() source?: string;
  @ApiPropertyOptional({ enum: ['overdue', 'today', 'upcoming'] }) due?: string;
}

export class SaveRouteDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty() @IsUUID() employeeId: string;
  @ApiProperty({ type: [Number] })
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays: number[];
  @ApiPropertyOptional({ enum: ['weekly', 'biweekly'] })
  @IsOptional()
  @IsIn(['weekly', 'biweekly'])
  frequency?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() anchorDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(20) @Max(5000) radiusMeters?: number;
  @ApiProperty({ type: [String], description: 'Điểm bán theo thứ tự ghé' })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  customerIds: string[];
}

export class PlanRouteDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  customerIds: string[];
  @ApiPropertyOptional({ description: 'Giờ xuất phát' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-90) @Max(90) startLat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-180) @Max(180) startLng?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(5) @Max(100) speedKmh?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(240) stayMinutes?: number;
}

export class CheckInDto {
  @ApiProperty() @IsUUID() customerId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() routeId?: string;
  @ApiProperty({ description: 'Giờ trên máy (QT-42)' }) @IsDateString() deviceAt: string;
  @ApiPropertyOptional() @IsOptional() @IsLatitude() lat?: number;
  @ApiPropertyOptional() @IsOptional() @IsLongitude() lng?: number;
  @ApiPropertyOptional({ description: 'Mã máy sinh, gửi lại khi đồng bộ không tạo trùng' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  clientRef?: string;
  @ApiPropertyOptional({ description: 'Lưu vị trí này làm tọa độ điểm bán nếu chưa có' })
  @IsOptional()
  @IsBoolean()
  setCustomerLocation?: boolean;
}

export class PhotoDto {
  @ApiProperty({ description: 'shelf | display | competitor | receipt | other' })
  @IsString()
  @IsNotEmpty()
  category: string;
  @ApiProperty() @IsString() @IsNotEmpty() url: string;
}

export class CheckOutDto {
  @ApiProperty() @IsDateString() deviceAt: string;
  @ApiProperty() @IsString() @IsNotEmpty() note: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) stockNote?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) competitorNote?: string;
  @ApiPropertyOptional({ type: [PhotoDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PhotoDto)
  photos?: PhotoDto[];
}

export class VisitFilterDto {
  @ApiPropertyOptional() employeeId?: string;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional() from?: string;
  @ApiPropertyOptional() to?: string;
  @ApiPropertyOptional() abnormal?: boolean;
}

export class KpiQueryDto {
  @ApiProperty() @IsDateString() from: string;
  @ApiProperty() @IsDateString() to: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?: string;
}

export class RunRfmDto {
  @ApiPropertyOptional({ default: 12 })
  @IsOptional()
  @IsInt()
  @Min(3)
  @Max(36)
  lookbackMonths?: number;
  @ApiPropertyOptional({ default: true, description: 'Sinh việc chăm sóc cho người phụ trách' })
  @IsOptional()
  @IsBoolean()
  createTasks?: boolean;
}

export class RfmFilterDto {
  @ApiPropertyOptional() segment?: string;
  @ApiPropertyOptional() overdueRhythm?: boolean;
  @ApiPropertyOptional() ownerEmployeeId?: string;
}

export class SaveProgramDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(50) code: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty() @IsNumber() @Min(1) amountPerPoint: number;
  @ApiProperty() @IsNumber() @Min(1) pointValue: number;
  @ApiProperty() @IsInt() @Min(1) @Max(60) expiryMonths: number;
  @ApiProperty() @IsDateString() effectiveFrom: string;
}

export class AdjustPointsDto {
  @ApiProperty() @IsUUID() customerId: string;
  @ApiProperty() @IsInt() points: number;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) note: string;
}
