import { Injectable } from '@nestjs/common';
import { buildXlsx } from '~/common/helpers/xlsx.helper';
import { UserDto } from '~/dto';
import { InvoiceRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { invoiceJournal, JournalLine, paymentJournal } from '../accounting.rules';
import { FinanceBase } from './finance-base';
import { InvoiceService } from './invoice.service';

/** Xuất hóa đơn, hóa đơn giảm, phiếu thu chi trong kỳ thành bảng bút toán để nhập vào phần mềm kế toán. */
@Injectable()
export class AccountingExportService extends FinanceBase {
  constructor(
    private readonly repo: InvoiceRepo,
    private readonly invoices: InvoiceService,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
  ) {
    super(i18n, actionLog);
  }

  async export(user: UserDto, from: string, to: string) {
    await this.invoices.assertAccountantPublic(user);
    const cols = `c.code AS "customerCode", c.name AS "customerName", c."taxCode"`;
    const invoices: any[] = await this.repo.query(
      `SELECT i.code, i.kind, i."adjustmentType", i."invoiceNo", i."invoiceSymbol", to_char(i."invoiceDate", 'YYYY-MM-DD') AS date, i.subtotal, i."taxAmount", ${cols}
         FROM invoices i JOIN customers c ON c.id = i."customerId"
        WHERE i."isDeleted" = false AND i.status IN ('issued','partially_paid','paid') AND i."invoiceDate" BETWEEN $1 AND $2`,
      [from, to],
    );
    const payments: any[] = await this.repo.query(
      `SELECT p.code, p.kind, p.method, p.amount, p.reference, to_char(p."receivedDate", 'YYYY-MM-DD') AS date, ${cols}
         FROM payments p JOIN customers c ON c.id = p."customerId"
        WHERE p."isDeleted" = false AND p.status = 'posted' AND p."receivedDate" BETWEEN $1 AND $2`,
      [from, to],
    );
    const lines = (doc: any, js: JournalLine[]) =>
      js.map(j => ({ ...doc, ...j, note: `${j.note} - ${doc.customerName}` }));
    const rows = [
      ...invoices.flatMap(i => lines(i, invoiceJournal(i))),
      ...payments.flatMap(p => lines(p, paymentJournal(p))),
    ].sort((a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
    await this.log(
      user,
      'AccountingExport',
      user.id,
      `Xuất bút toán ${from} đến ${to}: ${rows.length} dòng`,
    );
    const content = await buildXlsx(
      'Bút toán',
      [
        { header: 'Ngày chứng từ', key: 'date', type: 'date', width: 14 },
        { header: 'Số chứng từ', key: 'code', width: 18 },
        { header: 'Diễn giải', key: 'note', width: 48 },
        { header: 'TK Nợ', key: 'debit', width: 10 },
        { header: 'TK Có', key: 'credit', width: 10 },
        { header: 'Số tiền', key: 'amount', type: 'money', width: 18 },
        { header: 'Mã khách', key: 'customerCode', width: 16 },
        { header: 'Tên khách', key: 'customerName', width: 34 },
        { header: 'Mã số thuế', key: 'taxCode', width: 16 },
        { header: 'Ký hiệu hóa đơn', key: 'invoiceSymbol', width: 16 },
        { header: 'Số hóa đơn', key: 'invoiceNo', width: 14 },
        { header: 'Số tham chiếu ngân hàng', key: 'reference', width: 24 },
      ],
      rows,
    );
    return {
      data: {
        filename: `but-toan-${from}-${to}.xlsx`,
        rows: rows.length,
        encoding: 'base64',
        content,
      },
    };
  }
}
