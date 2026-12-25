import { Body, Param, Query, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  DefController,
  DefGet,
  DefPatch,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import {
  ChooseAttributionDto,
  EnrollDto,
  EnrollmentFilterDto,
  SaveAbTestDto,
  SaveScenarioDto,
} from '../dto';
import { MeasureService } from '../services/measure.service';
import { AutomationRunner } from '../services/runner.service';
import { ScenarioService } from '../services/scenario.service';

/** Tiếp thị tự động (NV-16). */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('automations')
export class AdminAutomationController {
  constructor(
    private readonly service: ScenarioService,
    private readonly runner: AutomationRunner,
  ) {}
  @DefGet('') list() {
    return this.service.list();
  }
  @DefPost('') create(@Body() dto: SaveScenarioDto, @CurrentUser() user: UserDto) {
    return this.service.create(user, dto);
  }
  @DefGet('enrollments/:id/log') log(@Param('id') id: string) {
    return this.service.enrollmentLog(id);
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveScenarioDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/publish') publish(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.publish(user, id);
  }
  @DefPut(':id/pause') pause(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setStatus(user, id, 'paused');
  }
  @DefPut(':id/archive') archive(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setStatus(user, id, 'archived');
  }
  @DefPost(':id/enroll') enroll(
    @Param('id') id: string,
    @Body() dto: EnrollDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.runner.enrollManual(user, id, dto);
  }
  @DefPost(':id/enrollments/pagination') enrollments(
    @Param('id') id: string,
    @Body() body: PaginationDto<EnrollmentFilterDto>,
  ) {
    return this.service.enrollmentPagination(id, body);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('ab-tests')
export class AdminAbTestController {
  constructor(private readonly service: MeasureService) {}
  @DefGet('') list() {
    return this.service.listTests();
  }
  @DefPost('') create(@Body() dto: SaveAbTestDto, @CurrentUser() user: UserDto) {
    return this.service.createTest(user, dto);
  }
  @DefPut(':id/conclude') conclude(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.concludeTest(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('attribution')
export class AdminAttributionController {
  constructor(private readonly service: MeasureService) {}
  @DefGet('settings') settings() {
    return this.service.attributionSettings();
  }
  @DefPost('settings') choose(@Body() dto: ChooseAttributionDto, @CurrentUser() user: UserDto) {
    return this.service.chooseModel(user, dto);
  }
  @DefGet('report') report(@Query('year') year?: string) {
    return this.service.attributionReport(Number(year) || new Date().getFullYear());
  }
}

export const AUTOMATION_CONTROLLERS = [
  AdminAutomationController,
  AdminAbTestController,
  AdminAttributionController,
];
