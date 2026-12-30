import { Body, Param, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  DefController,
  DefDelete,
  DefGet,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import { RecurringFilterDto, RecurringOrderService, SaveRecurringDto } from './recurring.service';
import { ForecastFilterDto, ReorderConfigDto, ReorderService } from './reorder.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('recurring-orders')
export class AdminRecurringOrderController {
  constructor(private readonly service: RecurringOrderService) {}
  @DefPost('pagination') list(
    @Body() body: PaginationDto<RecurringFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(user, body);
  }
  @DefPost('') create(@Body() dto: SaveRecurringDto, @CurrentUser() user: UserDto) {
    return this.service.create(user, dto);
  }
  @DefGet(':id') detail(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.detail(user, id);
  }
  @DefPut(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveRecurringDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.remove(user, id);
  }
  @DefPut(':id/pause') pause(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setStatus(user, id, false);
  }
  @DefPut(':id/resume') resume(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setStatus(user, id, true);
  }
  @DefPut(':id/skip-next') skip(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.skipNext(user, id);
  }
  @DefPost(':id/run-now') run(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.runNow(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('purchase-forecasts')
export class AdminForecastController {
  constructor(private readonly service: ReorderService) {}
  @DefPost('pagination') list(
    @Body() body: PaginationDto<ForecastFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(user, body);
  }
}

/** Cài đặt và chạy lại, tách riêng để chỉ quản lý được dùng. */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('purchase-forecast-settings')
export class AdminForecastSettingController {
  constructor(private readonly service: ReorderService) {}
  @DefGet('') async get() {
    return { data: await this.service.config() };
  }
  @DefPut('') save(@Body() dto: ReorderConfigDto, @CurrentUser() user: UserDto) {
    return this.service.saveConfig(user, dto);
  }
  @DefPost('run') run() {
    return this.service.runNow();
  }
}
