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
import {
  ChangePasswordEmployeeDto,
  CreateEmployeeDto,
  FilterEmployeeDto,
  HandoverDto,
  UpdateEmployeeDto,
} from '../dto';
import { EmployeeService } from '../employee.service';
import { HandoverService } from '../handover.service';

@ApiBearerAuth()
@ApiTags('Admin - Employees')
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('employees')
export class AdminEmployeeController {
  constructor(
    private readonly service: EmployeeService,
    private readonly handover: HandoverService,
  ) {}

  @DefPost()
  @ApiOperation({ summary: 'Tạo mới nhân viên' })
  async create(
    @Body() createEmployeeDto: CreateEmployeeDto,
    @CurrentUser() user: UserDto,
  ): Promise<SuccessResponse> {
    return await this.service.create(createEmployeeDto, user);
  }

  @DefPost('pagination')
  @ApiOperation({ summary: 'Lấy danh sách nhân viên với bộ lọc' })
  async pagination(@Body() body: PaginationDto<FilterEmployeeDto>) {
    return await this.service.pagination(body);
  }

  @DefGet('select-box')
  async selectBox() {
    return await this.service.selectBox();
  }

  @DefGet(':id')
  @ApiOperation({ summary: 'Lấy thông tin nhân viên theo ID' })
  async findOne(@Param('id') id: string) {
    return await this.service.findOne(id);
  }

  @DefPatch(':id')
  @ApiOperation({ summary: 'Cập nhật thông tin nhân viên' })
  async update(
    @Param('id') id: string,
    @Body() updateEmployeeDto: UpdateEmployeeDto,
    @CurrentUser() user: UserDto,
  ) {
    return await this.service.update(user, id, updateEmployeeDto);
  }

  @DefPost('change-password/:id')
  @ApiOperation({ summary: 'Thay đổi mật khẩu nhân viên' })
  async changePassword(
    @Param('id') id: string,
    @Body() changePasswordDto: ChangePasswordEmployeeDto,
    @CurrentUser() user: UserDto,
  ) {
    return await this.service.changePassword(user, id, changePasswordDto);
  }

  @DefPut('deactivate/:id')
  @ApiOperation({ summary: 'Ngưng hoạt động nhân viên' })
  async deactivate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return await this.service.deactivate(user, id);
  }

  @DefGet(':id/holdings', { summary: 'Việc nhân viên đang giữ (QT-21)' })
  holdings(@Param('id') id: string) {
    return this.handover.holdings(id);
  }

  @DefPost(':id/handover', { summary: 'Bàn giao toàn bộ việc cho người khác' })
  handoverAll(@Param('id') id: string, @Body() dto: HandoverDto, @CurrentUser() user: UserDto) {
    return this.handover.handover(user, id, dto);
  }

  @DefPut('activate/:id')
  @ApiOperation({ summary: 'Kích hoạt khách hàng' })
  async activate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return await this.service.activate(user, id);
  }

  @DefPost('export-excel')
  @ApiOperation({ summary: 'Xuất dữ liệu nhân viên ra file Excel' })
  async exportExcel() {
    return await this.service.exportToExcel();
  }
}
