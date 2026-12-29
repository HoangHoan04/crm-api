import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Allow,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class WmsEventDto {
  @ApiProperty() @IsUUID() id: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(50) type: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) key: string;
  @ApiProperty() @IsInt() @Min(0) sequence: number;
  @ApiProperty() @IsDateString() occurredAt: string;
  @ApiPropertyOptional() @IsOptional() @Allow() data?: any;
}

export class WmsEventFilterDto {
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() type?: string;
  @ApiPropertyOptional() keyword?: string;
}

export class WmsEventIdsDto {
  @ApiPropertyOptional({ description: 'Trống là thử lại mọi sự kiện đang lỗi' })
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  ids?: string[];
}
