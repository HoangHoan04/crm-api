import { MigrationInterface, QueryRunner } from 'typeorm';

const SYSTEM = '00000000-0000-0000-0000-000000000000';
const LAW = 'Nghị định 91/2020/NĐ-CP, Điều 13';

/** CRM-07: giới hạn gửi theo Nghị định 91/2020, vai trò tiếp thị và bảo vệ dữ liệu, quyền và menu. */
export class SeedPrivacyMasterData1797998990000 implements MigrationInterface {
  name = 'SeedPrivacyMasterData1797998990000';

  public async up(q: QueryRunner): Promise<void> {
    const rules: [string, number, string | null, string | null, string][] = [
      ['sms', 3, '07:00', '22:00', LAW],
      ['call', 1, '08:00', '17:00', LAW],
      ['email', 3, null, null, LAW],
      ['zalo', 3, '07:00', '22:00', 'Áp dụng như tin nhắn (quy định nội bộ)'],
    ];
    for (const [channel, max, from, to, basis] of rules) {
      await q.query(
        `INSERT INTO sending_rules ("createdBy",channel,"maxPer24h","allowedFrom","allowedTo","effectiveFrom","legalBasis")
         SELECT $1::uuid,$2::varchar,$3::int,$4::varchar,$5::varchar,'2020-10-01',$6::varchar
         WHERE NOT EXISTS (SELECT 1 FROM sending_rules WHERE channel = $2::varchar AND "isDeleted" = false)`,
        [SYSTEM, channel, max, from, to, basis],
      );
    }
    const mk =
      '/api/admin/consents,/api/admin/do-not-contact,/api/admin/sending-rules,/api/admin/messages,/api/admin/campaigns,/api/admin/customers,/api/admin/leads,/api/admin/customer-groups,/api/admin/employees/select-box,/api/admin/action-log';
    const dpo =
      '/api/admin/data-requests,/api/admin/consents,/api/admin/do-not-contact,/api/admin/messages,/api/admin/customers,/api/admin/leads,/api/admin/employees/select-box,/api/admin/action-log';
    for (const [code, name, desc, paths, menu] of [
      [
        'MARKETING',
        'Nhân viên tiếp thị',
        'Chiến dịch gửi tin, quản lý đồng ý',
        mk,
        'HOME,CAMPAIGN,CONSENT,DO_NOT_CONTACT,SENDING_RULE,MESSAGE_LOG,CUSTOMER,LEAD',
      ],
      [
        'BAO_VE_DU_LIEU',
        'Phụ trách bảo vệ dữ liệu cá nhân',
        'Xử lý yêu cầu của chủ thể dữ liệu',
        dpo,
        'HOME,DATA_REQUEST,CONSENT,DO_NOT_CONTACT,MESSAGE_LOG,CUSTOMER',
      ],
    ]) {
      await q.query(
        `INSERT INTO roles ("createdBy",code,name,description,"apiAllowPaths","permissionKeys")
         SELECT $1::uuid,$2::varchar,$3::varchar,$4::varchar,$5::text,$6::text
         WHERE NOT EXISTS (SELECT 1 FROM roles WHERE code = $2::varchar)`,
        [SYSTEM, code, name, desc, paths, menu],
      );
    }
    // Người gặp khách (bán hàng, chăm sóc) ghi nhận và rút đồng ý, kiểm tra trước khi gửi; CSKH tiếp nhận yêu cầu dữ liệu.
    await q.query(
      `UPDATE roles SET "apiAllowPaths" = "apiAllowPaths" || ',/api/admin/consents,/api/admin/messages'
       WHERE code IN ('NHAN_VIEN_KD','TRUONG_NHOM','GD_KINH_DOANH','GIAM_DOC','CSKH') AND "apiAllowPaths" NOT LIKE '%/api/admin/consents%'`,
    );
    await q.query(
      `UPDATE roles SET "apiAllowPaths" = "apiAllowPaths" || ',/api/admin/data-requests', "permissionKeys" = "permissionKeys" || ',DATA_REQUEST'
       WHERE code IN ('CSKH','GIAM_DOC') AND "apiAllowPaths" NOT LIKE '%/api/admin/data-requests%'`,
    );
    await q.query(
      `UPDATE roles SET "apiAllowPaths" = "apiAllowPaths" || ',/api/admin/campaigns,/api/admin/sending-rules,/api/admin/do-not-contact',
              "permissionKeys" = "permissionKeys" || ',CAMPAIGN,CONSENT,SENDING_RULE,DO_NOT_CONTACT,MESSAGE_LOG'
       WHERE code = 'GIAM_DOC' AND "apiAllowPaths" NOT LIKE '%/api/admin/campaigns%'`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM roles WHERE code IN ('MARKETING','BAO_VE_DU_LIEU')`);
    await q.query(`DELETE FROM sending_rules WHERE "createdBy" = $1`, [SYSTEM]);
  }
}
