# crm-api

API cho phân hệ CRM (quản lý quan hệ khách hàng), viết theo cấu trúc chuẩn của `picksport-api`:
NestJS 11 · TypeORM · PostgreSQL 16 · Redis cache · JWT · nestjs-i18n (vi/en).

Mã trong code (NV-xx, QT-xx) trỏ về đúng mục trong tài liệu phân tích nghiệp vụ CRM.

## Lộ trình

| Mã | Hạng mục | Trạng thái |
|---|---|---|
| CRM-01 | Phân tích nghiệp vụ | Xong |
| CRM-02 | Thiết kế CSDL | Chờ review |
| CRM-03 | Setup: repo, CI, migration đầu | **Xong** |
| CRM-04 | Tiềm năng & cơ hội | **Xong phần API lõi** |
| CRM-05 | Báo giá & đơn hàng | **Xong** |
| CRM-06 | Chăm sóc khách hàng (ticket, SLA) | **Xong** |
| CRM-07 | Dữ liệu cá nhân (đồng ý, yêu cầu của chủ thể dữ liệu) | Chưa làm |
| CRM-08 | Kênh bán (sàn, POS, nhà phân phối) | Chưa làm |

## Chạy trên máy

```bash
cp .env.example .env          # điền JWT_SECRET, ADMIN_PASSWORD, SWAGGER_PASSWORD
yarn install
yarn infra:up                 # PostgreSQL 16 + Redis bằng docker compose
yarn migration:run            # tạo bảng + dữ liệu danh mục mặc định
yarn seed:admin               # tạo tài khoản quản trị đầu tiên từ ADMIN_USERNAME / ADMIN_PASSWORD
yarn start:dev
```

Swagger: `http://localhost:4041/swagger` (basic auth theo `SWAGGER_USER` / `SWAGGER_PASSWORD`).
API nghiệp vụ nằm dưới `/api/admin/...`, cần header `Authorization: Bearer <token>` và `tokenid`.

## Cấu trúc

```
src/
├── common/            # decorator (DefController, DefTransaction…), guard, enum, helper
├── entities/
│   ├── base.entity.ts # 10 cột kế thừa: id, createdBy, createdDate, updatedBy, updatedDate,
│   │                  # isDeleted, isActive, deletedAt, deletedBy, version + CHECK xóa mềm
│   ├── auth/          # users, roles, employees (bản tham chiếu nhân viên từ HRM)
│   ├── system/        # app_settings, number_series
│   └── crm/           # lead_sources, reason_codes, customer_groups, territories,
│                      # sales_stages, customers, contacts, leads, opportunities, opportunity_stage_logs
├── repositories/      # @CustomRepository, kế thừa PrimaryRepo
├── modules/
│   ├── admin/         # gom toàn bộ controller dưới prefix /admin
│   ├── catalog/       # danh mục dùng chung (BaseCatalogService)
│   ├── customer/      # khách hàng + liên hệ, kiểm tra trùng
│   ├── lead/          # tiềm năng: giao, liên hệ, nuôi dưỡng, loại, chuyển đổi
│   ├── opportunity/   # cơ hội: giai đoạn, chốt thắng/thua, mở lại, dự báo
│   ├── number-series/ # đánh số KH/TN/CH theo tháng, khóa dòng chống trùng số
│   └── auth, role, employee, action-log, app-setting, email, cache …
├── migrations/        # InitCrmSchema + SeedCrmMasterData
└── assets/locales/    # thông báo vi/en
```

## Quy ước CSDL

- Bảng snake_case số nhiều, cột camelCase (như picksport).
- `isDeleted = true`: ẩn khỏi mọi màn hình. `isActive = false`: ngừng dùng nhưng vẫn giữ lịch sử.
- Ràng buộc duy nhất là chỉ mục một phần `WHERE "isDeleted" = false`, xóa mềm xong có thể tạo lại mã cũ.
- Quy tắc quan trọng có CHECK ở CSDL (Thắng = 100%, Thua = 0%, loại tiềm năng phải có lý do…).
- Sửa entity xong: `yarn migration:generate` rồi đổi tên file. CI báo lỗi nếu entity lệch với migration.

## API CRM-04

