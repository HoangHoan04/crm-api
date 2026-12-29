import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { In, LessThanOrEqual } from 'typeorm';
import { OutboxEventEntity } from '~/entities';
import { OutboxEventRepo } from '~/repositories';
import { backoffSeconds, signEvent, wmsEnabled } from '../wms/wms.rules';

const BATCH = 100;
/** Khóa cấp phiên của PostgreSQL: nhiều máy chủ CRM thì mỗi lúc chỉ một máy gửi, để giữ thứ tự. */
const LOCK = 7_310_046;

@Injectable()
export class WmsOutboxService {
  private readonly logger = new Logger(WmsOutboxService.name);
  private running = false;
  constructor(readonly repo: OutboxEventRepo) {}

  @Cron('*/5 * * * * *')
  async tick() {
    if (this.running || !wmsEnabled()) return;
    this.running = true;
    try {
      await this.flush();
    } catch (e: any) {
      this.logger.warn(`Gửi sự kiện sang Kho vận: ${e?.message}`);
    } finally {
      this.running = false;
    }
  }

  private async flush() {
    const lock = this.repo.manager.connection.createQueryRunner();
    try {
      const [{ ok }] = await lock.query(`SELECT pg_try_advisory_lock($1) AS ok`, [LOCK]);
      if (!ok) return;
      try {
        for (;;) {
          const rows = await this.repo.find({
            where: { status: 'waiting', nextAttemptAt: LessThanOrEqual(new Date()) },
            order: { sequence: 'ASC' },
            take: BATCH,
          });
          for (const row of rows) if (!(await this.send(row))) return;
          if (rows.length < BATCH) return;
        }
      } finally {
        await lock.query(`SELECT pg_advisory_unlock($1)`, [LOCK]);
      }
    } finally {
      await lock.release();
    }
  }

  /** Trả về false khi nên dừng cả lượt: Kho vận không trả lời, từ chối chữ ký hoặc bảo gửi chậm lại. */
  private async send(e: OutboxEventEntity): Promise<boolean> {
    const body = JSON.stringify({
      id: e.id,
      type: e.type,
      key: e.key,
      sequence: Number(e.sequence),
      occurredAt: e.createdDate.toISOString(),
      data: e.data,
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const attempts = e.attempts + 1;
    let error: string;
    let stop = true;
    try {
      const res = await fetch(
        `${process.env.WMS_API_URL!.trim().replace(/\/+$/, '')}/integration/events`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-event-timestamp': ts,
            'x-event-signature': signEvent(process.env.WMS_SECRET!, ts, body),
          },
          body,
          signal: AbortSignal.timeout(20_000),
        },
      );
      if (res.ok) {
        await res.body?.cancel();
        await this.repo.update(e.id!, {
          status: 'done',
          attempts,
          doneAt: new Date(),
          lastError: null,
        });
        return true;
      }
      const text = (await res.text()).slice(0, 300);
      error =
        res.status === 401
          ? 'Kho vận từ chối chữ ký. Kiểm tra WMS_SECRET và giờ máy chủ.'
          : `Kho vận trả về ${res.status}. ${text}`;
      stop = res.status >= 500 || [401, 404, 429].includes(res.status);
    } catch (x: any) {
      error = `Không gọi được Kho vận: ${x?.cause?.message ?? x?.message ?? x}`;
    }
    await this.repo.update(e.id!, {
      attempts,
      lastError: error.slice(0, 1000),
      nextAttemptAt: new Date(Date.now() + backoffSeconds(attempts, 10, 600) * 1000),
    });
    return !stop;
  }

  async retry(ids?: string[]) {
    const r = await this.repo.update(
      { status: 'waiting', ...(ids?.length ? { id: In(ids) } : {}) },
      { nextAttemptAt: new Date() },
    );
    return r.affected ?? 0;
  }
}
