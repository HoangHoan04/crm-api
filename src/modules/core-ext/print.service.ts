import { Injectable, NotFoundException } from '@nestjs/common';
import { inScope } from '~/common/helpers/scope.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { CustomerRepo } from '~/repositories';
import { CoreClientService, CoreError } from '../core-link/core-client.service';

const DOCS = {
  quotation: {
    template: 'crm.quotation',
    head: 'quotations',
    lines: 'quotation_lines',
    fk: 'quotationId',
    date: 'quoteDate',
  },
  order: {
    template: 'crm.order',
    head: 'sales_orders',
    lines: 'sales_order_lines',
    fk: 'salesOrderId',
    date: 'orderDate',
  },
} as const;

/** Dựng bản in theo mẫu quản trị viên sửa ở Core (mục 13 giao ước). */
@Injectable()
export class PrintService {
  constructor(
    private readonly customers: CustomerRepo,
    private readonly core: CoreClientService,
  ) {}

  async render(user: UserDto, kind: keyof typeof DOCS, id: string) {
    if (!this.core.enabled) throw new BusinessException('CRM chưa nối với Core nên chưa có mẫu in');
    const d = DOCS[kind];
    const [h] = await this.customers.query(
      `SELECT h.*, h."${d.date}"::text AS "docDate", c.name AS "cName", c."taxCode" AS "cTax", c.address AS "cAddress", c.phone AS "cPhone",
              e."fullName" AS "sName", e.phone AS "sPhone"
         FROM ${d.head} h JOIN customers c ON c.id = h."customerId" LEFT JOIN employees e ON e.id = h."ownerEmployeeId"
        WHERE h.id = $1 AND h."isDeleted" = false`,
      [id],
    );
    if (!h || !(await inScope(this.customers.manager, user, h.ownerEmployeeId)))
      throw new NotFoundException('Không tìm thấy chứng từ');
    const lines = await this.customers.query(
      `SELECT * FROM ${d.lines} WHERE "${d.fk}" = $1 AND "isDeleted" = false ORDER BY "lineNo"`,
      [id],
    );
    const data = {
      code: h.code,
      date: h.docDate,
      validUntil: h.validUntil ?? null,
      customer: { name: h.cName, taxCode: h.cTax, address: h.cAddress, phone: h.cPhone },
      seller: { name: h.sName, phone: h.sPhone },
      shipTo: h.shipToAddress ?? null,
      items: lines.map((l: any) => ({
        description: l.description,
        uom: l.uomCode,
        qty: Number(l.qty),
        // Dòng báo giá không có cột đơn giá sau giảm như dòng đơn hàng.
        unitPrice: Number(l.unitPrice ?? Math.round((l.netAmount / l.qty) * 100) / 100),
        taxRate: Number(l.taxRate),
        netAmount: Number(l.netAmount),
      })),
      netAmount: Number(h.netAmount),
      taxAmount: Number(h.taxAmount),
      total: Number(h.grandTotal),
      note: h.note,
      terms: h.terms ?? null,
    };
    try {
      return {
        data: await this.core.call('POST', '/module/print', { template: d.template, data }),
      };
    } catch (e) {
      throw new BusinessException(
        e instanceof CoreError ? e.message : 'Không kết nối được Core, vui lòng thử lại',
      );
    }
  }
}
