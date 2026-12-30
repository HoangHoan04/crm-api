import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPost, DefPut } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import { CreatePortalAccountDto, PortalPurchaseDto } from '../channel/dto';
import { CsatDto } from '../support/dto';
import { CustomerPortalService } from './customer-portal.service';
import { PortalReplyDto, PortalTicketDto } from './portal.dto';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('customer-accounts')
export class AdminCustomerAccountController {
  constructor(private readonly service: CustomerPortalService) {}
  @DefGet(':customerId') list(
    @Param('customerId', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.listAccounts(user, id);
  }
  @DefPost(':customerId') create(
    @Param('customerId', ParseUUIDPipe) id: string,
    @Body() dto: CreatePortalAccountDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.createAccount(user, id, dto.username);
  }
  @DefPut(':userId/reset-password') reset(
    @Param('userId', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.resetPassword(user, id);
  }
  @DefPut(':userId/toggle') toggle(
    @Param('userId', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.toggleAccount(user, id);
  }
}

/** Cổng khách hàng: mọi truy vấn khóa theo khách của tài khoản đang đăng nhập (K-14). */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('customer-portal')
export class CustomerPortalController {
  constructor(private readonly service: CustomerPortalService) {}
  @DefGet('me') me(@CurrentUser() user: UserDto) {
    return this.service.me(user);
  }
  @DefPost('orders/pagination') orders(
    @Body() body: PaginationDto<object>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.orderList(user, body);
  }
  @DefGet('orders/:id') order(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.orderDetail(user, id);
  }
  @DefPost('orders/:id/reorder') reorder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PortalPurchaseDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.reorder(user, id, dto);
  }
  @DefPost('invoices/pagination') invoices(
    @Body() body: PaginationDto<object>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.invoiceList(user, body);
  }
  @DefGet('invoices/:id/payment-qr') qr(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.invoiceQr(user, id);
  }
  @DefPost('warranties/pagination') warranties(
    @Body() body: PaginationDto<object>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.warranties(user, body);
  }
  @DefPost('tickets/pagination') tickets(
    @Body() body: PaginationDto<object>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.ticketList(user, body);
  }
  @DefPost('tickets') createTicket(@Body() dto: PortalTicketDto, @CurrentUser() user: UserDto) {
    return this.service.createTicket(user, dto);
  }
  @DefGet('tickets/:id') ticket(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.ticketDetail(user, id);
  }
  @DefPost('tickets/:id/replies') reply(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PortalReplyDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.reply(user, id, dto.body);
  }
  @DefPost('tickets/:id/csat') rate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CsatDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.rate(user, id, dto);
  }
}

export const CUSTOMER_PORTAL_CONTROLLERS = [
  AdminCustomerAccountController,
  CustomerPortalController,
];
