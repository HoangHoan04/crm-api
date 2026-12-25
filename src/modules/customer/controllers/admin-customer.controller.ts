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
import { CustomerService } from '../customer.service';
import {
  ChangeOwnerDto,
  CreateContactDto,
  CreateCustomerDto,
  CreateMergeRequestDto,
  CustomerFilterDto,
  DecideMergeDto,
  DuplicateCheckDto,
  MergeFilterDto,
  UpdateContactDto,
  UpdateCustomerDto,
} from '../dto';
import { CustomerMergeService } from '../merge.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('customers')
export class AdminCustomerController {
  constructor(private readonly service: CustomerService) {}

  @DefPost('', { summary: 'Tạo khách hàng; trả kèm danh sách hồ sơ có thể trùng' })
  create(@Body() dto: CreateCustomerDto, @CurrentUser() user: UserDto) {
    return this.service.create(dto, user);
  }

  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<CustomerFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(body, user);
  }

  @DefPost('check-duplicate', { summary: 'Kiểm tra trùng theo điện thoại, email, mã số thuế' })
  checkDuplicate(@Body() dto: DuplicateCheckDto) {
    return this.service.findDuplicates(dto);
  }

  @DefGet('select-box') selectBox(@Query('keyword') keyword?: string) {
    return this.service.selectBox(keyword);
  }

  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(id, user);
  }

  @DefPatch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto, @CurrentUser() user: UserDto) {
    return this.service.update(user, id, dto);
  }

  @DefPut(':id/owner', { summary: 'Bàn giao khách hàng cho nhân viên khác' })
  changeOwner(@Param('id') id: string, @Body() dto: ChangeOwnerDto, @CurrentUser() user: UserDto) {
    return this.service.changeOwner(user, id, dto);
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

  @DefPost(':id/contacts', { summary: 'Thêm người liên hệ' })
  addContact(@Param('id') id: string, @Body() dto: CreateContactDto, @CurrentUser() user: UserDto) {
    return this.service.addContact(user, id, dto);
  }

  @DefPatch('contacts/:contactId')
  updateContact(
    @Param('contactId') contactId: string,
    @Body() dto: UpdateContactDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.updateContact(user, contactId, dto);
  }

  @DefDelete('contacts/:contactId')
  removeContact(@Param('contactId') contactId: string, @CurrentUser() user: UserDto) {
    return this.service.removeContact(user, contactId);
  }
}

/** Gộp hồ sơ trùng (QT-20). */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('customer-merges')
export class AdminCustomerMergeController {
  constructor(private readonly service: CustomerMergeService) {}
  @DefPost('') request(@Body() dto: CreateMergeRequestDto, @CurrentUser() user: UserDto) {
    return this.service.request(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<MergeFilterDto>) {
    return this.service.pagination(body);
  }
  @DefPut(':id/decide') decide(
    @Param('id') id: string,
    @Body() dto: DecideMergeDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.decide(user, id, dto);
  }
}
