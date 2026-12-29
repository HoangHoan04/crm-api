import { Body, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Request } from 'express';
import { DefController, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto } from '~/dto';
import { InboxEventRepo, OutboxEventRepo } from '~/repositories';
import { WmsLinkService } from '../wms/services/wms-link.service';
import { verifyEvent } from '../wms/wms.rules';
import { WmsEventDto, WmsEventFilterDto, WmsEventIdsDto } from './dto';
import { WmsInboxService } from './inbox.service';
import { WmsOutboxService } from './outbox.service';

/** Cổng nhận sự kiện từ Kho vận. Chữ ký thay cho đăng nhập; chưa đặt WMS_SECRET thì đóng hẳn. */
@SkipThrottle({ short: true, long: true })
@DefController('integration')
export class WmsPublicController {
  constructor(private readonly inbox: WmsInboxService) {}

  @DefPost('events') receive(@Req() req: Request, @Body() dto: WmsEventDto) {
    if (!verifyEvent(req.headers, (req as any).rawBody)) throw new UnauthorizedException();
    return this.inbox.receive(dto);
  }
}

async function eventPage(
  repo: InboxEventRepo | OutboxEventRepo,
  body: PaginationDto<WmsEventFilterDto>,
) {
  const { skip = 0, take = 20, where = {} as WmsEventFilterDto } = body;
  const qb = (repo as OutboxEventRepo).createQueryBuilder('e');
  if (where.status) qb.andWhere('e.status = :s', { s: where.status });
  if (where.type) qb.andWhere('e.type = :t', { t: where.type });
  if (where.keyword)
    qb.andWhere(`(e.key ILIKE :kw OR e.data::text ILIKE :kw)`, { kw: `%${where.keyword}%` });
  const [data, total] = await qb
    .orderBy('e.createdDate', 'DESC')
    .addOrderBy('e.sequence', 'DESC')
    .skip(skip)
    .take(take)
    .getManyAndCount();
  return { data, total };
}

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('wms')
export class AdminWmsController {
  constructor(
    private readonly link: WmsLinkService,
    private readonly inbox: WmsInboxService,
    private readonly outbox: WmsOutboxService,
  ) {}

  @DefGet('status', { summary: 'Tình trạng nối Kho vận' }) async status() {
    const [r] = await this.outbox.repo.query(
      `SELECT (SELECT COUNT(*)::int FROM outbox_events WHERE status = 'waiting') AS waiting,
              (SELECT COUNT(*)::int FROM outbox_events WHERE status = 'waiting' AND attempts > 0) AS "sendFailed",
              (SELECT COUNT(*)::int FROM inbox_events WHERE status = 'failed') AS "receiveFailed",
              (SELECT MAX("doneAt") FROM outbox_events WHERE status = 'done') AS "lastSentAt",
              (SELECT MAX("createdDate") FROM inbox_events) AS "lastReceivedAt",
              (SELECT COUNT(*)::int FROM products WHERE "isDeleted" = false AND "isActive" = true AND "wmsItemId" IS NULL) AS "unlinkedProducts"`,
    );
    return { data: { enabled: this.link.enabled, url: process.env.WMS_API_URL || null, ...r } };
  }

  @DefPost('inbox/pagination') inboxPage(@Body() body: PaginationDto<WmsEventFilterDto>) {
    return eventPage(this.inbox.repo, body);
  }
  @DefPost('outbox/pagination') outboxPage(@Body() body: PaginationDto<WmsEventFilterDto>) {
    return eventPage(this.outbox.repo, body);
  }
  @DefPost('inbox/retry') async retryInbox(@Body() dto: WmsEventIdsDto) {
    const r = await this.inbox.retry(dto.ids);
    return { message: `Đã xử lý ${r.done}/${r.total} sự kiện`, data: r };
  }
  @DefPost('inbox/skip', { summary: 'Bỏ qua sự kiện không cần xử lý nữa' }) async skipInbox(
    @Body() dto: WmsEventIdsDto,
  ) {
    return { message: `Đã bỏ qua ${dto.ids?.length ? await this.inbox.skip(dto.ids) : 0} sự kiện` };
  }
  @DefPost('outbox/retry') async retryOutbox(@Body() dto: WmsEventIdsDto) {
    return { message: `Sẽ gửi lại ${await this.outbox.retry(dto.ids)} sự kiện ngay` };
  }
  @DefPost('sync-customers', { summary: 'Gửi toàn bộ khách đang dùng sang Kho vận' })
  async syncCustomers() {
    return { message: `Đã xếp hàng gửi ${await this.link.customerSaved()} khách hàng` };
  }
}
