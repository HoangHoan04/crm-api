import { Body, Param, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes } from '@nestjs/swagger';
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
  AccountingExportDto,
  AdjustInvoiceDto,
  AgingQueryDto,
  AllocatePaymentDto,
  BankFilterDto,
  CollectionNoteDto,
  ConfirmBankTxDto,
  ContractFilterDto,
  CreatePaymentDto,
  CreateReturnDto,
  InvoiceFilterDto,
  IssueInvoiceDto,
  PaymentFilterDto,
  QrAccountDto,
  ReturnFilterDto,
  SaveContractDto,
  SignContractDto,
} from '../dto';
import { AccountingExportService } from '../services/accounting-export.service';
import { BankService } from '../services/bank.service';
import { ContractService } from '../services/contract.service';
import { EInvoiceService } from '../services/einvoice.service';
import { InvoiceService } from '../services/invoice.service';
import { PaymentQrService } from '../services/payment-qr.service';
import { PaymentService } from '../services/payment.service';
import { SalesReturnService } from '../services/sales-return.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('contracts')
export class AdminContractController {
  constructor(private readonly service: ContractService) {}
  @DefPost('') create(@Body() dto: SaveContractDto, @CurrentUser() user: UserDto) {
    return this.service.create(user, dto);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<ContractFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(user, body);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(user, id);
  }
  @DefPatch(':id') update(
    @Param('id') id: string,
    @Body() dto: SaveContractDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.update(user, id, dto);
  }
  @DefPut(':id/review') review(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.review(user, id);
  }
  @DefPut(':id/sign') sign(
    @Param('id') id: string,
    @Body() dto: SignContractDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.sign(user, id, dto);
  }
  @DefPut(':id/terminate') terminate(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.terminate(user, id, dto.note);
  }
  @DefPost(':id/renew') renew(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.renew(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('invoices')
export class AdminInvoiceController {
  constructor(
    private readonly service: InvoiceService,
    private readonly einvoice: EInvoiceService,
  ) {}
  @DefGet('einvoice/config', { summary: 'Đã cấu hình nhà cung cấp hóa đơn điện tử chưa' })
  einvoiceConfig() {
    return this.einvoice.config();
  }
  @DefPost(':id/adjust', { summary: 'Lập đề nghị điều chỉnh hoặc thay thế hóa đơn đã có số' })
  adjust(@Param('id') id: string, @Body() dto: AdjustInvoiceDto, @CurrentUser() user: UserDto) {
    return this.service.adjust(user, id, dto);
  }
  @DefPost(':id/einvoice/publish', { summary: 'Phát hành hóa đơn điện tử và ghi số' }) publish(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.einvoice.publish(user, id);
  }
  @DefPost(':id/einvoice/preview', { summary: 'Bản xem trước (PDF), chưa phát hành' }) preview(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.einvoice.preview(user, id);
  }
  @DefPost(':id/einvoice/file', { summary: 'Tải PDF hóa đơn đã phát hành' }) einvoiceFile(
    @Param('id') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.einvoice.file(user, id);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<InvoiceFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(user, body);
  }
  @DefGet('aging', { summary: 'Tuổi nợ theo khách' }) aging(
    @Query() q: AgingQueryDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.aging(user, q.ownerEmployeeId);
  }
  @DefGet('statement/:customerId', { summary: 'Đối chiếu công nợ' }) statement(
    @Param('customerId') id: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.statement(user, id, from || '2000-01-01', to || '2999-12-31');
  }
  @DefPost('collection-run', { summary: 'Chạy nhắc nợ ngay (bình thường tự chạy 8:05 hằng ngày)' })
  async collectionRun(@CurrentUser() user: UserDto) {
    await this.service.assertAccountantPublic(user);
    return this.service.collectionRun();
  }
  @DefPost('notes') addNote(@Body() dto: CollectionNoteDto, @CurrentUser() user: UserDto) {
    return this.service.addNote(user, dto);
  }
  @DefGet('notes/:customerId') notes(
    @Param('customerId') id: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.customerNotes(user, id);
  }
  @DefPost('from-order/:orderId', { summary: 'Lập đề nghị xuất hóa đơn cho phần đã giao chưa lập' })
  fromOrder(@Param('orderId') id: string, @CurrentUser() user: UserDto) {
    return this.service.requestFromOrder(user, id).then(r => ({
      message: r ? 'Đã lập đề nghị xuất hóa đơn' : 'Không còn phần đã giao chưa lập hóa đơn',
      data: r,
    }));
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(user, id);
  }
  @DefPut(':id/issue', { summary: 'Kế toán ghi số hóa đơn điện tử' }) issue(
    @Param('id') id: string,
    @Body() dto: IssueInvoiceDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.issue(user, id, dto);
  }
  @DefPut(':id/cancel') cancel(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.cancelRequest(user, id, dto.note);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('payments')
export class AdminPaymentController {
  constructor(private readonly service: PaymentService) {}
  @DefPost('') async create(@Body() dto: CreatePaymentDto, @CurrentUser() user: UserDto) {
    await this.service.assertCanRecord(user, dto);
    return this.service.create(user, dto);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<PaymentFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(user, body);
  }
  @DefGet('open-invoices/:customerId') async openInvoices(
    @Param('customerId') id: string,
    @CurrentUser() user: UserDto,
  ) {
    await this.service.assertScope(user, id);
    return this.service.openInvoices(id).then(rows => ({
      data: rows.map(r => ({
        id: r.id,
        code: r.inv.code,
        invoiceNo: r.inv.invoiceNo,
        dueDate: r.dueDate,
        total: r.inv.total,
        outstanding: r.outstanding,
      })),
    }));
  }
  @DefGet('prepaid/:customerId') async prepaid(
    @Param('customerId') id: string,
    @CurrentUser() user: UserDto,
  ) {
    await this.service.assertScope(user, id);
    return this.service.prepaid(id).then(amount => ({ amount }));
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(user, id);
  }
  @DefPost(':id/allocate') async allocate(
    @Param('id') id: string,
    @Body() dto: AllocatePaymentDto,
    @CurrentUser() user: UserDto,
  ) {
    await this.service.assertAccountant(user);
    return this.service.allocateExisting(user, id, dto);
  }
  @DefPut(':id/cancel') async cancel(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    await this.service.assertAccountant(user);
    return this.service.cancel(user, id, dto.note);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('sales-returns')
export class AdminSalesReturnController {
  constructor(private readonly service: SalesReturnService) {}
  @DefPost('') create(@Body() dto: CreateReturnDto, @CurrentUser() user: UserDto) {
    return this.service.create(user, dto);
  }
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<ReturnFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(user, body);
  }
  @DefGet(':id') findOne(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.findOne(user, id);
  }
  @DefPut(':id/approve') approve(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.approve(user, id);
  }
  @DefPut(':id/reject') reject(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.reject(user, id, dto.note);
  }
  @DefPut(':id/receive') receive(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.receive(user, id, dto.note);
  }
  @DefPut(':id/complete') complete(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.complete(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('bank-transactions')
export class AdminBankController {
  constructor(private readonly service: BankService) {}
  @DefPost('pagination') pagination(
    @Body() body: PaginationDto<BankFilterDto>,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.pagination(user, body);
  }
  @DefPost('import', { summary: 'Nhập sao kê .xlsx hoặc .csv' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  import(
    @UploadedFile() file: any,
    @Body('accountNumber') accountNumber: string,
    @Body('bankName') bankName: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.importStatement(user, file, accountNumber, bankName);
  }
  @DefPost(':id/confirm', { summary: 'Xác nhận thành phiếu thu' }) confirm(
    @Param('id') id: string,
    @Body() dto: ConfirmBankTxDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.confirm(user, id, dto);
  }
  @DefPut(':id/ignore') ignore(
    @Param('id') id: string,
    @Body() dto: NoteDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.ignore(user, id, dto.note);
  }
  @DefPut(':id/restore') restore(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.restore(user, id);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('accounting-exports')
export class AdminAccountingExportController {
  constructor(private readonly service: AccountingExportService) {}
  @DefPost('', { summary: 'Xuất bút toán hóa đơn, thu chi trong kỳ (Excel)' }) export(
    @Body() dto: AccountingExportDto,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.export(user, dto.from, dto.to);
  }
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('invoices/qr')
export class AdminPaymentQrController {
  constructor(private readonly service: PaymentQrService) {}
  @DefGet('account', { summary: 'Tài khoản nhận tiền in trên mã VietQR' }) account() {
    return this.service.account().then(data => ({ data }));
  }
  @DefPut('account') save(@Body() dto: QrAccountDto, @CurrentUser() user: UserDto) {
    return this.service.saveAccount(user, dto);
  }
  @DefGet('invoice/:id') invoice(@Param('id') id: string, @CurrentUser() user: UserDto) {
    return this.service.forInvoice(user, id);
  }
  @DefGet('order/:id') order(
    @Param('id') id: string,
    @Query('amount') amount: string,
    @CurrentUser() user: UserDto,
  ) {
    return this.service.forOrder(user, id, Number(amount) || undefined);
  }
}

export const FINANCE_CONTROLLERS = [
  // Đứng trước AdminInvoiceController để "invoices/qr" không bị hiểu là một mã hóa đơn.
  AdminPaymentQrController,
  AdminBankController,
  AdminAccountingExportController,
  AdminContractController,
  AdminInvoiceController,
  AdminPaymentController,
  AdminSalesReturnController,
];