| Nhóm | Đường dẫn | Ghi chú |
|---|---|---|
| Danh mục | `/lead-sources`, `/reason-codes`, `/customer-groups`, `/territories`, `/sales-stages` | CRUD, bật/tắt, xóa mềm; đang dùng thì chỉ cho ngừng dùng |
| Khách hàng | `/customers` | Mã số thuế duy nhất, chuẩn hóa điện thoại, trả kèm hồ sơ có thể trùng, bàn giao kèm cơ hội đang mở |
| Liên hệ | `/customers/:id/contacts`, `/customers/contacts/:contactId` | Mỗi khách một liên hệ chính |
| Tiềm năng | `/leads` | `assign`, `contacted`, `qualify`, `nurture` (phải có ngày), `disqualify` (phải có lý do), `convert` |
| Cơ hội | `/opportunities` | `stage`, `close-date` (ghi lý do, đếm số lần lùi), `won`, `lost` (phải có lý do), `reopen`, `forecast` |

## API CRM-05

| Nhóm | Đường dẫn | Ghi chú |
|---|---|---|
| Hàng hóa, điều khoản | `/products`, `/payment-terms` | Danh mục; hàng hóa sau này đồng bộ từ Kho vận |
| Ma trận duyệt | `GET/PUT /discount-approval-rules` | Mặc định ≤5% tự quyết, ≤10% trưởng nhóm, ≤15% GĐ kinh doanh, còn lại và dưới giá sàn: giám đốc |
| Bảng giá | `/price-lists`, `/price-lists/lookup` | Nháp → duyệt; ưu tiên giá riêng khách → loại khách → chung; bậc số lượng; giá sàn |
| Hạn mức nợ | `/customer-credits/:customerId` | Kế toán công nợ/giám đốc đặt; người phụ trách khách không tự đặt |
| Báo giá | `/quotations` | `preview`, `submit`, `approve`, `return`, `recall`, `sent`, `accept`, `reject`, `extend`, `revise`, `order` |
| Đơn hàng | `/sales-orders` | `confirm` (kiểm tra hạn mức → tạm giữ), `release-hold`, `delivery`, `close` |

Vai trò tạo sẵn: `NHAN_VIEN_KD`, `TRUONG_NHOM`, `GD_KINH_DOANH`, `GIAM_DOC`, `KE_TOAN_CONG_NO`.
Gán vai trò cho nhân viên ở màn Nhân sự của crm-admin. Tài khoản quản trị (`isAdmin`) làm được mọi bước.

## API CRM-06

| Nhóm | Đường dẫn | Ghi chú |
|---|---|---|
| Lịch làm việc | `/business-calendars`, `PUT /business-calendars/:id/holidays` | Khung giờ theo thứ, múi giờ, ngày nghỉ |
| Cam kết SLA | `/sla-policies` | Một cam kết đang dùng cho mỗi mức ưu tiên; phút tính theo giờ làm việc |
| Phiếu yêu cầu | `/tickets` | `comments` (reply/internal/auto/customer), `assign`, `priority`, `wait`, `resume`, `resolve`, `close`, `reopen`, `csat`, `summary`, `open-complaint/:customerId` |

- Hạn phản hồi và giải quyết = thời điểm nhận + số phút làm việc của cam kết, bỏ qua ngoài giờ, nghỉ trưa, ngày lễ.
- Chờ khách (bắt buộc ghi chờ gì) thì dừng đồng hồ giải quyết; phút dừng được cộng vào hạn (QT-45).
- Thư tự động không tính là phản hồi đầu tiên (QT-46).
- Mỗi 5 phút quét SLA: dùng ≥ 80% thì cảnh báo người xử lý, quá hạn thì báo quản lý qua `SUPPORT_MANAGER_EMAIL` (QT-47). Tắt bằng `SLA_MONITOR_DISABLED=true`.
- Mở lại trong `TICKET_REOPEN_DAYS` ngày (mặc định 7), quá hạn thì tạo phiếu mới có `parentTicketId` (QT-48).
- Seed sẵn lịch "Giờ hành chính" và ngày lễ dương lịch 2027; **Tết Nguyên đán, Giỗ Tổ và ngày nghỉ bù phải tự thêm** theo thông báo hằng năm.

Chuyển đổi tiềm năng chạy trong một giao dịch và khóa dòng tiềm năng, nên bấm hai lần không tạo hai khách.

## Kiểm tra

```bash
yarn typecheck
yarn test        # quy tắc giai đoạn, dự báo, trạng thái tiềm năng, đánh số, chuẩn hóa điện thoại
yarn build
```
