import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dữ liệu danh mục mặc định cho CRM-04.
 * Người tạo là SYSTEM_USER_ID. Mã cố định để migration chạy lại không tạo trùng.
 */
const SYSTEM = '00000000-0000-0000-0000-000000000000';

const SALES_STAGES: [string, string, number, string, number, string][] = [
  // code, name, order, type, probability, entryCriteria
  ['PROSPECT', 'Tiếp cận', 1, 'open', 10, 'Đã xác định người liên hệ và nhu cầu sơ bộ'],
  [
    'QUALIFY',
    'Xác định nhu cầu',
    2,
    'open',
    25,
    'Đã rõ ngân sách, người quyết định, nhu cầu, thời điểm',
  ],
  ['PROPOSAL', 'Đề xuất giải pháp', 3, 'open', 50, 'Đã gửi đề xuất hoặc demo'],
  ['QUOTE', 'Báo giá', 4, 'open', 70, 'Đã gửi báo giá chính thức'],
  ['NEGOTIATE', 'Thương lượng', 5, 'open', 90, 'Khách đồng ý về giải pháp, đang chốt điều khoản'],
  ['WON', 'Thắng', 6, 'won', 100, 'Khách xác nhận mua'],
  ['LOST', 'Thua', 7, 'lost', 0, 'Khách từ chối hoặc chọn đối thủ'],
];

const LEAD_SOURCES: [string, string, string][] = [
  ['WEB', 'Website / form đăng ký', 'web'],
  ['SOCIAL', 'Mạng xã hội', 'social'],
  ['HOTLINE', 'Gọi đến hotline', 'phone'],
  ['EVENT', 'Sự kiện, hội thảo', 'event'],
  ['REFERRAL', 'Giới thiệu', 'referral'],
  ['MARKETPLACE', 'Sàn thương mại điện tử', 'marketplace'],
  ['OTHER', 'Khác', 'other'],
];

const REASONS: [string, string, string][] = [
  ['lead_disqualify', 'NO_NEED', 'Không có nhu cầu'],
  ['lead_disqualify', 'NO_BUDGET', 'Không có ngân sách'],
  ['lead_disqualify', 'WRONG_INFO', 'Thông tin liên hệ sai'],
  ['lead_disqualify', 'DUPLICATE', 'Trùng với hồ sơ đã có'],
  ['lead_disqualify', 'COMPETITOR', 'Là đối thủ cạnh tranh'],
  ['opportunity_lost', 'PRICE', 'Giá cao'],
  ['opportunity_lost', 'COMPETITOR', 'Chọn đối thủ'],
  ['opportunity_lost', 'NO_DECISION', 'Khách không ra quyết định'],
  ['opportunity_lost', 'FEATURE_GAP', 'Sản phẩm không đáp ứng'],
  ['opportunity_lost', 'TIMING', 'Chưa đến thời điểm'],
];

export class SeedCrmMasterData1797991500000 implements MigrationInterface {
  name = 'SeedCrmMasterData1797991500000';

  public async up(q: QueryRunner): Promise<void> {
    for (const [code, name, order, type, prob, criteria] of SALES_STAGES) {
      await q.query(
        `INSERT INTO "sales_stages" ("createdBy","code","name","stageOrder","stageType","probability","entryCriteria")
         SELECT $1::uuid,$2::varchar,$3::varchar,$4::int,$5::varchar,$6::numeric,$7::varchar
         WHERE NOT EXISTS (SELECT 1 FROM "sales_stages" WHERE "code" = $2 AND "isDeleted" = false)`,
        [SYSTEM, code, name, order, type, prob, criteria],
      );
    }
    for (const [code, name, channel] of LEAD_SOURCES) {
      await q.query(
        `INSERT INTO "lead_sources" ("createdBy","code","name","channel")
         SELECT $1::uuid,$2::varchar,$3::varchar,$4::varchar
         WHERE NOT EXISTS (SELECT 1 FROM "lead_sources" WHERE "code" = $2 AND "isDeleted" = false)`,
        [SYSTEM, code, name, channel],
      );
    }
    for (const [appliesTo, code, name] of REASONS) {
      await q.query(
        `INSERT INTO "reason_codes" ("createdBy","appliesTo","code","name")
         SELECT $1::uuid,$2::varchar,$3::varchar,$4::varchar
         WHERE NOT EXISTS (SELECT 1 FROM "reason_codes" WHERE "appliesTo" = $2 AND "code" = $3 AND "isDeleted" = false)`,
        [SYSTEM, appliesTo, code, name],
      );
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM "reason_codes" WHERE "createdBy" = $1`, [SYSTEM]);
    await q.query(`DELETE FROM "lead_sources" WHERE "createdBy" = $1`, [SYSTEM]);
    await q.query(`DELETE FROM "sales_stages" WHERE "createdBy" = $1`, [SYSTEM]);
  }
}
