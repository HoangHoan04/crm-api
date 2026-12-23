import { Body, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  DefController,
  DefGet,
  DefPatch,
  DefPost,
  DefPut,
} from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { SuccessResponse } from '~/common/helpers/page.helper';
import { PaginationDto, UserDto } from '~/dto';
import { AppSettingService } from '../app-setting.service';
import {
  CreateAppSettingDto,
  FilterAppSettingDto,
  UpdateAppSettingDto,
  UpsertAppSettingDto,
} from '../dto';

@ApiBearerAuth()
@ApiTags('Admin - App Settings')
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('app-settings')
export class AdminAppSettingController {
  constructor(private readonly service: AppSettingService) {}

  @DefPost()
  @ApiOperation({ summary: 'Tạo mới cấu hình' })
  async create(
    @Body() dto: CreateAppSettingDto,
    @CurrentUser() user: UserDto,
  ): Promise<SuccessResponse> {
    return await this.service.create(dto, user);
  }

  @DefPost('upsert')
  @ApiOperation({ summary: 'Tạo hoặc cập nhật theo settingKey' })
  async upsert(@Body() dto: UpsertAppSettingDto, @CurrentUser() user: UserDto) {
    return await this.service.upsert(dto, user);
  }

  @DefPost('pagination')
  async pagination(@Body() body: PaginationDto<FilterAppSettingDto>) {
    return await this.service.pagination(body);
  }

  @DefGet('select-box')
  async selectBox() {
    return await this.service.selectBox();
  }

  @DefGet('by-tab/:tab')
  @ApiOperation({ summary: 'Lấy cấu hình theo tab' })
  async findByTab(@Param('tab') tab: string) {
    return await this.service.findByTab(tab);
  }

  @DefGet(':id')
  async findOne(@Param('id') id: string) {
    return await this.service.findOne(id);
  }

  @DefPatch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateAppSettingDto,
    @CurrentUser() user: UserDto,
  ) {
    return await this.service.update(user, id, dto);
  }

  @DefPut('deactivate/:id')
  async deactivate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return await this.service.deactivate(user, id);
  }

  @DefPut('activate/:id')
  async activate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return await this.service.activate(user, id);
  }

  @DefPost('export-excel')
  async exportExcel() {
    return await this.service.exportToExcel();
  }
}
