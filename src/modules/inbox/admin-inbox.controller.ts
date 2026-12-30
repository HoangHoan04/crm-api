import { Body, Param, Query, UseGuards } from '@nestjs/common';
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
import { InboxChannelService } from './channel.service';
import {
  AssignDto,
  ConnectFacebookDto,
  ConversationFilterDto,
  CreateWebChatDto,
  LeadFromChatDto,
  LinkDto,
  SendTextDto,
  UpdateChannelDto,
} from './dto';
import { InboxService } from './inbox.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('inbox')
export class AdminInboxController {
  constructor(
    private readonly service: InboxService,
    private readonly channels: InboxChannelService,
  ) {}
  @DefPost('pagination', { summary: 'Danh sách hội thoại' }) list(
    @Body() body: PaginationDto<ConversationFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.list(user, body);
  }
  @DefGet('counts') counts(@CurrentUser() user: UserDto) {
    return this.service.counts(user);
  }
  @DefGet('channels') async options() {
    return { data: await this.channels.options() };
  }
  @DefGet(':id') detail(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.detail(user, id);
  }
  @DefGet(':id/messages') messages(
    @Param('id') id: string,
    @Query('before') before: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.messages(user, id, before);
  }
  @DefPost(':id/send') send(
    @Param('id') id: string,
    @Body() dto: SendTextDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.send(user, id, dto);
  }
  @DefPost(':id/note', { summary: 'Ghi chú nội bộ' }) note(
    @Param('id') id: string,
    @Body() dto: SendTextDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.note(user, id, dto);
  }
  @DefPut(':id/read') read(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.read(user, id);
  }
  @DefPut(':id/assign') assign(
    @Param('id') id: string,
    @Body() dto: AssignDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.assign(user, id, dto);
  }
  @DefPut(':id/link', { summary: 'Gắn vào khách hàng hoặc tiềm năng' }) link(
    @Param('id') id: string,
    @Body() dto: LinkDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.link(user, id, dto);
  }
  @DefPost(':id/lead', { summary: 'Tạo tiềm năng từ hội thoại' }) lead(
    @Param('id') id: string,
    @Body() dto: LeadFromChatDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.createLead(user, id, dto);
  }
  @DefPut(':id/close') close(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setStatus(user, id, 'closed');
  }
  @DefPut(':id/reopen') reopen(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setStatus(user, id, 'open');
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('chat-channels')
export class AdminChatChannelController {
  constructor(private readonly service: InboxChannelService) {}
  @DefGet('') list() {
    return this.service.list();
  }
  @DefPost('facebook', { summary: 'Nối trang Facebook bằng mã truy cập trang' }) facebook(
    @Body() dto: ConnectFacebookDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.connectFacebook(user, dto);
  }
  @DefPost('zalo/connect', { summary: 'Địa chỉ để quản trị viên Zalo OA cấp quyền' }) zalo(
    @CurrentUser() user: UserDto,
  ) {
    return this.service.zaloConnectUrl(user);
  }
  @DefPost('web', { summary: 'Tạo ô chat website' }) web(
    @Body() dto: CreateWebChatDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.createWeb(user, dto);
  }
  @DefPut(':id') update(
    @Param('id') id: string,
    @Body() dto: UpdateChannelDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.remove(user, id);
  }
}
