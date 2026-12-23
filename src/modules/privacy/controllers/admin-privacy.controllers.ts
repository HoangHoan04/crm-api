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
import {
  AddDncDto,
  AddMembersDto,
  CampaignCostDto,
  CampaignFilterDto,
  CheckSendDto,
  ConsentFilterDto,
  CreateDsrDto,
  DncFilterDto,
  DsrFilterDto,
  ExtendDsrDto,
  GrantConsentDto,
  ImportDncDto,
  MemberFilterDto,
  MessageFilterDto,
  NoteDto,
  RevokeConsentDto,
  SaveCampaignDto,
  SaveSendingRuleDto,
  SendMessageDto,
} from '../dto';
import { CampaignService } from '../services/campaign.service';
import { ConsentService } from '../services/consent.service';
import { DataRequestService } from '../services/data-request.service';
import { DncService } from '../services/dnc.service';
import { MessagingService } from '../services/messaging.service';
import { SendingRuleService } from '../services/sending-rule.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('consents')
export class AdminConsentController {
  constructor(private readonly service: ConsentService) {}
  @DefPost('grant', { summary: 'Ghi nhận đồng ý (QT-09)' }) grant(
    @Body() dto: GrantConsentDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.grant(user, dto);
  }
  @DefPost('revoke', { summary: 'Rút đồng ý (QT-10)' }) revoke(
    @Body() dto: RevokeConsentDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.revoke(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<ConsentFilterDto>) {
    return this.service.pagination(body);
  }
  @DefGet('summary') summary() {
    return this.service.summary();
  }
  @DefGet('subject/:type/:id') forSubject(@Param('type') type: string, @Param('id') id: string) {
    return this.service.forSubject(type, id);
  }
  @DefGet(':id/history') history(@Param('id') id: string) {
    return this.service.history(id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('do-not-contact')
export class AdminDncController {
  constructor(private readonly service: DncService) {}
  @DefPost('') add(@Body() dto: AddDncDto, @CurrentUser() user: UserDto) {
    return this.service.add(user, dto);
  }
  @DefPost('import') import(@Body() dto: ImportDncDto, @CurrentUser() user: UserDto) {
    return this.service.import(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<DncFilterDto>) {
    return this.service.pagination(body);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.remove(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('sending-rules')
export class AdminSendingRuleController {
  constructor(private readonly service: SendingRuleService) {}
  @DefGet('') list() {
    return this.service.list();
  }
  @DefPost('', { summary: 'Thêm giới hạn có ngày hiệu lực (QT-61)' }) save(
    @Body() dto: SaveSendingRuleDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.save(user, dto);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('messages')
export class AdminMessageController {
  constructor(private readonly service: MessagingService) {}
  @DefPost('check', { summary: 'Kiểm tra có được gửi không (QT-60)' }) check(
    @Body() dto: CheckSendDto,
  ) {
    return this.service.check(dto);
  }
  @DefPost('send') send(@Body() dto: SendMessageDto, @CurrentUser() user: UserDto) {
    return this.service.send(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<MessageFilterDto>) {
    return this.service.pagination(body);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('campaigns')
export class AdminCampaignController {
  constructor(private readonly service: CampaignService) {}
  @DefPost('') create(@Body() dto: SaveCampaignDto, @CurrentUser() user: UserDto) {
    return this.service.create(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<CampaignFilterDto>) {
    return this.service.pagination(body);
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveCampaignDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefPost(':id/members') addMembers(
    @Param('id') id: string,
    @Body() dto: AddMembersDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.addMembers(user, id, dto);
  }
  @DefPost(':id/members/pagination') members(
    @Param('id') id: string,
    @Body() body: PaginationDto<MemberFilterDto>,
  ) {
    return this.service.memberPagination(id, body);
  }
  @DefDelete(':id/members/:memberId') removeMember(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.removeMember(user, id, memberId);
  }
  @DefPut(':id/run', { summary: 'Gửi cho người còn chờ' }) run(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.run(user, id);
  }
  @DefPut(':id/approve', { summary: 'Duyệt ngân sách' }) approve(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.approve(user, id);
  }
  @DefPut(':id/cost', { summary: 'Ghi chi phí thực tế' }) cost(
    @Param('id') id: string,
    @Body() dto: CampaignCostDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.recordCost(user, id, dto.actualCost);
  }
  @DefPut(':id/complete') complete(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setStatus(user, id, 'completed');
  }
  @DefPut(':id/cancel') cancel(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setStatus(user, id, 'cancelled');
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('data-requests')
export class AdminDataRequestController {
  constructor(private readonly service: DataRequestService) {}
  @DefPost('') create(@Body() dto: CreateDsrDto, @CurrentUser() user: UserDto) {
    return this.service.create(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<DsrFilterDto>) {
    return this.service.pagination(body);
  }
  @DefGet('summary') summary() {
    return this.service.summary();
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
  @DefGet(':id/export', { summary: 'Bản sao dữ liệu của người yêu cầu' }) export(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.export(user, id);
  }
  @DefPut(':id/acknowledge') acknowledge(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.acknowledge(user, id, dto);
  }
  @DefPut(':id/extend') extend(
    @Param('id') id: string,
    @Body() dto: ExtendDsrDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.extend(user, id, dto);
  }
  @DefPut(':id/complete') complete(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.complete(user, id, dto);
  }
  @DefPut(':id/reject') reject(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.reject(user, id, dto);
  }
}

export const PRIVACY_CONTROLLERS = [
  AdminConsentController,
  AdminDncController,
  AdminSendingRuleController,
  AdminMessageController,
  AdminCampaignController,
  AdminDataRequestController,
];
