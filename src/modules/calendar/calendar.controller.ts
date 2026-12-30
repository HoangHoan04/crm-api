import { Body, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  DefController,
  DefDelete,
  DefGet,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { CalendarOptionsDto, CalendarService, ExchangeDto, ProviderDto } from './calendar.service';

/** Mỗi người chỉ thao tác trên lịch của chính mình. */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('my-calendar')
export class AdminCalendarController {
  constructor(private readonly service: CalendarService) {}
  @DefGet('') status(@CurrentUser() user: UserDto) {
    return this.service.status(user);
  }
  @DefPost('connect') connect(@Body() dto: ProviderDto, @CurrentUser() user: UserDto) {
    return this.service.connect(user, dto.provider);
  }
  @DefPost('exchange') exchange(@Body() dto: ExchangeDto, @CurrentUser() user: UserDto) {
    return this.service.exchange(user, dto);
  }
  @DefPut('') options(@Body() dto: CalendarOptionsDto, @CurrentUser() user: UserDto) {
    return this.service.options(user, dto);
  }
  @DefDelete('') disconnect(@CurrentUser() user: UserDto) {
    return this.service.disconnect(user);
  }
}
