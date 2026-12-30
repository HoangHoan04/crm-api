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
import { CatalogFilterDto } from '../../catalog/dto';
import { NoteDto } from '../../privacy/dto';
import {
  AssignOutletDto,
  CashMoveDto,
  CloseShiftDto,
  CreatePortalAccountDto,
  CreatePosSaleDto,
  DistributorOrderFilterDto,
  DistributorReturnDto,
  EndOutletDto,
  ImportSettlementDto,
  IngestOrderDto,
  MpOrderFilterDto,
  OpenShiftDto,
  PortalPurchaseDto,
  PortalSellOutDto,
  PosReturnDto,
  PosSaleFilterDto,
  QuoteDto,
  ReceiveReturnDto,
  SaveBonusSchemeDto,
  SaveDistributorDto,
  SaveDistributorOrderDto,
  SaveItemMapDto,
  SavePosProfileDto,
  SaveShopDto,
  SettlementFilterDto,
  ShiftFilterDto,
  StatusEventDto,
  StockMoveDto,
  StockPushDto,
  ConnectShopDto,
  UpdateConnectionDto,
  StockReportQueryDto,
  UpdateDistributorDto,
  UpdatePosProfileDto,
  VerifyOrdersDto,
} from '../dto';
import { DistributorBonusService } from '../services/distributor-bonus.service';
import { DistributorService } from '../services/distributor.service';
import { MarketplaceService } from '../services/marketplace.service';
import { MarketplaceSyncService } from '../services/marketplace-sync.service';
import { PortalService } from '../services/portal.service';
import { PosProfileService, PosService } from '../services/pos.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('pos-profiles')
export class AdminPosProfileController {
  constructor(private readonly service: PosProfileService) {}
  @DefPost('') create(@Body() dto: SavePosProfileDto, @CurrentUser() user: UserDto) {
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
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: UpdatePosProfileDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto as any);
  }
  @DefPut('activate/:id') activate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setActive(user, id, true);
  }
  @DefPut('deactivate/:id') deactivate(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.setActive(user, id, false);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('pos-shifts')
export class AdminPosShiftController {
  constructor(private readonly service: PosService) {}
  @DefGet('current', { summary: 'Ca đang mở của tôi (không có số hệ thống tính)' }) current(
    @CurrentUser() user: UserDto,
  ) {
    return this.service.current(user);
  }
  @DefPost('open') open(@Body() dto: OpenShiftDto, @CurrentUser() user: UserDto) {
    return this.service.openShift(user, dto);
  }
  @DefPost('cash-move') cashMove(@Body() dto: CashMoveDto, @CurrentUser() user: UserDto) {
    return this.service.cashMove(user, dto);
  }
  @DefPost('close', { summary: 'Đóng ca: nhập số thực đếm (QT-66, QT-67)' }) close(
    @Body() dto: CloseShiftDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.closeShift(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<ShiftFilterDto>) {
    return this.service.shiftPagination(body);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.shiftDetail(user, id);
  }
  @DefPut(':id/approve') approve(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.approveShift(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('pos-sales')
export class AdminPosSaleController {
  constructor(private readonly service: PosService) {}
  @DefPost('') create(@Body() dto: CreatePosSaleDto, @CurrentUser() user: UserDto) {
    return this.service.createSale(user, dto);
  }
  @DefPost('quote', { summary: 'Tính tiền giỏ hàng, không lưu' }) quote(
    @Body() dto: QuoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.quote(user, dto);
  }
  @DefGet('price-book', { summary: 'Bảng giá của quầy, giữ sẵn để bán khi mất mạng' })
  priceBook(@CurrentUser() user: UserDto) {
    return this.service.priceBook(user);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<PosSaleFilterDto>) {
    return this.service.salePagination(body);
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.saleDetail(id);
  }
  @DefPost(':id/return', { summary: 'Trả hàng theo hóa đơn gốc (QT-69)' }) return(
    @Param('id') id: string,
    @Body() dto: PosReturnDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.returnSale(user, id, dto);
  }
  @DefPut(':id/cancel') cancel(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.cancelSale(user, id, dto.note);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('marketplace-shops')
export class AdminMarketplaceShopController {
  constructor(
    private readonly service: MarketplaceService,
    private readonly sync: MarketplaceSyncService,
  ) {}
  @DefGet(':id/connection', { summary: 'Tình trạng kết nối API sàn' }) connection(
    @Param('id') id: string,
  ) {
    return this.sync.connection(id);
  }
  @DefPost(':id/connect-url', { summary: 'Địa chỉ để người bán cấp quyền trên sàn' }) connectUrl(
    @Param('id') id: string,
  ) {
    return this.sync.connectUrl(id);
  }
  @DefPost(':id/connect', { summary: 'Kết nối bằng mã ứng dụng riêng (Tiki)' }) connect(
    @Param('id') id: string,
    @Body() dto: ConnectShopDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.sync.connectWithCredentials(user, id, dto);
  }
  @DefPut(':id/connection') updateConnection(
    @Param('id') id: string,
    @Body() dto: UpdateConnectionDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.sync.updateConnection(user, id, dto);
  }
  @DefDelete(':id/connection') disconnect(@Param('id') id: string) {
    return this.sync.disconnect(id);
  }
  @DefPost(':id/pull', { summary: 'Kéo đơn ngay (bình thường tự chạy 10 phút một lần)' }) pull(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.sync.pull(id, user);
  }
  @DefPost(':id/settlements-pull', { summary: 'Lấy bảng sàn trả tiền ngay' }) pullSettlements(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.sync.pullSettlements(id, user);
  }
  @DefPost(':id/stock-send', { summary: 'Đẩy tồn lên sàn (QT-75)' }) stockSend(
    @Param('id') id: string,
    @Body() dto: StockPushDto,
  ) {
    return this.sync.sendStock(id, dto);
  }
  @DefPost('') create(@Body() dto: SaveShopDto, @CurrentUser() user: UserDto) {
    return this.service.createShop(user, dto);
  }
  @DefGet('') list() {
    return this.service.listShops();
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.shopDetail(id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveShopDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.updateShop(user, id, dto);
  }
  @DefPost(':id/maps', { summary: 'Ghép mã hàng của sàn (QT-72)' }) saveMap(
    @Param('id') id: string,
    @Body() dto: SaveItemMapDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.saveMap(user, id, dto);
  }
  @DefDelete(':id/maps/:mapId') removeMap(
    @Param('id') id: string,
    @Param('mapId') mapId: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.removeMap(user, id, mapId);
  }
  @DefPost(':id/stock-push', { summary: 'Tính số tồn đẩy lên sàn (QT-75)' }) stockPush(
    @Param('id') id: string,
    @Body() dto: StockPushDto,
  ) {
    return this.service.stockPush(id, dto);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('marketplace-orders')
export class AdminMarketplaceOrderController {
  constructor(private readonly service: MarketplaceService) {}
  @DefPost('ingest', { summary: 'Nhận đơn từ sàn, chống trùng (QT-71)' }) ingest(
    @Body() dto: IngestOrderDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.ingest(user, dto);
  }
  @DefPost('status', { summary: 'Trạng thái từ sàn, không lùi (QT-73)' }) status(
    @Body() dto: StatusEventDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.status(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<MpOrderFilterDto>) {
    return this.service.orderPagination(body);
  }
  @DefGet('summary') summary() {
    return this.service.summary();
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.orderDetail(id);
  }
  @DefPut(':id/receive-return', { summary: 'Kho nhận hàng hoàn (QT-74)' }) receiveReturn(
    @Param('id') id: string,
    @Body() dto: ReceiveReturnDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.receiveReturn(user, id, dto);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('marketplace-settlements')
export class AdminMarketplaceSettlementController {
  constructor(private readonly service: MarketplaceService) {}
  @DefPost('') import(@Body() dto: ImportSettlementDto, @CurrentUser() user: UserDto) {
    return this.service.importSettlement(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<SettlementFilterDto>) {
    return this.service.settlementPagination(body);
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.settlementDetail(id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('distributors')
export class AdminDistributorController {
  constructor(private readonly service: DistributorService) {}
  @DefPost('') create(@Body() dto: SaveDistributorDto, @CurrentUser() user: UserDto) {
    return this.service.create(user, dto);
  }
  @DefGet('') list() {
    return this.service.list();
  }
  @DefGet('select-box') selectBox() {
    return this.service.selectBox();
  }
  @DefGet(':customerId') findOne(@Param('customerId') id: string) {
    return this.service.detail(id);
  }
  @DefPatch(':customerId') update(
    @Param('customerId') id: string,
    @Body() dto: UpdateDistributorDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefGet(':customerId/outlet-options') outletOptions(@Param('customerId') id: string) {
    return this.service.outletOptions(id);
  }
  @DefPost(':customerId/outlets', { summary: 'Gán điểm bán (QT-80)' }) assign(
    @Param('customerId') id: string,
    @Body() dto: AssignOutletDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.assignOutlet(user, id, dto);
  }
  @DefPut('outlets/:id/end') endOutlet(
    @Param('id') id: string,
    @Body() dto: EndOutletDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.endOutlet(user, id, dto.effectiveTo);
  }
  @DefPost(':customerId/stock-moves') addMove(
    @Param('customerId') id: string,
    @Body() dto: StockMoveDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.addMove(user, id, dto);
  }
  @DefGet(':customerId/stock-report') stockReport(
    @Param('customerId') id: string,
    @Query() q: StockReportQueryDto,
  ) {
    return this.service.stockReport(id, q.from, q.to);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('distributor-orders')
export class AdminDistributorOrderController {
  constructor(private readonly service: DistributorService) {}
  @DefPost('') create(@Body() dto: SaveDistributorOrderDto, @CurrentUser() user: UserDto) {
    return this.service.createOrder(user, dto);
  }
  @DefPost('pagination') pagination(@Body() body: PaginationDto<DistributorOrderFilterDto>) {
    return this.service.orderPagination(body);
  }
  @DefGet('distributor-options', { summary: 'Nhà phân phối (cho người lấy đơn)' })
  distributorOptions() {
    return this.service.selectBox();
  }
  @DefGet('outlet-options/:distributorId', { summary: 'Điểm bán đang thuộc nhà phân phối' })
  outletOptions(@Param('distributorId') id: string) {
    return this.service.outletOptions(id);
  }
  @DefGet(':id') findOne(@Param('id') id: string) {
    return this.service.orderDetail(id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveDistributorOrderDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.updateOrder(user, id, dto);
  }
  @DefPut(':id/confirm', { summary: 'Xác nhận, kiểm tồn nhà phân phối (QT-79)' }) confirm(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.confirmOrder(user, id);
  }
  @DefPut(':id/deliver') deliver(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.deliverOrder(user, id);
  }
  @DefPost(':id/return') return(
    @Param('id') id: string,
    @Body() dto: DistributorReturnDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.returnOrder(user, id, dto);
  }
  @DefPut(':id/cancel') cancel(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.cancelOrder(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('distributor-bonuses')
export class AdminDistributorBonusController {
  constructor(private readonly service: DistributorBonusService) {}
  @DefPost('verify', { summary: 'Đánh dấu đơn bán ra đã kiểm chứng (QT-81)' })
  verify(@Body() dto: VerifyOrdersDto, @CurrentUser() user: UserDto) {
    return this.service.verify(user, dto.ids);
  }
  @DefGet('schemes') schemes() {
    return this.service.schemes();
  }
  @DefPost('schemes') createScheme(@Body() dto: SaveBonusSchemeDto, @CurrentUser() user: UserDto) {
    return this.service.saveScheme(user, dto);
  }
  @DefPatch('schemes/:id') updateScheme(
    @Param('id') id: string,
    @Body() dto: SaveBonusSchemeDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.saveScheme(user, dto, id);
  }
  @DefGet(':period') report(@Param('period') period: string) {
    return this.service.report(period);
  }
  @DefPost(':period/lock', { summary: 'Chốt thưởng tháng' })
  lock(@Param('period') period: string, @CurrentUser() user: UserDto) {
    return this.service.lock(user, period);
  }
}

/** Quản lý tài khoản cổng của một nhà phân phối (dành cho nhân viên công ty). */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('distributor-accounts')
export class AdminDistributorAccountController {
  constructor(private readonly service: PortalService) {}
  @DefGet(':customerId') list(@Param('customerId') id: string) {
    return this.service.accounts(id);
  }
  @DefPost(':customerId') create(
    @Param('customerId') id: string,
    @Body() dto: CreatePortalAccountDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.createAccount(user, id, dto);
  }
  @DefPut(':userId/reset-password') reset(
    @Param('userId') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.resetPassword(user, id);
  }
  @DefPut(':userId/toggle') toggle(@Param('userId') id: string, @CurrentUser() user: UserDto) {
    return this.service.toggleAccount(user, id);
  }
}

/** Cổng nhà phân phối: mọi truy vấn khóa theo nhà phân phối của tài khoản đang đăng nhập (QT-83). */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('portal')
export class PortalController {
  constructor(private readonly service: PortalService) {}
  @DefGet('me') me(@CurrentUser() user: UserDto) {
    return this.service.me(user);
  }
  @DefGet('outlets') outlets(@CurrentUser() user: UserDto) {
    return this.service.outlets(user);
  }
  @DefGet('catalog') catalog(@CurrentUser() user: UserDto) {
    return this.service.catalog(user);
  }
  @DefGet('stock-report') stock(
    @Query() q: StockReportQueryDto & { distributorId?: string },
    @CurrentUser() user: UserDto,
  ) {
    return this.service.stockReport(user, q);
  }
  @DefGet('replenishment', { summary: 'Đề xuất đơn nhập theo tốc độ bán ra' })
  replenishment(@CurrentUser() user: UserDto, @Query('targetDays') days?: string) {
    return this.service.replenishment(user, Number(days) || undefined);
  }
  @DefPost('sell-out/pagination') sellOut(
    @Body() body: PaginationDto<DistributorOrderFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.sellOutPagination(user, body);
  }
  @DefPost('sell-out') createSellOut(@Body() dto: PortalSellOutDto, @CurrentUser() user: UserDto) {
    return this.service.createSellOut(user, dto);
  }
  @DefGet('sell-out/:id') sellOutDetail(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.sellOutDetail(user, id);
  }
  @DefPut('sell-out/:id/confirm') confirm(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.sellOutAction(user, id, 'confirm');
  }
  @DefPut('sell-out/:id/deliver') deliver(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.sellOutAction(user, id, 'deliver');
  }
  @DefPut('sell-out/:id/cancel') cancel(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.sellOutAction(user, id, 'cancel');
  }
  @DefPost('sell-out/:id/return') returnGoods(
    @Param('id') id: string,
    @Body() dto: DistributorReturnDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.sellOutReturn(user, id, dto);
  }
  @DefPost('purchases/pagination') purchases(
    @Body() body: PaginationDto<object>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.purchases(user, body);
  }
  @DefPost('purchases') purchase(@Body() dto: PortalPurchaseDto, @CurrentUser() user: UserDto) {
    return this.service.createPurchase(user, dto);
  }
  @DefPost('invoices/pagination') invoices(
    @Body() body: PaginationDto<object>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.invoices(user, body);
  }
}

export const CHANNEL_CONTROLLERS = [
  AdminDistributorBonusController,
  AdminDistributorAccountController,
  PortalController,
  AdminPosProfileController,
  AdminPosShiftController,
  AdminPosSaleController,
  AdminMarketplaceShopController,
  AdminMarketplaceOrderController,
  AdminMarketplaceSettlementController,
  AdminDistributorController,
  AdminDistributorOrderController,
];
