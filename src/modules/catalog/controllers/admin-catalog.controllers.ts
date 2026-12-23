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
  CustomerGroupService,
  LeadSourceService,
  ReasonCodeService,
  SalesStageService,
  TerritoryService,
} from '../catalog.services';
import {
  CatalogFilterDto,
  CreateCatalogDto,
  CreateLeadSourceDto,
  CreateReasonCodeDto,
  CreateSalesStageDto,
  CreateTerritoryDto,
  UpdateCatalogDto,
  UpdateLeadSourceDto,
  UpdateReasonCodeDto,
  UpdateSalesStageDto,
  UpdateTerritoryDto,
} from '../dto';

/**
 * Mỗi danh mục có cùng bộ API:
 * POST / · POST /pagination · GET /select-box · GET /:id · PATCH /:id
 * PUT /:id/active · DELETE /:id
 */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('lead-sources')
export class AdminLeadSourceController {
  constructor(private readonly service: LeadSourceService) {}
  @DefPost('', { summary: 'Tạo nguồn tiềm năng' })
  create(@Body() dto: CreateLeadSourceDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto, user);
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
  @DefPatch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateLeadSourceDto, @CurrentUser() user: UserDto) {
    return this.service.update(user, id, dto);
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
@DefController('reason-codes')
export class AdminReasonCodeController {
  constructor(private readonly service: ReasonCodeService) {}
  @DefPost('', { summary: 'Tạo lý do' })
  create(@Body() dto: CreateReasonCodeDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto, user);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<CatalogFilterDto>) {
    return this.service.pagination(body);
  }
  @DefGet('select-box/:appliesTo') selectBox(@Param('appliesTo') appliesTo: string) {
    return this.service.selectBox({ appliesTo });
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
  @DefPatch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateReasonCodeDto, @CurrentUser() user: UserDto) {
    return this.service.update(user, id, dto);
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
@DefController('customer-groups')
export class AdminCustomerGroupController {
  constructor(private readonly service: CustomerGroupService) {}
  @DefPost('', { summary: 'Tạo loại khách hàng' })
  create(@Body() dto: CreateCatalogDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto, user);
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
  @DefPatch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCatalogDto, @CurrentUser() user: UserDto) {
    return this.service.update(user, id, dto);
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
@DefController('territories')
export class AdminTerritoryController {
  constructor(private readonly service: TerritoryService) {}
  @DefPost('', { summary: 'Tạo khu vực' })
  create(@Body() dto: CreateTerritoryDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto, user);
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
  @DefPatch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTerritoryDto, @CurrentUser() user: UserDto) {
    return this.service.update(user, id, dto);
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
@DefController('sales-stages')
export class AdminSalesStageController {
  constructor(private readonly service: SalesStageService) {}
  @DefPost('', { summary: 'Tạo giai đoạn cơ hội' })
  create(@Body() dto: CreateSalesStageDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto, user);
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
  @DefPatch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateSalesStageDto, @CurrentUser() user: UserDto) {
    return this.service.update(user, id, dto);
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
