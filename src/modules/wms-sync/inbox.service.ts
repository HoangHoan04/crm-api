import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { In, LessThanOrEqual } from 'typeorm';
import { SYSTEM_USER_ID } from '~/common/constants';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import {
  InboxEventEntity,
  ProductEntity,
  SalesOrderEntity,
  SalesOrderLineEntity,
  SalesReturnEntity,
  StockAvailabilityEntity,
} from '~/entities';
import { InboxEventRepo } from '~/repositories';
import { MarketplaceService } from '../channel/services/marketplace.service';
import { SalesReturnService } from '../finance/services/sales-return.service';
import { SalesOrderService } from '../sales/services/sales-order.service';
import { MP_PREFIX } from '../wms/services/wms-link.service';
import { backoffSeconds, returnNote, wmsEnabled } from '../wms/wms.rules';
import { WmsEventDto } from './dto';

const WMS_USER = {
  id: SYSTEM_USER_ID,
  name: 'Kho vận',
  code: 'WMS',
  isAdmin: true,
} as unknown as UserDto;
const UUID = /^[0-9a-f-]{36}$/i;

/** Nhận sự kiện từ Kho vận: lưu trước, xử lý sau, nên bên gửi chỉ cần gửi được một lần. */
@Injectable()
export class WmsInboxService {
  private readonly logger = new Logger(WmsInboxService.name);
  private running = false;
  constructor(
    readonly repo: InboxEventRepo,
    private readonly orders: SalesOrderService,
    private readonly returns: SalesReturnService,
    private readonly marketplace: MarketplaceService,
  ) {}

  private get m() {
    return this.repo.manager;
  }

  async receive(dto: WmsEventDto) {
    await this.repo
      .createQueryBuilder()
      .insert()
      .values({
        id: dto.id,
        sequence: String(dto.sequence),
        type: dto.type,
        key: dto.key,
        occurredAt: new Date(dto.occurredAt),
        data: dto.data ?? null,
        createdBy: SYSTEM_USER_ID,
        // Chưa để lượt chạy nền nhặt lên trong lúc đang xử lý ngay bên dưới.
        nextAttemptAt: new Date(Date.now() + 60_000),
      } as any)
      .orIgnore()
      .execute();
    return { status: (await this.run(dto.id)).toUpperCase() };
  }

  async run(id: string): Promise<string> {
    try {
      return await this.process(id);
    } catch (e: any) {
      const row = await this.repo.findOneByOrFail({ id });
      if (row.status !== 'failed') return row.status;
      const attempts = row.attempts + 1;
      if (!(e instanceof BusinessException)) this.logger.warn(`${row.type} ${id}: ${e?.stack}`);
      await this.repo.update(id, {
        attempts,
        lastError: String(e?.message ?? e).slice(0, 1000),
        nextAttemptAt: new Date(Date.now() + backoffSeconds(attempts, 30, 1800) * 1000),
      });
      return 'failed';
    }
  }

