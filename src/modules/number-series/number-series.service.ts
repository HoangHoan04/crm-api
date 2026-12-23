import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { SYSTEM_USER_ID } from '~/common/constants';
import { NumberSeriesRepo } from '~/repositories';

import { DocType, DOC_PREFIX, formatNumber, periodKeyOf } from './number-series.rules';

export * from './number-series.rules';

@Injectable()
export class NumberSeriesService {
  constructor(private readonly repo: NumberSeriesRepo) {}

  /**
   * Lấy số kế tiếp. Khóa dòng bằng SELECT ... FOR UPDATE nên hai yêu cầu đồng thời
   * không nhận cùng một số. Gọi bên trong giao dịch của nghiệp vụ để số không bị nhảy khi lỗi.
   */
  async next(docType: DocType, date = new Date()): Promise<string> {
    const periodKey = periodKeyOf(date);
    const prefix = DOC_PREFIX[docType];
    await this.repo.query(
      `INSERT INTO "number_series" ("id","createdBy","docType","prefix","periodKey","nextNumber","padding")
       VALUES ($1,$2,$3,$4,$5,1,5)
       ON CONFLICT DO NOTHING`,
      [uuidv4(), SYSTEM_USER_ID, docType, prefix, periodKey],
    );
    const rows = await this.repo.query(
      `SELECT "id","prefix","nextNumber","padding" FROM "number_series"
       WHERE "docType" = $1 AND "periodKey" = $2 AND "isDeleted" = false
       FOR UPDATE`,
      [docType, periodKey],
    );
    const row = rows[0];
    await this.repo.query(
      `UPDATE "number_series" SET "nextNumber" = "nextNumber" + 1, "version" = "version" + 1,
       "updatedDate" = now() WHERE "id" = $1`,
      [row.id],
    );
    return formatNumber(row.prefix, periodKey, row.nextNumber, row.padding);
  }
}
