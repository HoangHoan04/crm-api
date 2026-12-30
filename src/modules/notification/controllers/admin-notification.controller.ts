import { Body, Param, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPost, DefPut } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import { NotificationFilterDto, RegisterDeviceDto, WebPushDto } from '../dto';
import { NotificationService } from '../services/notification.service';

/** Hộp thông báo của chính người đăng nhập; ai đăng nhập cũng dùng được. */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('notifications')
export class AdminNotificationController {
  constructor(private readonly service: NotificationService) {}
  @DefPost('devices', { summary: 'Đăng ký máy nhận thông báo đẩy' }) register(
    @Body() dto: RegisterDeviceDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.register(user, dto);
  }
  @DefPost('devices/remove') unregister(
    @Body() dto: RegisterDeviceDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.unregister(user, dto.pushToken);
  }
  @DefGet('web-push/key', { summary: 'Khóa công khai để trình duyệt đăng ký; null là chưa bật' })
  webPushKey() {
    return { data: this.service.webPushKey() };
  }
  @DefPost('web-push') webPush(@Body() dto: WebPushDto, @CurrentUser() user: UserDto) {
    return this.service.subscribeWeb(user, dto);
  }
  @DefPost('web-push/remove') webPushRemove(
    @Body('endpoint') endpoint: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.unsubscribeWeb(user, String(endpoint));
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<NotificationFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(user, body);
  }
  @DefGet('unread-count') unread(@CurrentUser() user: UserDto) {
    return this.service.unreadCount(user);
  }
  @DefPut('read-all') readAll(@CurrentUser() user: UserDto) {
    return this.service.markRead(user);
  }
  @DefPut(':id/read') read(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.markRead(user, id);
  }
}
