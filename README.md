<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-dark.svg">
  <img src=".github/assets/logo.svg" alt="THOHO CRM" height="72">
</picture>

# THOHO CRM API

Máy chủ của phân hệ **CRM** (quản lý quan hệ khách hàng) trong bộ THOHO ERP. API bao trùm cả vòng đời khách hàng: tìm kiếm tiềm năng, báo giá, đơn hàng, công nợ, chăm sóc sau bán, tiếp thị, tổng đài, bán tại quầy, sàn thương mại điện tử và nhà phân phối.

Viết bằng NestJS 11, TypeORM, PostgreSQL 16 và Redis. Thông báo có tiếng Việt và tiếng Anh.

- Trang quản trị cho văn phòng: [thoho-crm-admin](https://github.com/HoangHoan04/crm-admin)
- Ứng dụng cho nhân viên đi thị trường: [thoho-crm-mobile](https://github.com/HoangHoan04/crm-mobile)

Mã trong code và tài liệu (NV-xx, QT-xx) trỏ về đúng mục trong tài liệu phân tích nghiệp vụ CRM.

## Tính năng

| Nhóm                 | Nội dung                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| Tiềm năng và cơ hội  | Chấm điểm và chia tự động, thu hồi khi quá hạn liên hệ, giai đoạn cơ hội, dự báo doanh số, bể cơ hội chung |
| Báo giá và đơn hàng  | Bảng giá theo khách và bậc số lượng, duyệt chiết khấu nhiều cấp, kiểm tra hạn mức nợ khi xác nhận đơn      |
| Tài chính            | Hợp đồng, hóa đơn, phiếu thu, trả hàng, tuổi nợ và nhắc nợ tự động                                         |
| Chăm sóc khách hàng  | Phiếu yêu cầu, cam kết thời hạn (SLA) theo giờ làm việc, bảo hành                                          |
| Dữ liệu cá nhân      | Đồng ý nhận tin, danh sách không quảng cáo, giới hạn gửi, yêu cầu của chủ thể dữ liệu                      |
| Tiếp thị và tổng đài | Chiến dịch, kịch bản tự động, so sánh A/B, ghi công chiến dịch; cuộc gọi, danh sách gọi ra, ghi âm         |
| Kênh bán             | Bán tại quầy, sàn thương mại điện tử, nhà phân phối và cổng riêng cho nhà phân phối                        |
| Đội ngũ              | Tuyến và viếng thăm, nhóm bán, chỉ tiêu, hoa hồng, RFM, tích điểm                                          |
| Quản trị             | Vai trò, phạm vi dữ liệu theo người và nhóm, nhật ký, báo cáo, xuất dữ liệu có kiểm soát                   |

### Mới ở bản v2

- **Bán hàng:** khuyến mại và mã giảm giá, báo giá trực tuyến khách xem và chấp nhận qua đường dẫn, đơn định kỳ, dự đoán khách sắp mua lại, mã VietQR.
- **Chăm sóc:** hộp thư chung Facebook, Zalo, chat website; kho kiến thức và trang trợ giúp công khai; khảo sát NPS; hạng thành viên; lịch Google và Outlook; gợi ý thứ tự tuyến ghé.
- **Cổng khách hàng:** khách tự xem đơn, công nợ, bảo hành, đặt lại hàng, gửi yêu cầu.
- **AI (tắt sẵn, đi qua Core):** tóm tắt khách, soạn báo giá từ tin nhắn, đọc danh thiếp, chấm điểm cuộc gọi.
- **Tài chính:** điều chỉnh và thay thế hóa đơn, tự lấy bảng sàn trả tiền, gửi hoa hồng sang bảng lương HRM.

### Kết nối bên ngoài

| Kết nối                           | Cách làm                                                          | Trạng thái                                                          |
| --------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| Shopee, Lazada, TikTok Shop, Tiki | Kéo đơn 10 phút một lần, đẩy tồn, tự lấy bảng trả tiền (trừ Tiki) | Chạy được với máy chủ giả lập (Shopee), chưa thử với tài khoản thật |
| Hóa đơn điện tử                   | Viettel S-Invoice, hoặc nhà cung cấp khác qua dịch vụ trung gian  | Chạy được với máy chủ giả lập, chưa thử với tài khoản thật          |
| Ngân hàng                         | SePay gửi về, hoặc nhập sao kê .xlsx, .csv                        | Chưa thử với tài khoản SePay thật                                   |
| Phần mềm kế toán                  | Xuất bút toán ra Excel                                            | Tệp chung, chưa theo mẫu nhập của phần mềm nào                      |
| Lưu tệp                           | Đĩa máy chủ, S3 hoặc MinIO                                        | Đã thử lưu và đọc lại với máy chủ giả lập                           |
| Kho vận (WMS)                     | Hai chiều, có chữ ký; xem mục Nối Kho vận                         | Đã chạy thật giữa hai máy chủ, trên máy thử                         |
| Facebook, Zalo OA                 | Webhook có chữ ký, trả lời từ hộp thư chung                       | Chạy được với máy chủ giả lập, chưa thử với tài khoản thật          |
| Lịch Google, Outlook              | Hai chiều, từng nhân viên tự nối                                  | Chạy được với máy chủ giả lập, chưa thử với tài khoản thật          |
| Trí tuệ nhân tạo                  | Gọi qua Core Platform                                             | Chạy được với Core giả lập, chưa thử với mô hình thật               |
| Bảng lương HRM                    | Kế toán bấm gửi hoa hồng của kỳ đã duyệt                          | Chạy được với HRM giả lập, chưa chạy giữa hai máy chủ thật          |

### Chưa có

- Email, SMS, Zalo, tổng đài chỉ hoạt động khi đã cấu hình cổng gửi. Chưa cấu hình thì chỉ ghi nhật ký.

> Việc cần làm tay trước khi chạy thật: xem [VIEC_CAN_LAM_TAY.md](VIEC_CAN_LAM_TAY.md).

## Chạy trên máy

Cần Node.js 22, Yarn và Docker (cho PostgreSQL và Redis).

```bash
cp .env.example .env          # điền JWT_SECRET, ADMIN_PASSWORD (từ 8 ký tự), SWAGGER_PASSWORD
yarn install
yarn infra:up                 # PostgreSQL 16 + Redis bằng docker compose
yarn migration:run            # tạo bảng + dữ liệu danh mục mặc định
yarn seed:admin               # tạo tài khoản quản trị từ ADMIN_USERNAME / ADMIN_PASSWORD
yarn start:dev
```

- API: `http://localhost:4041`. Swagger: `http://localhost:4041/swagger`, đăng nhập bằng `SWAGGER_USER` / `SWAGGER_PASSWORD`.
- API nghiệp vụ nằm dưới `/api/admin/...`, cần header `Authorization: Bearer <token>` và `tokenid`.
- Chọn ngôn ngữ thông báo bằng header `x-lang: vi` hoặc `x-lang: en`.

## Cấu hình chính

Toàn bộ biến có chú thích trong `.env.example`. Các biến hay cần sửa:

| Biến                                              | Ý nghĩa                                  |
| ------------------------------------------------- | ---------------------------------------- |
| `DB_PRIMARY_*`, `REDIS_*`                         | Kết nối PostgreSQL và Redis              |
| `JWT_SECRET`, `JWT_EXPIRY`                        | Khóa ký và thời hạn token                |
| `SMTP_*`, `EMAIL_*`                               | Gửi email                                |
| `SMS_GATEWAY_*`, `ZALO_GATEWAY_*`                 | Cổng gửi SMS và Zalo                     |
| `CALL_GATEWAY_*`, `CALL_WEBHOOK_SECRET`           | Tổng đài: gọi ra và nhận sự kiện         |
| `UPLOAD_DIR`, `PUBLIC_BASE_URL`                   | Nơi lưu tệp và địa chỉ công khai của API |
| `S3_*`                                            | Lưu tệp trên S3 hoặc MinIO thay cho đĩa  |
| `INTEGRATION_SECRET`                              | Khóa mã hóa mã truy cập của sàn          |
| `SHOPEE_*`, `LAZADA_*`, `TIKTOK_*`                | Mã ứng dụng của từng sàn                 |
| `EINVOICE_*`                                      | Nhà cung cấp hóa đơn điện tử             |
| `SEPAY_*`                                         | Khóa nhận giao dịch ngân hàng            |
| `FB_*`, `ZALO_*`                                  | Hộp thư chung                            |
| `GOOGLE_CLIENT_*`, `MS_*`                         | Lịch Google và Outlook                   |
| `HRM_API_URL`, `HRM_API_KEY`                      | Gửi hoa hồng sang bảng lương HRM         |
| `ACC_*`                                           | Tài khoản kế toán khi xuất bút toán      |
| `LEAD_*`, `OPPORTUNITY_*`, `TICKET_*`, `CREDIT_*` | Số giờ, số ngày trong quy tắc nghiệp vụ  |

Nếu chạy nhiều bản API cùng lúc, chỉ để một bản chạy tác vụ định kỳ. Các bản còn lại đặt `true` cho `SLA_MONITOR_DISABLED`, `LEAD_MONITOR_DISABLED`, `COLLECTION_CRON_DISABLED`, `CONTRACT_CRON_DISABLED`, `RFM_MONTHLY_DISABLED`, `LOYALTY_EXPIRE_DISABLED`, `AUTOMATION_DISABLED`, `PUSH_DISABLED` và `MARKETPLACE_SYNC_DISABLED`. Các tác vụ khác (đơn định kỳ, dự đoán mua lại, hạng thành viên, chấm điểm cuộc gọi, đồng bộ lịch) tự khóa để không chạy trùng.

## Cấu trúc

```
src/
├── common/            # decorator, guard, interceptor, enum, hàm dùng chung
├── entities/          # auth (tài khoản, vai trò, nhân viên), system, crm
├── repositories/      # truy cập dữ liệu
├── modules/           # nghiệp vụ, mỗi nhóm một thư mục
│   ├── lead, opportunity, customer, sales, catalog
│   ├── support, warranty, call-center, privacy, automation
│   ├── channel, finance, performance, engagement, report
│   ├── auth, role, employee, notification, action-log, app-setting…
│   ├── admin/         # gom controller dưới /api/admin
│   └── public/        # API không cần đăng nhập
├── migrations/        # migration và dữ liệu danh mục mặc định
└── assets/locales/    # thông báo vi/en
```

## Quy ước cơ sở dữ liệu

- Bảng đặt tên snake_case số nhiều, cột đặt tên camelCase.
- `isDeleted = true`: ẩn khỏi mọi màn hình. `isActive = false`: ngừng dùng nhưng vẫn giữ lịch sử.
- Ràng buộc duy nhất là chỉ mục một phần `WHERE "isDeleted" = false`, xóa mềm xong có thể tạo lại mã cũ.
- Quy tắc quan trọng có CHECK ở cơ sở dữ liệu (Thắng = 100%, Thua = 0%, loại tiềm năng phải có lý do…).
- Sửa entity xong: chạy `yarn migration:generate` rồi đổi tên file. CI báo lỗi nếu entity lệch với migration.

## API theo nghiệp vụ

Các đường dẫn dưới đây nằm sau `/api/admin`, trừ nhóm Công khai.

### Danh mục, khách hàng, tiềm năng, cơ hội

| Nhóm       | Đường dẫn                                                                             | Ghi chú                                                                                                |
| ---------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Danh mục   | `/lead-sources`, `/reason-codes`, `/customer-groups`, `/territories`, `/sales-stages` | CRUD, bật/tắt, xóa mềm; đang dùng thì chỉ cho ngừng dùng                                               |
| Khách hàng | `/customers`                                                                          | Mã số thuế duy nhất, chuẩn hóa điện thoại, trả kèm hồ sơ có thể trùng, bàn giao kèm cơ hội đang mở     |
| Liên hệ    | `/customers/:id/contacts`, `/customers/contacts/:contactId`                           | Mỗi khách một liên hệ chính                                                                            |
| Tiềm năng  | `/leads`                                                                              | `assign`, `contacted`, `qualify`, `nurture` (phải có ngày), `disqualify` (phải có lý do), `convert`    |
| Cơ hội     | `/opportunities`                                                                      | `stage`, `close-date` (ghi lý do, đếm số lần lùi), `won`, `lost` (phải có lý do), `reopen`, `forecast` |

Chuyển đổi tiềm năng chạy trong một giao dịch và khóa dòng tiềm năng, nên bấm hai lần không tạo hai khách.

### Báo giá và đơn hàng

| Nhóm                 | Đường dẫn                             | Ghi chú                                                                                                     |
| -------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Hàng hóa, điều khoản | `/products`, `/payment-terms`         | Danh mục; nối Kho vận thì hàng hóa đồng bộ về                                                               |
| Ma trận duyệt        | `GET/PUT /discount-approval-rules`    | Mặc định ≤5% tự quyết, ≤10% trưởng nhóm, ≤15% GĐ kinh doanh, còn lại và dưới giá sàn: giám đốc              |
| Bảng giá             | `/price-lists`, `/price-lists/lookup` | Nháp → duyệt; ưu tiên giá riêng khách → loại khách → chung; bậc số lượng; giá sàn                           |
| Hạn mức nợ           | `/customer-credits/:customerId`       | Kế toán công nợ/giám đốc đặt; người phụ trách khách không tự đặt                                            |
| Báo giá              | `/quotations`                         | `preview`, `submit`, `approve`, `return`, `recall`, `sent`, `accept`, `reject`, `extend`, `revise`, `order` |
| Đơn hàng             | `/sales-orders`                       | `confirm` (kiểm tra hạn mức → tạm giữ), `release-hold`, `delivery`, `close`                                 |
| Khuyến mại           | `/promotions`                         | Chương trình, mã giảm giá, giới hạn lượt dùng; tính lại khi xác nhận đơn                                    |
| Báo giá trực tuyến   | `/api/public/quote/:token`            | Khách xem, hỏi lại, chấp nhận hoặc từ chối; nhân viên biết lúc khách mở                                     |
| Đơn định kỳ          | `/recurring-orders`                   | Mỗi ngày 5 giờ tạo đơn nháp tới hạn; `pause`, `resume`, `skip-next`, `run-now`                              |
| Dự đoán mua lại      | `/purchase-forecasts`                 | Tính từ nhịp mua cũ của từng khách với từng mặt hàng                                                        |

Vai trò tạo sẵn: `NHAN_VIEN_KD`, `TRUONG_NHOM`, `GD_KINH_DOANH`, `GIAM_DOC`, `KE_TOAN_CONG_NO`, `CSKH`, `MARKETING`, `BAO_VE_DU_LIEU`, `THU_NGAN`, `QUAN_LY_CUA_HANG`, `NV_SAN_TMDT`, `QUAN_LY_KENH`.
Gán vai trò cho nhân viên ở màn Nhân sự của thoho-crm-admin. Tài khoản quản trị (`isAdmin`) làm được mọi bước.

### Chăm sóc khách hàng

| Nhóm          | Đường dẫn                                                     | Ghi chú                                                                                                                                                          |
| ------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lịch làm việc | `/business-calendars`, `PUT /business-calendars/:id/holidays` | Khung giờ theo thứ, múi giờ, ngày nghỉ                                                                                                                           |
| Cam kết SLA   | `/sla-policies`                                               | Một cam kết đang dùng cho mỗi mức ưu tiên; phút tính theo giờ làm việc                                                                                           |
| Phiếu yêu cầu | `/tickets`                                                    | `comments` (reply/internal/auto/customer), `assign`, `priority`, `wait`, `resume`, `resolve`, `close`, `reopen`, `csat`, `summary`, `open-complaint/:customerId` |

| Nhóm            | Đường dẫn                                            | Ghi chú                                                                                 |
| --------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Hộp thư chung   | `/inbox`, `/chat-channels`, `/api/public/inbox/*`    | Facebook, Zalo, chat website; gắn vào khách hoặc tạo tiềm năng từ hội thoại             |
| Kho kiến thức   | `/knowledge`, `/canned-answers`, `/api/public/help`  | Bài công khai hiện ở trang trợ giúp, bài nội bộ chỉ nhân viên thấy                      |
| Khảo sát NPS    | `/nps-surveys`, `/api/public/nps/:token`             | Chọn người nhận, điểm thấp thì báo người phụ trách                                      |
| Cổng khách hàng | `/customer-portal`, tài khoản ở `/customer-accounts` | Khách lấy từ tài khoản đăng nhập; không trả giá vốn, ghi chú nội bộ, dữ liệu khách khác |
| Trợ lý AI       | `/ai`, `/ai-settings`, `/call-scores`                | Tắt sẵn; chấm điểm cuộc gọi phải xác nhận đã rà pháp lý                                 |

- Hạn phản hồi và giải quyết = thời điểm nhận + số phút làm việc của cam kết, bỏ qua ngoài giờ, nghỉ trưa, ngày lễ.
- Chờ khách (bắt buộc ghi chờ gì) thì dừng đồng hồ giải quyết; phút dừng được cộng vào hạn (QT-45).
- Thư tự động không tính là phản hồi đầu tiên (QT-46).
- Mỗi 5 phút quét SLA: dùng ≥ 80% thì cảnh báo người xử lý, quá hạn thì báo quản lý qua `SUPPORT_MANAGER_EMAIL` (QT-47). Tắt bằng `SLA_MONITOR_DISABLED=true`.
- Mở lại trong `TICKET_REOPEN_DAYS` ngày (mặc định 7), quá hạn thì tạo phiếu mới có `parentTicketId` (QT-48).
- Seed sẵn lịch "Giờ hành chính" và ngày lễ dương lịch 2027; **Tết Nguyên đán, Giỗ Tổ và ngày nghỉ bù phải tự thêm** theo thông báo hằng năm.

### Dữ liệu cá nhân và gửi tin

| Nhóm            | Đường dẫn         | Ghi chú                                                                                                 |
| --------------- | ----------------- | ------------------------------------------------------------------------------------------------------- |
| Đồng ý          | `/consents`       | `grant` (bắt buộc nguồn và nội dung đã đồng ý), `revoke`, `subject/:type/:id`, `:id/history`, `summary` |
| Không quảng cáo | `/do-not-contact` | Thêm lẻ, `import` hàng loạt; số điện thoại chuẩn hóa nên +84… và 0… là một                              |
| Giới hạn gửi    | `/sending-rules`  | Có ngày hiệu lực; thêm bản mới thì bản cũ hết hiệu lực hôm trước (QT-61)                                |
| Gửi tin         | `/messages`       | `check` (xem có được gửi không), `send`, nhật ký `pagination`                                           |
| Chiến dịch      | `/campaigns`      | Thêm người nhận theo danh sách hoặc loại khách, `run`, `complete`, `cancel`                             |
| Yêu cầu dữ liệu | `/data-requests`  | `acknowledge`, `extend` (một lần), `complete`, `reject`, `export` (bản sao dữ liệu), `summary`          |

- Mọi tin đi qua một cổng kiểm tra: có địa chỉ → chưa rút đồng ý → đã đồng ý quảng cáo kênh đó → không trong danh sách không quảng cáo → không đang khiếu nại → trong khung giờ → chưa đủ số tin 24 giờ (cộng mọi chiến dịch). Bị chặn vẫn ghi nhật ký kèm lý do.
- Tin phục vụ giao dịch (`purpose = service`) không cần đồng ý quảng cáo (QT-59).
- Giới hạn seed theo Nghị định 91/2020: SMS 3 tin 7:00–22:00, gọi 1 cuộc 8:00–17:00, email 3 thư. Đã có dự thảo nghị định mới: kiểm tra trước khi dùng thật.
- Rút đồng ý dừng ngay và chuyển người đó khỏi mọi chiến dịch đang chờ; người đã rút không được thêm vào danh sách sau (QT-10).
- Hạn yêu cầu dữ liệu theo Nghị định 356/2025: phản hồi trong 2 ngày làm việc (tính theo lịch làm việc); rút đồng ý/hạn chế/phản đối 15 ngày, xem/sửa/bản sao 10 ngày, xóa 20 ngày (dài hơn khi có bên thứ ba). Hạn tính theo ngày lịch.
- Hoàn thành yêu cầu xóa: ẩn danh tên, số điện thoại, email, địa chỉ (giữ chứng từ bán hàng); khách doanh nghiệp chỉ ẩn danh người liên hệ.
- Gửi thật qua `MessageProviderService` (SMTP, cổng SMS/Zalo) khi đã đặt biến môi trường; kênh chưa cấu hình chỉ ghi nhật ký với mã `local-…`.
- Đường dẫn trong tin được đổi sang địa chỉ đếm bấm; tin quảng cáo kèm đường dẫn từ chối nhận tin.

### Kênh bán

| Nhóm          | Đường dẫn                  | Ghi chú                                                                                                                                                      |
| ------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Quầy          | `/pos-profiles`            | Mỗi quầy có khách lẻ riêng, mức chênh lệch tiền mặt cho phép                                                                                                 |
| Ca            | `/pos-shifts`              | `open`, `current`, `cash-move`, `close` (nhập số thực đếm), `:id/approve`                                                                                    |
| Hóa đơn quầy  | `/pos-sales`               | `quote` (tính tiền giỏ hàng, không lưu), bán (giá lấy từ bảng giá), `:id/return`, `:id/cancel`                                                               |
| Gian hàng sàn | `/marketplace-shops`       | Ghép mã `:id/maps`, tính thử tồn `:id/stock-push`, đẩy thật `:id/stock-send`; kết nối `:id/connection`, `:id/connect-url`, `:id/connect`, kéo đơn `:id/pull` |
| Đơn sàn       | `/marketplace-orders`      | `ingest`, `status`, `:id/receive-return`, `summary`; lọc `needsMapping`, `unpaidOverdue`                                                                     |
| Đối soát sàn  | `/marketplace-settlements` | Nhập kỳ sàn trả tiền hoặc tự lấy 6:20 mỗi ngày (`/marketplace-shops/:id/settlements-pull`), so từng đơn                                                      |
| Nhà phân phối | `/distributors`            | Hồ sơ, gán điểm bán, `stock-moves`, `stock-report?from&to`                                                                                                   |
| Đơn bán ra    | `/distributor-orders`      | Tạo, `confirm` (kiểm tồn), `deliver`, `return`, `cancel`                                                                                                     |

- Quầy: một thu ngân một ca, một quầy một ca (chỉ mục duy nhất trong CSDL); không ca không bán; thu ngân không thấy số hệ thống khi ca đang mở; chênh lệch vượt mức phải ghi lý do; quản lý duyệt, không tự duyệt; giảm giá tay và hủy hóa đơn cần vai trò `QUAN_LY_CUA_HANG`; trả hàng hoàn đúng hình thức đã trả; gửi lại cùng `clientRef` không tạo trùng.
- Sàn: chống trùng theo gian hàng + mã đơn; mã chưa ghép vào hàng chờ, ghép xong tự giải phóng; trạng thái chỉ tiến, không lùi; sàn báo hoàn chỉ là "đang hoàn" tới khi kho nhận; giá trị bán = tiền hàng − người bán giảm, phí sàn ghi riêng; đơn không có khách dùng khách chung của gian hàng.
- Nhà phân phối: giao hàng từ đơn hàng công ty cho khách có hồ sơ nhà phân phối thì tự ghi nhập vào sổ tồn của họ; đơn bán ra không tạo doanh thu công ty; vượt tồn thì cảnh báo hoặc chặn theo cấu hình; điểm bán chỉ thuộc một nhà phân phối mỗi nhóm hàng tại một thời điểm, đơn ngoài địa bàn được đánh dấu.
- Cổng nhà phân phối `/portal` (QT-83), thưởng `/distributor-bonuses`, tài khoản cổng `/distributor-accounts`.
- Kết nối sàn: mã truy cập mã hóa AES-256-GCM; mốc kéo đơn chỉ tiến khi mọi đơn trong lượt đã ghi xong; mặt hàng không gửi số tồn thì giữ nguyên trên sàn.

### Nối Kho vận

Đặt `WMS_API_URL` và `WMS_SECRET` (cùng chuỗi với `Integration__Crm__Secret` bên Kho vận). Để trống thì CRM chạy riêng như trước.

Lần nối đầu: ở Kho vận chọn kho xuất cho đơn CRM và bấm Đồng bộ lại toàn bộ; ở CRM mở trang Nối Kho vận, bấm Gửi toàn bộ khách. Hàng nhập tay trước đó được ghép theo mã hàng.

| Chiều        | Nội dung                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| CRM gửi      | Khách hàng, đơn đã xác nhận hoặc bị hủy, phiếu trả đã duyệt, bán và trả tại quầy, đơn sàn                       |
| Kho vận gửi  | Danh mục hàng, tồn bán được theo kho, số giữ và số thiếu, phiếu xuất kèm giá vốn, kết quả nhận hàng trả         |
| Quản trị     | `/wms/status`, `/wms/inbox`, `/wms/outbox` (xem, thử lại, bỏ qua), `/wms/sync-customers`, `/products/:id/stock` |
| Cổng nhận về | `POST /api/public/integration/events`, kiểm chữ ký HMAC-SHA256, lệch giờ quá 5 phút thì từ chối                 |

- Sự kiện ghi cùng giao dịch với nghiệp vụ rồi mới gửi, nên máy kia tắt cũng không mất; gửi trùng, trễ hoặc sai thứ tự vẫn ra đúng số.
- Khi đã nối: mã, tên, đơn vị hàng do Kho vận giữ, CRM chỉ sửa thuế suất, giá vốn chuẩn, số tháng bảo hành; đơn đã chuyển sang Kho vận thì số giao do Kho vận báo, chỉ ghi tay được dòng dịch vụ.
- Đơn chỉ có dịch vụ và đơn xác nhận trước lúc nối vẫn ghi nhận giao bằng tay.
- Giao đủ hàng thì các dòng dịch vụ trong đơn coi như xong. Kho đảo phiếu xuất thì số giao trừ lại, đã có hóa đơn thì báo kế toán xử lý.
- Lãi gộp lấy giá vốn thật của phiếu xuất, chưa có thì lấy giá vốn chuẩn.
- Điều khoản trả ngay khi giao (`delivery_date`, 0 ngày) thì Kho vận thu hộ phần khách chưa trả. Tiền thu hộ về thì kế toán lập phiếu thu ở CRM như thường.
- Tồn đẩy lên sàn lấy từ Kho vận; bật tự đẩy ở từng gian hàng, 10 phút kiểm tra một lần.
- Quầy bán cần khai mã kho trùng với mã kho bên Kho vận; để trống thì dùng kho xuất mặc định.

### Tài chính

| Nhóm            | Đường dẫn                                                                        | Ghi chú                                                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hợp đồng        | `/contracts`                                                                     | Tạo từ báo giá đã chấp nhận hoặc nhập tay; `review`, `sign`, `terminate`, `renew`; ký xong không sửa                                                                          |
| Hóa đơn         | `/invoices`                                                                      | Giao hàng tự sinh đề nghị; `:id/issue` ghi số + ký hiệu (không trùng), tính hạn theo điều khoản, tự gắn tiền cọc; `aging`, `statement/:customerId`, `notes`, `collection-run` |
| Sai sót hóa đơn | `/invoices/:id/adjust`                                                           | Điều chỉnh tăng, giảm, thông tin hoặc thay thế; công nợ chỉ đổi khi hóa đơn mới có số; thay thế thì chuyển tiền đã thu sang                                                   |
| Mã VietQR       | `/invoices/qr/*`                                                                 | Tài khoản nhận tiền, mã cho hóa đơn và đơn; SePay báo đúng mã thì tự lập phiếu thu nếu đã bật                                                                                 |
| Phiếu thu       | `/payments`                                                                      | Gắn vào từng hóa đơn (QT-39), phần dư là trả trước; tiền cọc gắn `salesOrderId`; `allocate`, `cancel`                                                                         |
| Trả hàng        | `/sales-returns`                                                                 | Không vượt số đã giao (QT-38), giá trả = giá thực bán (QT-37); `approve` (không tự duyệt), `receive`, `complete` → hóa đơn giảm                                               |
| Hóa đơn điện tử | `/invoices/einvoice/config`, `/invoices/:id/einvoice/publish`, `preview`, `file` | Chưa rõ kết quả lần trước thì tra với nhà cung cấp trước khi gửi lại, để không phát hành hai lần                                                                              |
| Ngân hàng       | `/bank-transactions`                                                             | `import` sao kê, `:id/confirm` thành phiếu thu, `:id/ignore`, `:id/restore`; gợi ý theo mã chứng từ, khách, số tiền, kế toán quyết định                                       |
| Bút toán        | `/accounting-exports`                                                            | Excel hóa đơn, hóa đơn giảm, thu chi trong kỳ; không gồm bán tại quầy và đơn sàn                                                                                              |

- Hạn mức: nợ dự kiến = phần chưa xuất hóa đơn của đơn mở + hóa đơn chưa thu − tiền trả trước. Xác nhận đơn bị giữ khi vượt hạn mức hoặc có nợ quá hạn hơn `CREDIT_OVERDUE_HOLD_DAYS` ngày (QT-33).
- Tuổi nợ: sắp đến hạn 5 ngày tự nhắc; 1–30 ngày giao người phụ trách gọi; 31–60 báo trưởng nhóm; trên 60 báo kế toán trưởng. Mỗi mốc chỉ tạo việc một lần.

### Nhóm bán, chỉ tiêu, hoa hồng

| Nhóm     | Đường dẫn        | Ghi chú                                                                                                                                          |
| -------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nhóm bán | `/sales-teams`   | Một nhân viên chỉ thuộc một nhóm; trưởng nhóm thấy dữ liệu cả nhóm                                                                               |
| Chỉ tiêu | `/sales-targets` | Theo tháng, chỉ số `booked` / `revenue` / `collection` (QT-40); `progress` so với thời gian đã trôi                                              |
| Hoa hồng | `/commissions`   | `policies`; `splits/:orderId` (tổng 100%); `period/:period`; `lock` → `confirm` / `dispute` → `approve` → `export` Excel hoặc `send-hrm/:period` |

- Hoa hồng tính trên tiền thu trước thuế, tại ngày thu, theo chính sách áp ở ngày xác nhận đơn (QT-55). Kỳ đã khóa không sửa; khoản phát sinh sau vào kỳ mở kế tiếp (QT-54). Không tự duyệt (QT-56).

### Hoạt động, đi tuyến, RFM, tích điểm

| Nhóm            | Đường dẫn                        | Ghi chú                                                                                                                                                                |
| --------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hoạt động       | `/activities`                    | Hoàn thành phải có kết quả; cơ hội mở phải có việc kế tiếp (QT-43) — `opportunities-without-next`                                                                      |
| Tuyến           | `/routes`                        | Thứ trong tuần 1–7, tuần/2 tuần; `my-day`, `kpis?from&to`                                                                                                              |
| Viếng thăm      | `/visits`                        | `check-in` (xa hơn bán kính thì đánh dấu bất thường, không chặn — QT-41; lưu giờ máy và giờ chủ — QT-42; `clientRef` chống trùng), `:id/check-out` có ảnh              |
| Tệp             | `/files/upload`                  | Lưu đĩa `UPLOAD_DIR` hoặc S3, phục vụ ở `/files/...`                                                                                                                   |
| RFM             | `/rfm`                           | `run`, `runs`, `customers`, `customer/:id`; tự chạy ngày 1 hằng tháng                                                                                                  |
| Tích điểm       | `/loyalty`                       | Cộng khi đơn đã giao và thu đủ (QT-50), trả hàng trừ lại; điểm hết hạn, dùng điểm gần hết hạn trước (QT-51); quầy, báo giá và đơn hàng đổi điểm thành giảm giá (QT-52) |
| Hạng thành viên | `/membership`, `/customer-tiers` | Xét mỗi ngày theo doanh số 12 tháng, có thể xếp tay                                                                                                                    |
| Lịch cá nhân    | `/my-calendar`                   | Nối Google hoặc Outlook, việc cần làm đồng bộ hai chiều                                                                                                                |

### Báo cáo và phạm vi dữ liệu

- `/reports`: `overview` (doanh số chốt, doanh thu, tiền thu tách riêng — QT-40, lãi gộp), `monthly`, `by-employee`, `funnel`, `forecast-accuracy`, `forecast-snapshot`, `support`, `retention`, `campaigns` (ROI, chi phí/khách mới), `clv`.
- `/exports/customers`: chỉ vai trò được phép, mọi lần xuất ghi nhật ký (QT-57); `/exports/log`.
- Phạm vi dữ liệu (QT-58) kiểm ở máy chủ: nhân viên kinh doanh chỉ thấy khách, tiềm năng, cơ hội, báo giá, đơn của mình; trưởng nhóm thấy cả nhóm.
- Chiến dịch có ngân sách phải được giám đốc duyệt (không tự duyệt) trước khi chạy; ghi chi phí thực tế.
- Nhân viên mới nhận mật khẩu tạm ngẫu nhiên, đăng nhập lần đầu phải đổi (`mustChangePassword`); mật khẩu mới tối thiểu 8 ký tự gồm chữ và số.

### Nối Core Platform

Bật khi có `CORE_URL`, `CORE_CLIENT_ID`, `CORE_CLIENT_SECRET`. Bỏ trống thì không đường dẫn nào dưới đây hoạt động.

| Đường dẫn                                                      | Dùng để                                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `/api/auth/core/*`                                             | Đăng nhập một lần qua Core                                               |
| `/api/core/v1/users/sync`, `/privacy/*`                        | Core đồng bộ, khóa tài khoản; tìm, hạn chế, xóa dữ liệu cá nhân          |
| `/api/core/v1/approvals`                                       | Báo giá, đơn giữ, trả hàng, gộp hồ sơ, chiến dịch chờ duyệt              |
| `/api/core/v1/search`, `/metrics`, `/datasets`                 | Tìm kiếm chung, chỉ số, dữ liệu báo cáo, theo đúng phạm vi của người gọi |
| `/api/admin/{customers,leads,opportunities}/:id/custom-fields` | Trường tùy chỉnh khai ở Core                                             |
| `/api/admin/{quotations,sales-orders}/:id/print`               | Bản in theo mẫu ở Core                                                   |

### Các nhóm khác

| Nhóm                | Đường dẫn                                                                                                      | Ghi chú                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Thiết lập tiềm năng | `/lead-rules`, `/web-forms`                                                                                    | Chấm điểm, chia tự động; quá hạn liên hệ thì báo quản lý rồi thu hồi (QT-15) |
| Bể cơ hội           | `/opportunities/pool`                                                                                          | Cơ hội bỏ quên (QT-26)                                                       |
| Gộp hồ sơ           | `/customer-merges`                                                                                             | Đề nghị, duyệt, chuyển toàn bộ chứng từ                                      |
| Bảo hành            | `/warranties`, `/warranty-claims`                                                                              | Theo số sê-ri                                                                |
| Thông báo           | `/notifications`                                                                                               | Hộp thông báo của từng người, đẩy qua Expo                                   |
| Tổng đài            | `/calls`, `/call-lists`, `/call-settings`                                                                      | Cuộc nhỡ tự tạo việc gọi lại; ghi âm hết hạn tự xóa                          |
| Tiếp thị tự động    | `/automations`, `/ab-tests`, `/attribution`                                                                    | Kịch bản có phiên bản; mọi tin vẫn qua cổng kiểm tra đồng ý                  |
| Bàn giao            | `/employees/:id/handover`                                                                                      | Chuyển mọi việc trước khi khóa tài khoản                                     |
| Công khai           | `/api/public/...`: `forms/:key`, `t/:id/:index`, `u/:id`, `calls/events`, `marketplace/callback`, `bank/sepay` | Không cần đăng nhập; sự kiện tổng đài phải có `x-webhook-secret`             |

Giá vốn và lãi gộp bị ẩn khỏi phản hồi với vai trò không được xem (`HideCostInterceptor`).

## Kiểm tra

```bash
yarn typecheck
yarn test
yarn build
```

GitHub Actions chạy cả ba lệnh, sau đó chạy migration trên cơ sở dữ liệu trống và kiểm tra entity không lệch với migration.

## Các phân hệ khác trong bộ THOHO ERP

- Core Platform: [thoho-core-api](https://github.com/HoangHoan04/coreplatform-api), [thoho-core-admin](https://github.com/HoangHoan04/coreplatform-admin)
- HRM: [thoho-hrm-api](https://github.com/HoangHoan04/hrm-api), [thoho-hrm-admin](https://github.com/HoangHoan04/hrm-admin), [thoho-hrm-mobile](https://github.com/HoangHoan04/hrm-mobile)
- WMS: [thoho-wms-api](https://github.com/HoangHoan04/wms-api), [thoho-wms-admin](https://github.com/HoangHoan04/wms-admin)
