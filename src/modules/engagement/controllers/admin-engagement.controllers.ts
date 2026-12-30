import { Body, Param, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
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
import { NoteDto } from '../../privacy/dto';
import {
  ActivityFilterDto,
  AdjustPointsDto,
  CheckInDto,
  CheckOutDto,
  CompleteActivityDto,
  KpiQueryDto,
  RfmFilterDto,
  RunRfmDto,
  SaveActivityDto,
  SaveProgramDto,
  PlanRouteDto,
  SaveRouteDto,
  VisitFilterDto,
} from '../dto';
import { ActivityService } from '../services/activity.service';
import { FileService } from '../services/file.service';
import { AdminCustomerTierController, AdminMembershipController } from './admin-tier.controller';
import { LoyaltyService } from '../services/loyalty.service';
import { RfmService } from '../services/rfm.service';
import { RouteService } from '../services/route.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('activities')
export class AdminActivityController {
  constructor(private readonly service: ActivityService) {}
  @DefPost('') create(@Body() dto: SaveActivityDto, @CurrentUser() user: UserDto) {
    return this.service.create(user, dto);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<ActivityFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(user, body);
  }
  @DefGet('summary/mine') mine(@CurrentUser() user: UserDto) {
    return this.service.summaryMine(user);
  }
  @DefGet('opportunities-without-next', { summary: 'Cơ hội mở chưa có việc kế tiếp (QT-43)' })
  withoutNext(@CurrentUser() user: UserDto) {
    return this.service.opportunitiesWithoutNext(user);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(user, id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveActivityDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/complete') complete(
    @Param('id') id: string,
    @Body() dto: CompleteActivityDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.complete(user, id, dto);
  }
  @DefPut(':id/cancel') cancel(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.cancel(user, id, dto.note);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('routes')
export class AdminRouteController {
  constructor(private readonly service: RouteService) {}
  @DefPost('') create(@Body() dto: SaveRouteDto, @CurrentUser() user: UserDto) {
    return this.service.create(user, dto);
  }
  @DefGet('') list(@CurrentUser() user: UserDto) {
    return this.service.list(user);
  }
  @DefPost('plan', { summary: 'Gợi ý thứ tự ghé' }) plan(@Body() dto: PlanRouteDto) {
    return this.service.plan(dto);
  }
  @DefGet('my-day', { summary: 'Điểm cần ghé hôm nay' }) myDay(
    @CurrentUser() user: UserDto,
    @Query('date') date?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.service.myDay(user, date || undefined, employeeId || undefined);
  }
  @DefGet('kpis') kpis(@Query() q: KpiQueryDto, @CurrentUser() user: UserDto) {
    return this.service.kpis(user, q.from, q.to, q.employeeId);
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveRouteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefPut('activate/:id') activate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setActive(user, id, true);
  }
  @DefPut('deactivate/:id') deactivate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setActive(user, id, false);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('visits')
export class AdminVisitController {
  constructor(private readonly service: RouteService) {}
  @DefPost('check-in', { summary: 'Check-in (QT-41, QT-42)' }) checkIn(
    @Body() dto: CheckInDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.checkIn(user, dto);
  }
  @DefPut(':id/check-out') checkOut(
    @Param('id') id: string,
    @Body() dto: CheckOutDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.checkOut(user, id, dto);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<VisitFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.visitPagination(user, body);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.visitDetail(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('files')
export class AdminFileController {
  constructor(private readonly service: FileService) {}
  @DefPost('upload', { summary: 'Tải tệp (ảnh, PDF)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } },
  })
  @UseInterceptors(
    FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }),
  )
  upload(@UploadedFile() file: any, @CurrentUser() user: UserDto) {
    return this.service.upload(user, file);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('rfm')
export class AdminRfmController {
  constructor(private readonly service: RfmService) {}
  @DefPost('run', { summary: 'Chạy phân nhóm RFM ngay' }) run(
    @Body() dto: RunRfmDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.run(user, dto);
  }
  @DefGet('runs') runs() {
    return this.service.listRuns();
  }
  @DefPost('customers') customers(
    @Body() body: PaginationDto<RfmFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.customers(user, body);
  }
  @DefGet('customer/:customerId') forCustomer(@Param('customerId') id: string) {
    return this.service.forCustomer(id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('loyalty')
export class AdminLoyaltyController {
  constructor(private readonly service: LoyaltyService) {}
  @DefGet('programs') programs() {
    return this.service.listPrograms();
  }
  @DefPost('programs') createProgram(@Body() dto: SaveProgramDto, @CurrentUser() user: UserDto) {
    return this.service.saveProgram(user, dto);
  }
  @DefPatch('programs/:id') updateProgram(
    @Param('id') id: string,
    @Body() dto: SaveProgramDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.saveProgram(user, dto, id);
  }
  @DefGet('balance/:customerId') balance(@Param('customerId') id: string) {
    return this.service.balance(id);
  }
  @DefPost('history/:customerId') history(
    @Param('customerId') id: string,
    @Body() body: PaginationDto<object>,
  ) {
    return this.service.history(id, body);
  }
  @DefPost('adjust') adjust(@Body() dto: AdjustPointsDto, @CurrentUser() user: UserDto) {
    return this.service.adjust(user, dto);
  }
}

export const ENGAGEMENT_CONTROLLERS = [
  AdminActivityController,
  AdminRouteController,
  AdminVisitController,
  AdminFileController,
  AdminRfmController,
  AdminLoyaltyController,
  AdminMembershipController,
  AdminCustomerTierController,
];
