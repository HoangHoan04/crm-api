# crm-api

API cho phân hệ CRM (quản lý quan hệ khách hàng), viết theo cấu trúc chuẩn của `picksport-api`:
NestJS 11 · TypeORM · PostgreSQL 16 · Redis cache · JWT · nestjs-i18n (vi/en).

Mã trong code (NV-xx, QT-xx) trỏ về đúng mục trong tài liệu phân tích nghiệp vụ CRM.


> Việc cần làm tay trước khi chạy thật: xem [VIEC_CAN_LAM_TAY.md](VIEC_CAN_LAM_TAY.md).

## Lộ trình

| Mã | Hạng mục | Trạng thái |
|---|---|---|
| CRM-01 | Phân tích nghiệp vụ | Xong |
| CRM-02 | Thiết kế CSDL | Chờ review |
| CRM-03 | Setup: repo, CI, migration đầu | **Xong** |
| CRM-04 | Tiềm năng & cơ hội | **Xong phần API lõi** |
| CRM-05 | Báo giá & đơn hàng | **Xong** |
| CRM-06 | Chăm sóc khách hàng (ticket, SLA) | **Xong** |
| CRM-07 | Dữ liệu cá nhân (đồng ý, yêu cầu của chủ thể dữ liệu) | **Xong** |
| CRM-08 | Kênh bán (sàn, POS, nhà phân phối) | **Xong** |
| CRM-09 | Hợp đồng, hóa đơn, công nợ, thu tiền, trả hàng | **Xong** |
| CRM-10 | Nhóm, chỉ tiêu, hoa hồng | **Xong** |
| CRM-11 | Hoạt động, RFM, tích điểm | **Xong** |
| CRM-12 | Đi tuyến, check-in | **Xong** |
| CRM-13 | Báo cáo, hiệu quả chiến dịch, phạm vi dữ liệu, bảo mật | **Xong** |
| Bổ sung | Tổng đài (NV-15), tiếp thị tự động (NV-16), cổng nhà phân phối, bảo hành, gộp hồ sơ, bể cơ hội, thông báo đẩy | **Xong** |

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

## API CRM-07

| Nhóm | Đường dẫn | Ghi chú |
|---|---|---|
| Đồng ý | `/consents` | `grant` (bắt buộc nguồn và nội dung đã đồng ý), `revoke`, `subject/:type/:id`, `:id/history`, `summary` |
| Không quảng cáo | `/do-not-contact` | Thêm lẻ, `import` hàng loạt; số điện thoại chuẩn hóa nên +84… và 0… là một |
| Giới hạn gửi | `/sending-rules` | Có ngày hiệu lực; thêm bản mới thì bản cũ hết hiệu lực hôm trước (QT-61) |
| Gửi tin | `/messages` | `check` (xem có được gửi không), `send`, nhật ký `pagination` |
| Chiến dịch | `/campaigns` | Thêm người nhận theo danh sách hoặc loại khách, `run`, `complete`, `cancel` |
| Yêu cầu dữ liệu | `/data-requests` | `acknowledge`, `extend` (một lần), `complete`, `reject`, `export` (bản sao dữ liệu), `summary` |

- Mọi tin đi qua một cổng kiểm tra: có địa chỉ → chưa rút đồng ý → đã đồng ý quảng cáo kênh đó → không trong danh sách không quảng cáo → không đang khiếu nại → trong khung giờ → chưa đủ số tin 24 giờ (cộng mọi chiến dịch). Bị chặn vẫn ghi nhật ký kèm lý do.
- Tin phục vụ giao dịch (`purpose = service`) không cần đồng ý quảng cáo (QT-59).
- Giới hạn seed theo Nghị định 91/2020: SMS 3 tin 7:00–22:00, gọi 1 cuộc 8:00–17:00, email 3 thư. Đã có dự thảo nghị định mới: kiểm tra trước khi dùng thật.
- Rút đồng ý dừng ngay và chuyển người đó khỏi mọi chiến dịch đang chờ; người đã rút không được thêm vào danh sách sau (QT-10).
- Hạn yêu cầu dữ liệu theo Nghị định 356/2025: phản hồi trong 2 ngày làm việc (tính theo lịch làm việc); rút đồng ý/hạn chế/phản đối 15 ngày, xem/sửa/bản sao 10 ngày, xóa 20 ngày (dài hơn khi có bên thứ ba). Hạn tính theo ngày lịch.
- Hoàn thành yêu cầu xóa: ẩn danh tên, số điện thoại, email, địa chỉ (giữ chứng từ bán hàng); khách doanh nghiệp chỉ ẩn danh người liên hệ.
- Gửi thật qua `MessageProviderService` (SMTP, cổng SMS/Zalo) khi đã đặt biến môi trường; kênh chưa cấu hình chỉ ghi nhật ký với mã `local-…`.
- Đường dẫn trong tin được đổi sang địa chỉ đếm bấm; tin quảng cáo kèm đường dẫn từ chối nhận tin.

