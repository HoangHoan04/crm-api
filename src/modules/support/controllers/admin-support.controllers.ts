import { Body, Param, UseGuards } from '@nestjs/common';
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
import { CatalogFilterDto } from '../../catalog/dto';
import {
  AssignTicketDto,
  CommentDto,
  CreateSlaPolicyDto,
  CreateTicketDto,
  CsatDto,
  PriorityDto,
  ReopenDto,
  ResolveDto,
  SaveCalendarDto,
  SaveHolidaysDto,
  TicketFilterDto,
  UpdateCalendarDto,
  UpdateSlaPolicyDto,
  UpdateTicketDto,
  WaitDto,
} from '../dto';
import { CalendarService } from '../services/calendar.service';
import { SlaPolicyService } from '../services/sla-policy.service';
import { TicketService } from '../services/ticket.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('business-calendars')
export class AdminCalendarController {
  constructor(private readonly service: CalendarService) {}
  @DefPost('') create(@Body() dto: SaveCalendarDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto as any, user);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<CatalogFilterDto>) {
    return this.service.pagination(body);
  }
  @DefGet('select-box') selectBox() {
    return this.service.selectBox();
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: UpdateCalendarDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto as any);
  }
  @DefPut(':id/holidays', { summary: 'Ghi đè ngày nghỉ' }) holidays(
    @Param('id') id: string,
    @Body() dto: SaveHolidaysDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.saveHolidays(user, id, dto);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('sla-policies')
export class AdminSlaPolicyController {
  constructor(private readonly service: SlaPolicyService) {}
  @DefGet('', { summary: 'Tất cả cam kết SLA' }) list() {
    return this.service.listAll();
  }
  @DefPost('') create(@Body() dto: CreateSlaPolicyDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto as any, user);
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: UpdateSlaPolicyDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto as any);
  }
  @DefPut('activate/:id') activate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setActive(user, id, true);
  }
  @DefPut('deactivate/:id') deactivate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setActive(user, id, false);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('tickets')
export class AdminTicketController {
  constructor(private readonly service: TicketService) {}
  @DefPost('', { summary: 'Tạo phiếu yêu cầu' }) create(
    @Body() dto: CreateTicketDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.create(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<TicketFilterDto>) {
    return this.service.pagination(body);
  }
  @DefGet('summary', { summary: 'Số liệu chăm sóc (toàn bộ)' }) summary() {
    return this.service.summary();
  }
  @DefGet('summary/mine', { summary: 'Số liệu chăm sóc của tôi' }) mySummary(
    @CurrentUser() user: UserDto,
  ) {
    return this.service.summary(user.employeeId);
  }
  @DefGet('open-complaint/:customerId', { summary: 'Khách còn khiếu nại chưa xong (QT-49)' })
  openComplaint(@Param('customerId') customerId: string) {
    return this.service.hasOpenComplaint(customerId);
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: UpdateTicketDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/assign') assign(
    @Param('id') id: string,
    @Body() dto: AssignTicketDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.assign(user, id, dto);
  }
  @DefPut(':id/priority') priority(
    @Param('id') id: string,
    @Body() dto: PriorityDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.changePriority(user, id, dto);
  }
  @DefPost(':id/comments', { summary: 'Trả lời khách / ghi chú nội bộ' }) comment(
    @Param('id') id: string,
    @Body() dto: CommentDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.comment(user, id, dto.kind, dto.body);
  }
  @DefPut(':id/wait') wait(
    @Param('id') id: string,
    @Body() dto: WaitDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.waitCustomer(user, id, dto.waitingFor);
  }
  @DefPut(':id/resume') resume(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.resume(user, id);
  }
  @DefPut(':id/resolve') resolve(
    @Param('id') id: string,
    @Body() dto: ResolveDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.resolve(user, id, dto);
  }
  @DefPut(':id/close') close(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.close(user, id);
  }
  @DefPut(':id/reopen') reopen(
    @Param('id') id: string,
    @Body() dto: ReopenDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.reopen(user, id, dto.reason);
  }
  @DefPut(':id/csat') csat(
    @Param('id') id: string,
    @Body() dto: CsatDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.csat(user, id, dto);
  }
}

export const SUPPORT_CONTROLLERS = [
  AdminCalendarController,
  AdminSlaPolicyController,
  AdminTicketController,
];
