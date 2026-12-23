import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dữ liệu mặc định cho CRM-06:
 * - Lịch "Giờ hành chính": thứ Hai–Sáu 8:00–12:00, 13:00–17:00; thứ Bảy 8:00–12:00.
 * - Ngày lễ cố định theo dương lịch năm 2027. Tết Nguyên đán, Giỗ Tổ Hùng Vương (âm lịch) và ngày nghỉ bù
 *   phải bổ sung theo thông báo hằng năm ở màn Lịch làm việc.
 * - Cam kết SLA mẫu theo tài liệu nghiệp vụ (1 ngày làm việc = 8 giờ):
 *   Khẩn 30 phút / 4 giờ · Cao 2 giờ / 1 ngày · Thường 4 giờ / 3 ngày · Thấp 1 ngày / 7 ngày.
 * - Lý do đóng phiếu mẫu.
 */
const SYSTEM = '00000000-0000-0000-0000-000000000000';
const CAL_CODE = 'HANH_CHINH';
const HOURS = {
  '1': [
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ],
  '2': [
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ],
  '3': [
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ],
  '4': [
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ],
  '5': [
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ],
  '6': [['08:00', '12:00']],
};
const HOLIDAYS: [string, string][] = [
  ['2027-01-01', 'Tết Dương lịch'],
  ['2027-04-30', 'Ngày Giải phóng miền Nam'],
  ['2027-05-01', 'Quốc tế Lao động'],
  ['2027-09-02', 'Quốc khánh'],
];
const POLICIES: [string, string, string, number, number][] = [
  ['SLA_KHAN', 'Khẩn – khách ngừng hoạt động', 'urgent', 30, 240],
  ['SLA_CAO', 'Cao – lỗi ảnh hưởng nhiều người', 'high', 120, 480],
  ['SLA_THUONG', 'Thường – lỗi nhỏ, câu hỏi', 'normal', 240, 1440],
  ['SLA_THAP', 'Thấp – góp ý', 'low', 480, 3360],
];
const CLOSE_REASONS: [string, string][] = [
  ['FIXED', 'Đã khắc phục'],
  ['ANSWERED', 'Đã trả lời câu hỏi'],
  ['NO_RESPONSE', 'Khách không phản hồi'],
  ['DUPLICATE', 'Trùng phiếu khác'],
];

export class SeedSupportMasterData1797996900000 implements MigrationInterface {
  name = 'SeedSupportMasterData1797996900000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `INSERT INTO business_calendars ("createdBy",code,name,timezone,"weeklyHours")
       SELECT $1::uuid,$2::varchar,'Giờ hành chính','Asia/Ho_Chi_Minh',$3::jsonb
       WHERE NOT EXISTS (SELECT 1 FROM business_calendars WHERE code = $2 AND "isDeleted" = false)`,
      [SYSTEM, CAL_CODE, JSON.stringify(HOURS)],
    );
    const [{ id: calId }] = await q.query(
      `SELECT id FROM business_calendars WHERE code = $1 AND "isDeleted" = false`,
      [CAL_CODE],
    );
    for (const [d, name] of HOLIDAYS) {
      await q.query(
        `INSERT INTO business_holidays ("createdBy","businessCalendarId","holidayDate",name)
         SELECT $1::uuid,$2::uuid,$3::date,$4::varchar
         WHERE NOT EXISTS (SELECT 1 FROM business_holidays WHERE "businessCalendarId" = $2 AND "holidayDate" = $3 AND "isDeleted" = false)`,
        [SYSTEM, calId, d, name],
      );
    }
    for (const [code, name, priority, first, resolve] of POLICIES) {
      await q.query(
        `INSERT INTO sla_policies ("createdBy",code,name,priority,"firstResponseMinutes","resolutionMinutes","warnAtPercent","businessCalendarId")
         SELECT $1::uuid,$2::varchar,$3::varchar,$4::varchar,$5::int,$6::int,80,$7::uuid
         WHERE NOT EXISTS (SELECT 1 FROM sla_policies WHERE priority = $4 AND "isDeleted" = false AND "isActive" = true)`,
        [SYSTEM, code, name, priority, first, resolve, calId],
      );
    }
    for (const [code, name] of CLOSE_REASONS) {
      await q.query(
        `INSERT INTO reason_codes ("createdBy","appliesTo",code,name)
         SELECT $1::uuid,'ticket_close',$2::varchar,$3::varchar
         WHERE NOT EXISTS (SELECT 1 FROM reason_codes WHERE "appliesTo" = 'ticket_close' AND code = $2 AND "isDeleted" = false)`,
        [SYSTEM, code, name],
      );
    }
    // Vai trò chăm sóc khách hàng, được gọi API phiếu và danh mục cần thiết
    await q.query(
      `INSERT INTO roles ("createdBy",code,name,description,"apiAllowPaths")
       SELECT $1::uuid,'CSKH','Nhân viên chăm sóc khách hàng','Tiếp nhận và xử lý phiếu yêu cầu',
              '/api/admin/tickets,/api/admin/customers,/api/admin/sales-orders,/api/admin/products/select-box,/api/admin/employees/select-box,/api/admin/reason-codes,/api/admin/sla-policies,/api/admin/action-log'
       WHERE NOT EXISTS (SELECT 1 FROM roles WHERE code = 'CSKH')`,
      [SYSTEM],
    );
    // Các vai trò bán hàng xem được phiếu của khách mình
    await q.query(
      `UPDATE roles SET "apiAllowPaths" = "apiAllowPaths" || ',/api/admin/tickets,/api/admin/sla-policies'
       WHERE code IN ('NHAN_VIEN_KD','TRUONG_NHOM','GD_KINH_DOANH','GIAM_DOC','KE_TOAN_CONG_NO') AND "apiAllowPaths" NOT LIKE '%/api/admin/tickets%'`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM roles WHERE code = 'CSKH' AND "createdBy" = $1`, [SYSTEM]);
    await q.query(
      `DELETE FROM reason_codes WHERE "appliesTo" = 'ticket_close' AND "createdBy" = $1`,
      [SYSTEM],
    );
    await q.query(`DELETE FROM sla_policies WHERE "createdBy" = $1`, [SYSTEM]);
    await q.query(`DELETE FROM business_holidays WHERE "createdBy" = $1`, [SYSTEM]);
    await q.query(`DELETE FROM business_calendars WHERE code = $1 AND "createdBy" = $2`, [
      CAL_CODE,
      SYSTEM,
    ]);
  }
}
