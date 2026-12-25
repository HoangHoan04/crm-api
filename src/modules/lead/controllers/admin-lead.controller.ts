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
  AssignLeadDto,
  ConvertLeadDto,
  CreateLeadDto,
  DisqualifyLeadDto,
  LeadFilterDto,
  NurtureLeadDto,
  SaveAssignmentRuleDto,
  SaveScoringDto,
  SaveWebFormDto,
  UpdateLeadDto,
} from '../dto';
import { LeadRulesService } from '../lead-rules.service';
import { LeadService } from '../lead.service';
import { WebFormService } from '../web-form.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('leads')
export class AdminLeadController {
  constructor(private readonly service: LeadService) {}

  @DefPost('', { summary: 'Tạo tiềm năng; trả kèm hồ sơ có thể trùng' })
  create(@Body() dto: CreateLeadDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto, user);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<LeadFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(body, user);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(id, user);
  }
  @DefPatch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateLeadDto, @CurrentUser() user: UserDto) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/assign')
  assign(@Param('id') id: string, @Body() dto: AssignLeadDto, @CurrentUser() user: UserDto) {
    return this.service.assign(user, id, dto);
  }
  @DefPut(':id/contacted') contacted(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.markContacted(user, id);
  }
  @DefPut(':id/qualify') qualify(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.qualify(user, id);
  }
  @DefPut(':id/nurture')
  nurture(@Param('id') id: string, @Body() dto: NurtureLeadDto, @CurrentUser() user: UserDto) {
    return this.service.nurture(user, id, dto);
  }
  @DefPut(':id/disqualify')
  disqualify(
    @Param('id') id: string,
    @Body() dto: DisqualifyLeadDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.disqualify(user, id, dto);
  }
  @DefPost(':id/convert', { summary: 'Chuyển đổi thành khách hàng, liên hệ, cơ hội' })
  convert(@Param('id') id: string, @Body() dto: ConvertLeadDto, @CurrentUser() user: UserDto) {
    return this.service.convert(user, id, dto);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
}

/** Quy tắc phân người và chấm điểm (NV-02). */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('lead-rules')
export class AdminLeadRuleController {
  constructor(private readonly service: LeadRulesService) {}
  @DefGet('scoring') scoring() {
    return this.service.listScoring();
  }
  @DefPut('scoring') saveScoring(@Body() dto: SaveScoringDto, @CurrentUser() user: UserDto) {
    return this.service.saveScoring(user, dto);
  }
  @DefGet('assignment') assignment() {
    return this.service.listAssignment();
  }
  @DefPost('assignment') create(@Body() dto: SaveAssignmentRuleDto, @CurrentUser() user: UserDto) {
    return this.service.saveAssignment(user, dto);
  }
  @DefPatch('assignment/:id') update(
    @Param('id') id: string,
    @Body() dto: SaveAssignmentRuleDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.saveAssignment(user, dto, id);
  }
  @DefDelete('assignment/:id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.removeAssignment(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('web-forms')
export class AdminWebFormController {
  constructor(private readonly service: WebFormService) {}
  @DefGet('') list() {
    return this.service.list();
  }
  @DefPost('') create(@Body() dto: SaveWebFormDto, @CurrentUser() user: UserDto) {
    return this.service.save(user, dto);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveWebFormDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.save(user, dto, id);
  }
}

export const LEAD_CONTROLLERS = [
  AdminLeadController,
  AdminLeadRuleController,
  AdminWebFormController,
];