## API CRM-08

| Nhóm | Đường dẫn | Ghi chú |
|---|---|---|
| Quầy | `/pos-profiles` | Mỗi quầy có khách lẻ riêng, mức chênh lệch tiền mặt cho phép |
| Ca | `/pos-shifts` | `open`, `current`, `cash-move`, `close` (nhập số thực đếm), `:id/approve` |
| Hóa đơn quầy | `/pos-sales` | `quote` (tính tiền giỏ hàng, không lưu), bán (giá lấy từ bảng giá), `:id/return`, `:id/cancel` |
| Gian hàng sàn | `/marketplace-shops` | Ghép mã `:id/maps`, tính tồn đẩy lên sàn `:id/stock-push` |
| Đơn sàn | `/marketplace-orders` | `ingest`, `status`, `:id/receive-return`, `summary`; lọc `needsMapping`, `unpaidOverdue` |
| Đối soát sàn | `/marketplace-settlements` | Nhập kỳ sàn trả tiền, so từng đơn |
| Nhà phân phối | `/distributors` | Hồ sơ, gán điểm bán, `stock-moves`, `stock-report?from&to` |
| Đơn bán ra | `/distributor-orders` | Tạo, `confirm` (kiểm tồn), `deliver`, `return`, `cancel` |

- Quầy: một thu ngân một ca, một quầy một ca (chỉ mục duy nhất trong CSDL); không ca không bán; thu ngân không thấy số hệ thống khi ca đang mở; chênh lệch vượt mức phải ghi lý do; quản lý duyệt, không tự duyệt; giảm giá tay và hủy hóa đơn cần vai trò `QUAN_LY_CUA_HANG`; trả hàng hoàn đúng hình thức đã trả; gửi lại cùng `clientRef` không tạo trùng.
- Sàn: chống trùng theo gian hàng + mã đơn; mã chưa ghép vào hàng chờ, ghép xong tự giải phóng; trạng thái chỉ tiến, không lùi; sàn báo hoàn chỉ là "đang hoàn" tới khi kho nhận; giá trị bán = tiền hàng − người bán giảm, phí sàn ghi riêng; đơn không có khách dùng khách chung của gian hàng.
- Nhà phân phối: giao hàng từ đơn hàng công ty cho khách có hồ sơ nhà phân phối thì tự ghi nhập vào sổ tồn của họ; đơn bán ra không tạo doanh thu công ty; vượt tồn thì cảnh báo hoặc chặn theo cấu hình; điểm bán chỉ thuộc một nhà phân phối mỗi nhóm hàng tại một thời điểm, đơn ngoài địa bàn được đánh dấu.
- Cổng nhà phân phối `/portal` (QT-83), thưởng `/distributor-bonuses`, tài khoản cổng `/distributor-accounts`.
- Chưa làm: trừ tồn kho công ty và hóa đơn điện tử (thuộc hệ thống kho/kế toán), kết nối API thật của sàn.

## API CRM-09 (tài chính)

| Nhóm | Đường dẫn | Ghi chú |
|---|---|---|
| Hợp đồng | `/contracts` | Tạo từ báo giá đã chấp nhận hoặc nhập tay; `review`, `sign`, `terminate`, `renew`; ký xong không sửa |
| Hóa đơn | `/invoices` | Giao hàng tự sinh đề nghị; `:id/issue` ghi số + ký hiệu (không trùng), tính hạn theo điều khoản, tự gắn tiền cọc; `aging`, `statement/:customerId`, `notes`, `collection-run` |
| Phiếu thu | `/payments` | Gắn vào từng hóa đơn (QT-39), phần dư là trả trước; tiền cọc gắn `salesOrderId`; `allocate`, `cancel` |
| Trả hàng | `/sales-returns` | Không vượt số đã giao (QT-38), giá trả = giá thực bán (QT-37); `approve` (không tự duyệt), `receive`, `complete` → hóa đơn giảm |

- Hạn mức: nợ dự kiến = phần chưa xuất hóa đơn của đơn mở + hóa đơn chưa thu − tiền trả trước. Xác nhận đơn bị giữ khi vượt hạn mức hoặc có nợ quá hạn hơn `CREDIT_OVERDUE_HOLD_DAYS` ngày (QT-33).
- Tuổi nợ: sắp đến hạn 5 ngày tự nhắc; 1–30 ngày giao người phụ trách gọi; 31–60 báo trưởng nhóm; trên 60 báo kế toán trưởng. Mỗi mốc chỉ tạo việc một lần.

## API CRM-10 (hiệu suất)

