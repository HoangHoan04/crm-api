import { Body, Param, Query, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  DefController,
  DefDelete,
  DefGet,
  DefPatch,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import {
  AddCallItemsDto,
  AttachDto,
  CallFilterDto,
  CallItemFilterDto,
  DialDto,
  ListenDto,
  ManualInboundDto,
  OutcomeDto,
  PresenceDto,
  SaveAgentDto,
  SaveCallListDto,
  SaveCallSettingDto,
} from '../dto';
import { CallListService } from '../services/call-list.service';
import { CallService } from '../services/call.service';

/** Tổng đài (NV-15). */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('calls')
export class AdminCallController {
  constructor(private readonly service: CallService) {}
  @DefGet('me') me(@CurrentUser() user: UserDto) {
    return this.service.me(user);
  }
  @DefPut('presence') presence(@Body() dto: PresenceDto, @CurrentUser() user: UserDto) {
    return this.service.setPresence(user, dto);
  }
  @DefGet('live') live(@CurrentUser() user: UserDto) {
    return this.service.live(user);
  }
  @DefGet('lookup') async lookup(@Query('phone') phone: string) {
    return { data: await this.service.lookup(phone ?? '') };
  }
  @DefGet('report') report(
    @Query('from') from: string,
    @Query('to') to: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.report(user, from, to);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<CallFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(user, body);
  }
  @DefPost('dial') dial(@Body() dto: DialDto, @CurrentUser() user: UserDto) {
    return this.service.dial(user, dto);
  }
  @DefPost('inbound') inbound(@Body() dto: ManualInboundDto, @CurrentUser() user: UserDto) {
    return this.service.manualInbound(user, dto.phone);
  }
  @DefPut(':id/attach') attach(
    @Param('id') id: string,
    @Body() dto: AttachDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.attach(user, id, dto);
  }
  @DefPut(':id/outcome') outcome(
    @Param('id') id: string,
    @Body() dto: OutcomeDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.setOutcome(user, id, dto);
  }
  @DefPost(':id/recording', { summary: 'Nghe ghi âm; lưu người nghe và lý do (QT-87)' })
  listen(@Param('id') id: string, @Body() dto: ListenDto, @CurrentUser() user: UserDto) {
    return this.service.listen(user, id, dto.reason);
  }
  @DefGet(':id/recording-log') listenLog(@Param('id') id: string) {
    return this.service.listenLog(id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('call-settings')
export class AdminCallSettingController {
  constructor(private readonly service: CallService) {}
  @DefGet('') async get() {
    return { data: await this.service.setting() };
  }
  @DefPut('') save(@Body() dto: SaveCallSettingDto, @CurrentUser() user: UserDto) {
    return this.service.saveSetting(user, dto);
  }
  @DefGet('agents') agents() {
    return this.service.listAgents();
  }
  @DefPost('agents') createAgent(@Body() dto: SaveAgentDto, @CurrentUser() user: UserDto) {
    return this.service.saveAgent(user, dto);
  }
  @DefPatch('agents/:id') updateAgent(
    @Param('id') id: string,
    @Body() dto: SaveAgentDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.saveAgent(user, dto, id);
  }
  @DefDelete('agents/:id') removeAgent(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.removeAgent(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('call-lists')
export class AdminCallListController {
  constructor(private readonly service: CallListService) {}
  @DefGet('') list() {
    return this.service.list();
  }
  @DefPost('') create(@Body() dto: SaveCallListDto, @CurrentUser() user: UserDto) {
    return this.service.create(user, dto);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveCallListDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/close') close(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.close(user, id);
  }
  @DefPost(':id/items') addItems(
    @Param('id') id: string,
    @Body() dto: AddCallItemsDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.addItems(user, id, dto);
  }
  @DefPost(':id/items/pagination') items(
    @Param('id') id: string,
    @Body() body: PaginationDto<CallItemFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.itemPagination(user, id, body);
  }
}

export const CALL_CONTROLLERS = [
  AdminCallController,
  AdminCallSettingController,
  AdminCallListController,
];