  @DefTransaction()
  async process(id: string): Promise<string> {
    const [row]: InboxEventEntity[] = await this.repo.query(
      `SELECT * FROM inbox_events WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (!row) throw new BusinessException('Không có sự kiện này');
    if (row.status !== 'failed') return row.status;
    // Các sự kiện của cùng một đối tượng xử lý lần lượt.
    await this.repo.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [row.key]);
    // Mọi sự kiện đều mang trạng thái mới nhất, nên đã có bản mới hơn thì bỏ bản cũ.
    const [newer] = await this.repo.query(
      `SELECT 1 FROM inbox_events WHERE key = $1 AND split_part(type, '.', 1) = split_part($2, '.', 1)
          AND sequence > $3 AND status = 'done' LIMIT 1`,
      [row.key, row.type, row.sequence],
    );
    const status = !newer && (await this.handle(row)) ? 'done' : 'skipped';
    await this.repo.update(id, {
      status,
      attempts: row.attempts + 1,
      lastError: null,
      doneAt: new Date(),
    });
    return status;
  }

  private handle(e: InboxEventEntity): Promise<boolean> {
    const d = e.data ?? {};
    switch (e.type) {
      case 'product.saved':
        return this.product(d, new Date(e.occurredAt));
      case 'stock.available_changed':
        return this.stock(d);
      case 'reservation.changed':
        return this.reservation(d);
      case 'goods_issue.posted':
      case 'goods_issue.reversed':
        // Đơn quầy và đơn sàn đã có trạng thái giao riêng.
        return UUID.test(d.orderId) ? this.issue(d) : Promise.resolve(false);
      case 'return_receipt.posted':
        return this.returned(d);
      default:
        throw new BusinessException(`CRM chưa biết loại sự kiện ${e.type}`);
    }
  }

  /** Khớp theo mã Kho vận, chưa có thì theo mã hàng (hàng nhập tay trước khi nối). */
  private async product(d: any, at: Date) {
    const repo = this.m.getRepository(ProductEntity);
    const same = await repo
      .createQueryBuilder('p')
      .where('p."isDeleted" = false AND upper(p.code) = upper(:c)', { c: d.code })
      .getOne();
    const linked = await repo.findOne({ where: { wmsItemId: d.itemId, isDeleted: false } });
    if (same && linked && same.id !== linked.id)
      throw new BusinessException(`Mã hàng ${d.code} đang dùng cho một hàng khác ở CRM`);
    if (same?.wmsItemId && same.wmsItemId !== d.itemId)
      throw new BusinessException(`Mã hàng ${d.code} đã nối với một hàng khác ở Kho vận`);
    const old = linked ?? same;
    const data = {
      code: d.code,
      name: d.name,
      uomCode: d.uomName || d.uomCode,
      isService: !!d.isService,
      isActive: d.isActive !== false,
      wmsItemId: d.itemId,
      sourceUpdatedAt: at,
    };
    if (old) await repo.update(old.id!, { ...data, updatedBy: SYSTEM_USER_ID });
    else if (data.isActive) await repo.insert({ ...data, createdBy: SYSTEM_USER_ID } as any);
    else return false;
    return true;
  }

  private async stock(d: any) {
    const p = await this.m.findOne(ProductEntity, {
      where: { wmsItemId: d.itemId, isDeleted: false },
    });
    if (!p) throw new BusinessException('Chưa nhận hàng này từ Kho vận, sẽ thử lại');
    const list: { code: string; name: string; available: number }[] = d.warehouses ?? [];
    await this.m.query(
      `DELETE FROM stock_availability WHERE "productId" = $1 AND NOT ("warehouseCode" = ANY($2::text[]))`,
      [p.id, list.map(w => w.code)],
    );
    for (const w of list)
      // updatedDate chỉ đổi khi số đổi, để biết mặt hàng nào cần đẩy lại lên sàn.
      await this.m.query(
        `INSERT INTO ${this.m.getRepository(StockAvailabilityEntity).metadata.tableName}
           ("productId", "warehouseCode", "warehouseName", available, "createdBy") VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT ("productId", "warehouseCode") DO UPDATE SET "warehouseName" = excluded."warehouseName",
           available = excluded.available, "updatedDate" = CASE WHEN stock_availability.available = excluded.available
             THEN stock_availability."updatedDate" ELSE now() END`,
        [p.id, w.code, w.name, w.available, SYSTEM_USER_ID],
      );
    return true;
  }

  private async reservation(d: any) {
    if (!UUID.test(d.orderId)) return false;
    const o = await this.m.findOne(SalesOrderEntity, { where: { id: d.orderId } });
    if (!o) throw new BusinessException('Không có đơn hàng này');
    await this.m.update(SalesOrderEntity, o.id!, { wmsNo: d.wmsNo });
    for (const l of d.lines ?? [])
      await this.m.update(
        SalesOrderLineEntity,
        { id: l.lineId, salesOrderId: o.id },
        { reservedQty: l.reserved, shortageQty: l.shortage },
      );
    return true;
  }

  private async issue(d: any) {
    await this.orders.syncFromWms(WMS_USER, d);
    return true;
  }

  private async returned(d: any) {
    const id = String(d.returnId ?? '');
    if (!d.received) return false;
    const note = returnNote(d);
    if (id.startsWith(MP_PREFIX))
      return this.marketplace.returnedByWms(WMS_USER, id.slice(MP_PREFIX.length), note);
    if (!UUID.test(id)) return false;
    const r = await this.m.findOne(SalesReturnEntity, { where: { id } });
    if (!r) throw new BusinessException('Không có phiếu trả này');
    if (r.status === 'approved') await this.returns.receive(WMS_USER, id, note.slice(0, 500));
    else if (['received', 'completed'].includes(r.status))
      await this.m.update(SalesReturnEntity, id, { qualityNote: note.slice(0, 500) });
    else return false;
    return true;
  }

  // ---------- Chạy lại ----------

  @Cron('*/15 * * * * *')
  async tick() {
    if (this.running || !wmsEnabled()) return;
    this.running = true;
    try {
      const rows = await this.repo.find({
        where: { status: 'failed', nextAttemptAt: LessThanOrEqual(new Date()) },
        order: { sequence: 'ASC' },
        select: { id: true },
        take: 200,
      });
      for (const r of rows) await this.run(r.id!);
    } catch (e: any) {
      this.logger.warn(`Xử lý sự kiện từ Kho vận: ${e?.message}`);
    } finally {
      this.running = false;
    }
  }

  async retry(ids?: string[]) {
    const rows = await this.repo.find({
      where: { status: 'failed', ...(ids?.length ? { id: In(ids) } : {}) },
      order: { sequence: 'ASC' },
      select: { id: true },
      take: 1000,
    });
    let done = 0;
    for (const r of rows) if ((await this.run(r.id!)) !== 'failed') done++;
    return { total: rows.length, done };
  }

  async skip(ids: string[]) {
    const r = await this.repo.update(
      { id: In(ids), status: 'failed' },
      { status: 'skipped', doneAt: new Date() },
    );
    return r.affected ?? 0;
  }
}