| Nhóm | Đường dẫn | Ghi chú |
|---|---|---|
| Nhóm bán | `/sales-teams` | Một nhân viên chỉ thuộc một nhóm; trưởng nhóm thấy dữ liệu cả nhóm |
| Chỉ tiêu | `/sales-targets` | Theo tháng, chỉ số `booked` / `revenue` / `collection` (QT-40); `progress` so với thời gian đã trôi |
| Hoa hồng | `/commissions` | `policies`; `splits/:orderId` (tổng 100%); `period/:period`; `lock` → `confirm` / `dispute` → `approve` → `export` CSV |

- Hoa hồng tính trên tiền thu trước thuế, tại ngày thu, theo chính sách áp ở ngày xác nhận đơn (QT-55). Kỳ đã khóa không sửa; khoản phát sinh sau vào kỳ mở kế tiếp (QT-54). Không tự duyệt (QT-56).

## API CRM-11, 12

| Nhóm | Đường dẫn | Ghi chú |
|---|---|---|
| Hoạt động | `/activities` | Hoàn thành phải có kết quả; cơ hội mở phải có việc kế tiếp (QT-43) — `opportunities-without-next` |
| Tuyến | `/routes` | Thứ trong tuần 1–7, tuần/2 tuần; `my-day`, `kpis?from&to` |
| Viếng thăm | `/visits` | `check-in` (xa hơn bán kính thì đánh dấu bất thường, không chặn — QT-41; lưu giờ máy và giờ chủ — QT-42; `clientRef` chống trùng), `:id/check-out` có ảnh |
| Tệp | `/files/upload` | Lưu đĩa `UPLOAD_DIR`, phục vụ ở `/files/...` |
| RFM | `/rfm` | `run`, `runs`, `customers`, `customer/:id`; tự chạy ngày 1 hằng tháng |
| Tích điểm | `/loyalty` | Cộng khi đơn đã giao và thu đủ (QT-50), trả hàng trừ lại; điểm hết hạn, dùng điểm gần hết hạn trước (QT-51); quầy, báo giá và đơn hàng đổi điểm thành giảm giá (QT-52) |

## API CRM-13

- `/reports`: `overview` (doanh số chốt, doanh thu, tiền thu tách riêng — QT-40, lãi gộp), `monthly`, `by-employee`, `funnel`, `forecast-accuracy`, `forecast-snapshot`, `support`, `retention`, `campaigns` (ROI, chi phí/khách mới), `clv`.
- `/exports/customers`: chỉ vai trò được phép, mọi lần xuất ghi nhật ký (QT-57); `/exports/log`.
- Phạm vi dữ liệu (QT-58) kiểm ở máy chủ: nhân viên kinh doanh chỉ thấy khách, tiềm năng, cơ hội, báo giá, đơn của mình; trưởng nhóm thấy cả nhóm.
- Chiến dịch có ngân sách phải được giám đốc duyệt (không tự duyệt) trước khi chạy; ghi chi phí thực tế.
- Nhân viên mới nhận mật khẩu tạm ngẫu nhiên, đăng nhập lần đầu phải đổi (`mustChangePassword`); mật khẩu mới tối thiểu 8 ký tự gồm chữ và số.

## API bổ sung

| Nhóm | Đường dẫn | Ghi chú |
|---|---|---|
| Thiết lập tiềm năng | `/lead-rules`, `/web-forms` | Chấm điểm, chia tự động; quá hạn liên hệ thì báo quản lý rồi thu hồi (QT-15) |
| Bể cơ hội | `/opportunities/pool` | Cơ hội bỏ quên (QT-26) |
| Gộp hồ sơ | `/customer-merges` | Đề nghị, duyệt, chuyển toàn bộ chứng từ |
| Bảo hành | `/warranties`, `/warranty-claims` | Theo số sê-ri |
| Thông báo | `/notifications` | Hộp thông báo của từng người, đẩy qua Expo |
| Tổng đài | `/calls`, `/call-lists`, `/call-settings` | Cuộc nhỡ tự tạo việc gọi lại; ghi âm hết hạn tự xóa |
| Tiếp thị tự động | `/automations`, `/ab-tests`, `/attribution` | Kịch bản có phiên bản; mọi tin vẫn qua cổng kiểm tra đồng ý |
| Bàn giao | `/employees/:id/handover` | Chuyển mọi việc trước khi khóa tài khoản |
| Công khai | `/api/public/forms/:key`, `/t/:id/:index`, `/u/:id`, `/calls/events` | Không cần đăng nhập; sự kiện tổng đài phải có `x-webhook-secret` |

Giá vốn và lãi gộp bị ẩn khỏi phản hồi với vai trò không được xem (`HideCostInterceptor`).

## Kiểm tra

```bash
yarn typecheck
yarn test        # quy tắc giai đoạn, dự báo, trạng thái tiềm năng, đánh số, chuẩn hóa điện thoại
yarn build
```
