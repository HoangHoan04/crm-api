import { Injectable } from '@nestjs/common';
import { SYSTEM_USER_ID } from '~/common/constants';
import {
  MarketplaceOrderEntity,
  PosSaleEntity,
  SalesOrderEntity,
  SalesReturnEntity,
} from '~/entities';
import { OutboxEventRepo } from '~/repositories';
import { wmsEnabled } from '../wms.rules';

/** Mã đơn sàn khi gửi sang Kho vận có tiền tố này. */
export const MP_PREFIX = 'mkt:';
const POS_PREFIX = 'pos:';

const CUSTOMER_JSON = `json_build_object('id', c.id, 'code', c.code, 'name', c.name, 'phone', c.phone, 'email', c.email,
  'address', c.address, 'taxCode', c."taxCode", 'isActive', c."isActive" AND NOT c."isDeleted")`;

/**
 * Ghi sự kiện gửi sang Kho vận, trong cùng giao dịch với nghiệp vụ.
 * Mọi hàm bỏ qua khi chưa nối Kho vận, nên nơi gọi không cần kiểm tra.
 */
@Injectable()
export class WmsLinkService {
  constructor(private readonly outbox: OutboxEventRepo) {}

  get enabled() {
    return wmsEnabled();
  }

  private get m() {
    return this.outbox.manager;
  }

  private async emit(type: string, key: string, data: any) {
    await this.outbox.insert({ type, key, data, createdBy: SYSTEM_USER_ID } as any);
  }

  // ---------- Khách hàng ----------

  /** Không truyền mã thì gửi mọi khách đang dùng (lần nối đầu tiên). Trả về số khách đã xếp hàng. */
  async customerSaved(ids?: string[]): Promise<number> {
    if (!this.enabled || ids?.length === 0) return 0;
    const rows = await this.m.query(
      `INSERT INTO outbox_events (type, key, data, "createdBy")
       SELECT 'customer.saved', c.id::text, ${CUSTOMER_JSON}, $1 FROM customers c
        WHERE ${ids ? 'c.id = ANY($2::uuid[])' : 'c."isDeleted" = false AND c."isActive" = true'} RETURNING id`,
      ids ? [SYSTEM_USER_ID, ids] : [SYSTEM_USER_ID],
    );
    return rows.length;
  }

  private async customer(id: string) {
    const [r] = await this.m.query(
      `SELECT ${CUSTOMER_JSON} AS c FROM customers c WHERE c.id = $1`,
      [id],
    );
    return r?.c ?? null;
  }

  // ---------- Đơn hàng ----------

  /** Đơn chỉ có dịch vụ thì không gửi, ghi nhận giao bằng tay như cũ. */
  async orderConfirmed(orderId: string) {
    if (!this.enabled) return;
    const o = await this.m.findOneOrFail(SalesOrderEntity, {
      where: { id: orderId },
      relations: { lines: { product: true }, contact: true, paymentTerm: true },
    });
    const lines = o.lines!.filter(l => !l.isDeleted && !l.product!.isService);
    if (!lines.length) return;
    await this.emit('sales_order.confirmed', o.id!, {
      code: o.code,
      customer: await this.customer(o.customerId),
      deliverOn: o.expectedDeliveryDate ?? null,
      receiverName: o.contact?.fullName ?? null,
      receiverPhone: o.contact?.phone ?? null,
      address: o.shipToAddress ?? null,
      codAmount: await this.codOf(o),
      allowPartial: true,
      note: o.note ?? null,
      lines: lines
        .sort((a, b) => a.lineNo - b.lineNo)
        .map(l => ({
          lineId: l.id,
          itemId: l.product!.wmsItemId ?? null,
          productCode: l.product!.code,
          uomCode: l.uomCode,
          qty: Number(l.qty),
        })),
    });
    await this.m.update(SalesOrderEntity, orderId, { wmsSentAt: new Date() });
  }

  /** Điều khoản trả ngay khi giao thì giao hàng thu hộ phần chưa trả. */
  private async codOf(o: SalesOrderEntity) {
    if (o.paymentTerm?.dueBasis !== 'delivery_date' || Number(o.paymentTerm.creditDays) > 0)
      return 0;
    const [r] = await this.m.query(
      `SELECT COALESCE(SUM(amount), 0) AS paid FROM payments
        WHERE "salesOrderId" = $1 AND kind = 'receipt' AND status = 'posted' AND "isDeleted" = false`,
      [o.id],
    );
    return Math.max(0, Number(o.grandTotal) - Number(r.paid));
  }

  async orderClosed(o: Pick<SalesOrderEntity, 'id' | 'wmsSentAt'>, reason: string) {
    if (this.enabled && o.wmsSentAt) await this.emit('sales_order.closed', o.id!, { reason });
  }

  // ---------- Trả hàng ----------

  async returnApproved(id: string) {
    if (!this.enabled) return;
    const r = await this.m.findOneOrFail(SalesReturnEntity, {
      where: { id },
      relations: { lines: { product: true }, salesOrder: true },
    });
    const lines = r.lines!.filter(l => !l.isDeleted && !l.product!.isService);
    if (!r.salesOrder?.wmsSentAt || !lines.length) return;
    await this.emit('sales_return.approved', id, {
      code: r.code,
      orderKey: r.salesOrderId,
      reason: r.reason,
      lines: lines.map(l => ({ orderLineId: l.salesOrderLineId, qty: Number(l.qty) })),
    });
  }

  async returnCancelled(id: string) {
    if (
      this.enabled &&
      (await this.outbox.count({ where: { type: 'sales_return.approved', key: id } }))
    )
      await this.emit('sales_return.cancelled', id, {});
  }

  // ---------- Bán tại quầy ----------

