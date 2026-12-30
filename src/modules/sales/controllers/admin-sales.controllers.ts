import { vnDate } from '~/common/helpers/vn-date';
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
import { CatalogFilterDto } from '../../catalog/dto';
import {
  CommentDto,
  CreatePaymentTermDto,
  CreateProductDto,
  ExtendQuotationDto,
  OrderFilterDto,
  OrderFromQuotationDto,
  PriceLookupDto,
  QuotationFilterDto,
  QuoteReplyDto,
  RecordDeliveryDto,
  RejectQuotationDto,
  RequiredCommentDto,
  SaveApprovalRulesDto,
  SaveOrderDto,
  SavePriceListDto,
  SaveQuotationDto,
  SetCreditDto,
  UpdatePaymentTermDto,
  UpdateProductDto,
} from '../dto';
import { CustomerCreditService } from '../services/customer-credit.service';
import { PriceListService } from '../services/price-list.service';
import { QuoteLinkService } from '../services/quote-link.service';
import { QuotationService } from '../services/quotation.service';
import {
  ApprovalRuleService,
  PaymentTermService,
  ProductService,
} from '../services/sales-catalog.services';
import { SalesOrderService } from '../services/sales-order.service';

const today = () => vnDate();

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('products')
export class AdminProductController {
  constructor(private readonly service: ProductService) {}
  @DefPost('', { summary: 'Tạo hàng hóa' }) create(
    @Body() dto: CreateProductDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.create(dto, user);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<CatalogFilterDto>) {
    return this.service.pagination(body);
  }
  @DefGet('select-box') selectBox() {
    return this.service.selectBox();
  }
  @DefGet(':id/stock', { summary: 'Tồn bán được theo kho, do Kho vận báo' }) stock(
    @Param('id') id: string,
  ) {
    return this.service.stock(id);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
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
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('payment-terms')
export class AdminPaymentTermController {
  constructor(private readonly service: PaymentTermService) {}
  @DefPost('', { summary: 'Tạo điều khoản thanh toán' }) create(
    @Body() dto: CreatePaymentTermDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.create(dto, user);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<CatalogFilterDto>) {
    return this.service.pagination(body);
  }
  @DefGet('select-box') selectBox() {
    return this.service.selectBox();
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: UpdatePaymentTermDto,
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
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('discount-approval-rules')
export class AdminApprovalRuleController {
  constructor(private readonly service: ApprovalRuleService) {}
  @DefGet('', { summary: 'Ma trận duyệt chiết khấu' }) list() {
    return this.service.list();
  }
  @DefPut('', { summary: 'Ghi đè ma trận duyệt chiết khấu' }) save(
    @Body() dto: SaveApprovalRulesDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.save(user, dto);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('price-lists')
export class AdminPriceListController {
  constructor(private readonly service: PriceListService) {}
  @DefPost('', { summary: 'Tạo bảng giá (nháp)' }) create(
    @Body() dto: SavePriceListDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.create(user, dto);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<{ keyword?: string; status?: string }>,
  ) {
    return this.service.pagination(body);
  }
  @DefPost('lookup', { summary: 'Tra giá theo khách và ngày (QT-28)' }) lookup(
    @Body() dto: PriceLookupDto,
  ) {
    return this.service.resolvePrices(dto.customerId, dto.productIds, dto.date || today());
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(id);
  }
  @DefPatch(':id', { summary: 'Sửa bảng giá (quay về nháp)' })
  update(@Param('id') id: string, @Body() dto: SavePriceListDto, @CurrentUser() user: UserDto) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/approve') approve(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.approve(user, id);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('customer-credits')
export class AdminCustomerCreditController {
  constructor(private readonly service: CustomerCreditService) {}
  @DefGet(':customerId', { summary: 'Hạn mức, dư nợ dự kiến, lịch sử' }) summary(
    @Param('customerId') customerId: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.summary(customerId, user);
  }
  @DefPut(':customerId', { summary: 'Đặt hạn mức nợ (QT-19)' })
  set(
    @Param('customerId') customerId: string,
    @Body() dto: SetCreditDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.set(user, customerId, dto);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('quotations')
export class AdminQuotationController {
  constructor(
    private readonly service: QuotationService,
    private readonly orders: SalesOrderService,
    private readonly links: QuoteLinkService,
  ) {}
  @DefPost(':id/link', { summary: 'Lấy đường dẫn gửi khách (K-06)' }) share(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.links.share(user, id);
  }
  @DefDelete(':id/link', { summary: 'Thu hồi đường dẫn' }) revokeLink(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.links.revoke(user, id);
  }
  @DefGet(':id/link', { summary: 'Lượt xem và trao đổi với khách' }) linkActivity(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.links.activity(user, id);
  }
  @DefPost(':id/comments') comment(
    @Param('id') id: string,
    @Body() dto: QuoteReplyDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.links.reply(user, id, dto.text);
  }
  @DefPost('', { summary: 'Tạo báo giá (nháp)' }) create(
    @Body() dto: SaveQuotationDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.create(user, dto);
  }
  @DefPost('preview', { summary: 'Tính thử tiền và mức duyệt' }) preview(
    @Body() dto: SaveQuotationDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.preview(dto, user);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<QuotationFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(body, user);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(id, user);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveQuotationDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/submit') submit(
    @Param('id') id: string,
    @Body() dto: CommentDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.submit(user, id, dto.comment);
  }
  @DefPut(':id/approve') approve(
    @Param('id') id: string,
    @Body() dto: CommentDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.approve(user, id, dto.comment);
  }
  @DefPut(':id/return', { summary: 'Người duyệt trả lại về nháp' })
  returnToDraft(
    @Param('id') id: string,
    @Body() dto: RequiredCommentDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.returnToDraft(user, id, dto.comment);
  }
  @DefPut(':id/recall') recall(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.recall(user, id);
  }
  @DefPut(':id/sent') sent(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.markSent(user, id);
  }
  @DefPut(':id/accept') accept(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.accept(user, id);
  }
  @DefPut(':id/reject') reject(
    @Param('id') id: string,
    @Body() dto: RejectQuotationDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.reject(user, id, dto.reasonId, dto.comment);
  }
  @DefPut(':id/extend') extend(
    @Param('id') id: string,
    @Body() dto: ExtendQuotationDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.extend(user, id, dto.validUntil);
  }
  @DefPost(':id/revise', { summary: 'Tạo phiên bản mới (QT-30)' }) revise(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.revise(user, id);
  }
  @DefPost(':id/order', { summary: 'Tạo đơn hàng từ báo giá đã chấp nhận' })
  toOrder(
    @Param('id') id: string,
    @Body() dto: OrderFromQuotationDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.orders.createFromQuotation(user, id, dto);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('sales-orders')
export class AdminSalesOrderController {
  constructor(private readonly service: SalesOrderService) {}
  @DefPost('', { summary: 'Tạo đơn hàng (nháp)' }) create(
    @Body() dto: SaveOrderDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.create(user, dto);
  }
  @DefPost('preview', { summary: 'Tính thử tiền và khuyến mại, không lưu' }) preview(
    @Body() dto: SaveOrderDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.preview(user, dto);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<OrderFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(body, user);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(id, user);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveOrderDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/confirm', { summary: 'Xác nhận; kiểm tra hạn mức nợ (QT-33)' }) confirm(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.confirm(user, id);
  }
  @DefPut(':id/release-hold') release(
    @Param('id') id: string,
    @Body() dto: RequiredCommentDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.releaseHold(user, id, dto.comment);
  }
  @DefPut(':id/delivery', { summary: 'Ghi nhận số đã giao (QT-34)' })
  delivery(@Param('id') id: string, @Body() dto: RecordDeliveryDto, @CurrentUser() user: UserDto) {
    return this.service.recordDelivery(user, id, dto);
  }
  @DefPut(':id/close', { summary: 'Hủy hoặc đóng phần còn lại (QT-35)' })
  close(@Param('id') id: string, @Body() dto: RequiredCommentDto, @CurrentUser() user: UserDto) {
    return this.service.cancelOrClose(user, id, dto.comment);
  }
  @DefDelete(':id') remove(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.softDelete(user, id);
  }
}

export const SALES_CONTROLLERS = [
  AdminProductController,
  AdminPaymentTermController,
  AdminApprovalRuleController,
  AdminPriceListController,
  AdminCustomerCreditController,
  AdminQuotationController,
  AdminSalesOrderController,
];
