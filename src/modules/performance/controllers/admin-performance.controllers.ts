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
import { UserDto } from '~/dto';
import {
  DisputeDto,
  PeriodDto,
  ProgressQueryDto,
  SavePolicyDto,
  SaveSplitsDto,
  SaveTargetsDto,
  SaveTeamDto,
} from '../dto';
import { CommissionService } from '../services/commission.service';
import { TargetService } from '../services/target.service';
import { TeamService } from '../services/team.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('sales-teams')
export class AdminTeamController {
  constructor(private readonly service: TeamService) {}
  @DefGet('') list() {
    return this.service.list();
  }
  @DefPost('') create(@Body() dto: SaveTeamDto, @CurrentUser() user: UserDto) {
    return this.service.save(user, dto);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveTeamDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.save(user, dto, id);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.remove(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('sales-targets')
export class AdminTargetController {
  constructor(private readonly service: TargetService) {}
  @DefPost('') save(@Body() dto: SaveTargetsDto, @CurrentUser() user: UserDto) {
    return this.service.save(user, dto);
  }
  @DefGet('progress') progress(@Query() q: ProgressQueryDto, @CurrentUser() user: UserDto) {
    return this.service.progress(user, q.period, q.metric);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.remove(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('commissions')
export class AdminCommissionController {
  constructor(private readonly service: CommissionService) {}
  @DefPost('send-hrm/:period', { summary: 'Gửi hoa hồng đã duyệt sang bảng lương HRM' }) sendHrm(
    @Param('period') period: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.sendToHrm(user, period);
  }
  @DefGet('policies') policies() {
    return this.service.listPolicies();
  }
  @DefPost('policies') savePolicy(@Body() dto: SavePolicyDto, @CurrentUser() user: UserDto) {
    return this.service.savePolicy(user, dto);
  }
  @DefGet('splits/:orderId') splits(@Param('orderId') id: string, @CurrentUser() user: UserDto) {
    return this.service.getSplits(user, id);
  }
  @DefPut('splits/:orderId', { summary: 'Chia hoa hồng trên đơn (QT-53)' }) saveSplits(
    @Param('orderId') id: string,
    @Body() dto: SaveSplitsDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.saveSplits(user, id, dto);
  }
  @DefGet('periods') periods() {
    return this.service.listPeriods();
  }
  @DefGet('period/:period') period(@Param('period') period: string, @CurrentUser() user: UserDto) {
    return this.service.period(user, period);
  }
  @DefPut('lock') lock(@Body() dto: PeriodDto, @CurrentUser() user: UserDto) {
    return this.service.lock(user, dto.period);
  }
  @DefPut('confirm') confirm(@Body() dto: PeriodDto, @CurrentUser() user: UserDto) {
    return this.service.confirmMine(user, dto.period);
  }
  @DefPut('dispute/:period') dispute(
    @Param('period') period: string,
    @Body() dto: DisputeDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.confirmMine(user, period, dto.note);
  }
  @DefPut('approve') approve(@Body() dto: PeriodDto, @CurrentUser() user: UserDto) {
    return this.service.approve(user, dto.period);
  }
  @DefGet('export/:period') export(@Param('period') period: string) {
    return this.service.exportExcel(period);
  }
}

export const PERFORMANCE_CONTROLLERS = [
  AdminTeamController,
  AdminTargetController,
  AdminCommissionController,
];