  private sale(id: string) {
    return this.m.findOneOrFail(PosSaleEntity, {
      where: { id },
      relations: { lines: { product: true }, shift: { posProfile: true } },
    });
  }

  /** `key` khác mã hóa đơn khi hủy phiếu trả: hàng quay lại tay khách, coi như một lần bán mới. */
  private async posOut(s: PosSaleEntity, key: string) {
    const lines = s.lines!.filter(l => !l.product!.isService);
    if (!lines.length) return;
    await this.emit('pos_sale.completed', key, {
      code: s.code,
      warehouseCode: s.shift?.posProfile?.warehouseCode?.trim() || null,
      customer: await this.customer(s.customerId),
      receiverPhone: s.customerPhone ?? null,
      codAmount: 0,
      allowPartial: false,
      note: null,
      lines: lines.map(l => ({
        lineId: l.id,
        itemId: l.product!.wmsItemId ?? null,
        productCode: l.product!.code,
        uomCode: l.product!.uomCode,
        qty: Math.abs(Number(l.qty)),
      })),
    });
  }

  private async posBack(
    key: string,
    code: string,
    originalId: string,
    reason: string,
    lines: any[],
  ) {
    // Hóa đơn bán trước lúc nối Kho vận thì Kho vận không có đơn gốc để nhận trả.
    if (
      !lines.length ||
      !(await this.outbox.count({ where: { type: 'pos_sale.completed', key: originalId } }))
    )
      return;
    await this.emit('pos_sale.returned', key, {
      code,
      orderKey: POS_PREFIX + originalId,
      reason,
      lines,
    });
  }

  async posSold(id: string) {
    if (this.enabled) await this.posOut(await this.sale(id), id);
  }

  async posReturned(id: string, reason: string) {
    if (!this.enabled) return;
    const s = await this.sale(id);
    await this.posBack(
      id,
      s.code,
      s.returnOfId!,
      reason,
      s
        .lines!.filter(l => !l.product!.isService)
        .map(l => ({ orderLineId: l.returnOfLineId, qty: Math.abs(Number(l.qty)) })),
    );
  }

  /** Hủy hóa đơn bán thì hàng về kho; hủy phiếu trả thì hàng ra lại. */
  async posCancelled(id: string, reason: string) {
    if (!this.enabled) return;
    const s = await this.sale(id);
    if (s.saleType === 'sale')
      await this.posBack(
        `${id}-huy`,
        s.code,
        id,
        `Hủy hóa đơn: ${reason}`,
        s
          .lines!.filter(l => !l.product!.isService)
          .map(l => ({ orderLineId: l.id, qty: Number(l.qty) })),
      );
    else if (await this.outbox.count({ where: { type: 'pos_sale.returned', key: id } }))
      await this.posOut(s, `${id}-huy`);
  }

  // ---------- Đơn sàn ----------

  /** Gọi sau mỗi lần đơn sàn đổi; tự biết đã gửi gì, nên gọi thừa không sao. */
  async marketplaceChanged(id: string) {
    if (!this.enabled) return;
    const o = await this.m.findOneOrFail(MarketplaceOrderEntity, {
      where: { id },
      relations: { lines: { product: true }, shop: true },
    });
    const key = MP_PREFIX + id;
    const lines = o.lines!.filter(l => !l.isDeleted && l.product && !l.product.isService);
    if (!o.wmsSentAt) {
      // Đơn đã giao xong từ trước khi nối thì không trừ kho lại.
      if (o.needsMapping || !['new', 'ready_to_ship'].includes(o.status) || !lines.length) return;
      await this.emit('sales_order.confirmed', key, {
        code: o.platformOrderNo,
        customer: await this.customer(o.customerId),
        receiverName: o.buyerName ?? null,
        codAmount: 0,
        allowPartial: false,
        note: `Đơn sàn ${o.shop!.name}`,
        lines: lines.map(l => ({
          lineId: l.id,
          itemId: l.product!.wmsItemId ?? null,
          productCode: l.product!.code,
          uomCode: l.product!.uomCode,
          qty: Number(l.baseQty),
        })),
      });
      await this.m.update(MarketplaceOrderEntity, id, { wmsSentAt: new Date() });
      return;
    }
    const once = async (type: string, data: any) => {
      if (!(await this.outbox.count({ where: { type, key } }))) await this.emit(type, key, data);
    };
    if (o.status === 'cancelled') await once('sales_order.closed', { reason: 'Sàn báo hủy đơn' });
    if (['returning', 'failed_delivery'].includes(o.status))
      await once('sales_return.approved', {
        code: o.platformOrderNo,
        orderKey: key,
        reason: o.status === 'returning' ? 'Khách trên sàn trả hàng' : 'Giao không thành công',
        lines: lines.map(l => ({ orderLineId: l.id, qty: Number(l.baseQty) })),
      });
  }

  // ---------- Tồn bán được ----------

  /** Tổng tồn bán được của mọi kho; hàng Kho vận chưa báo tồn thì không có trong kết quả. */
  async available(productIds?: string[]): Promise<Map<string, number>> {
    if (!this.enabled || productIds?.length === 0) return new Map();
    const rows: { productId: string; q: string }[] = await this.m.query(
      `SELECT "productId", SUM(available) AS q FROM stock_availability ${productIds ? 'WHERE "productId" = ANY($1::uuid[])' : ''} GROUP BY "productId"`,
      productIds ? [productIds] : [],
    );
    return new Map(rows.map(r => [r.productId, Number(r.q)]));
  }

  async stockOf(productId: string) {
    return this.m.query(
      `SELECT "warehouseCode", "warehouseName", available::float8 AS available, "updatedDate" FROM stock_availability WHERE "productId" = $1 ORDER BY "warehouseCode"`,
      [productId],
    );
  }
}
