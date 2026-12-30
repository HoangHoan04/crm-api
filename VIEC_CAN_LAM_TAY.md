# Việc cần làm tay

Phần code của 3 repo (thoho-crm-api, thoho-crm-admin, thoho-crm-mobile) đã xong theo cả 16 quy trình trong tài liệu nghiệp vụ CRM. Đây là tệp duy nhất gom mọi việc còn lại cho người làm. Dưới đây là những việc code không tự làm được: cần tài khoản, hợp đồng với bên thứ ba, quyết định của công ty, hoặc thử trên máy thật.

Đánh dấu `[x]` khi làm xong.

---

## 1. Trước khi chạy thật (bắt buộc)

- [ ] **Đổi mật khẩu quản trị.** Tài khoản `admin` đang dùng `Admin@12345`.
- [ ] **Xóa tài khoản và dữ liệu thử nghiệm.** Các tài khoản NVKD01, TN01, KT01, CS01, MK01, DPO01, TNG01, TNG02, QLCH01, SAN01, KENH01 đều dùng mật khẩu `123456`. Khách "Công ty TNHH Minh Phát (ví dụ)", các đơn, hóa đơn, phiếu thu, tuyến "Tuyến Q1" là dữ liệu chạy thử. Cách gọn nhất là tạo CSDL mới rồi chạy migration.
- [ ] **Đặt các khóa bí mật thật** trong `.env` của máy chủ: khóa JWT, mật khẩu PostgreSQL, Redis. Không dùng giá trị trong `.env.example`.
- [ ] **Chỉ bật lịch tự chạy ở một máy chủ.** Nhắc nợ, nhắc gia hạn hợp đồng, phân nhóm RFM, hết hạn điểm và chụp dự báo chạy ngay trong tiến trình API. Nếu chạy 2 bản API trở lên, đặt các biến dưới đây thành `true` ở các bản còn lại để không tạo việc trùng:
      `COLLECTION_CRON_DISABLED`, `CONTRACT_CRON_DISABLED`, `RFM_MONTHLY_DISABLED`, `LOYALTY_EXPIRE_DISABLED`, `SLA_MONITOR_DISABLED`, `LEAD_MONITOR_DISABLED`, `AUTOMATION_DISABLED`, `PUSH_DISABLED`, `MARKETPLACE_SYNC_DISABLED`. Các tác vụ mới của v2 tự khóa, không cần đặt gì.
- [ ] **Chạy migration trên CSDL thật:** `yarn migration:run`. Mỗi lần cập nhật bản mới đều phải chạy lại lệnh này. Sao lưu trước khi chạy.
- [ ] **Bật HTTPS** cho API và trang quản trị; giới hạn CORS đúng tên miền trang quản trị.
- [ ] **Sao lưu CSDL hằng ngày** và thử khôi phục một lần.
- [ ] **Theo dõi lỗi và nhật ký** (ví dụ Sentry, Grafana/Loki), cảnh báo khi API ngừng.

## 2. Biến môi trường cần đặt

| Biến                                                                                        | Ý nghĩa                                                                                                                                    | Mặc định                           |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| `CREDIT_OVERDUE_HOLD_DAYS`                                                                  | Khách có nợ quá hạn hơn số ngày này thì đơn mới bị tạm giữ                                                                                 | 30                                 |
| `UPLOAD_DIR`                                                                                | Thư mục lưu ảnh check-in, tệp đính kèm                                                                                                     | `uploads`                          |
| `UPLOAD_MAX_MB`                                                                             | Dung lượng tối đa một tệp                                                                                                                  | 10                                 |
| `PUBLIC_BASE_URL`                                                                           | Địa chỉ công khai của API, dùng để tạo đường dẫn ảnh                                                                                       | `http://localhost:4041`            |
| `SUPPORT_MANAGER_EMAIL`                                                                     | Email nhận cảnh báo phiếu quá hạn                                                                                                          | trống                              |
| `TICKET_REOPEN_DAYS`                                                                        | Số ngày khách được mở lại phiếu                                                                                                            | 7                                  |
| `LEAD_FIRST_CONTACT_HOURS`, `LEAD_RECALL_HOURS`                                             | Hạn liên hệ lần đầu; quá thêm bao lâu thì thu hồi và chia lại                                                                              | 24, 24                             |
| `OPPORTUNITY_STALE_DAYS`, `OPPORTUNITY_POOL_GRACE_DAYS`                                     | Cơ hội bỏ quên bao nhiêu ngày thì nhắc; thêm bao nhiêu ngày thì vào bể chung                                                               | 30, 7                              |
| `SMTP_HOST`, `EMAIL_VALIDATE_ACCOUNT`, `EMAIL_VALIDATE_PASSWORD`, `EMAIL_FROM`              | Gửi email thật                                                                                                                             | trống                              |
| `SMS_GATEWAY_URL`, `SMS_GATEWAY_TOKEN`, `ZALO_GATEWAY_URL`, `ZALO_GATEWAY_TOKEN`            | Cổng gửi SMS, Zalo                                                                                                                         | trống                              |
| `CALL_GATEWAY_URL`, `CALL_GATEWAY_TOKEN`, `CALL_WEBHOOK_SECRET`                             | Tổng đài                                                                                                                                   | trống                              |
| `EXPO_ACCESS_TOKEN`                                                                         | Chỉ cần khi bật bảo mật thông báo đẩy ở tài khoản Expo                                                                                     | trống                              |
| `INTEGRATION_SECRET`                                                                        | Khóa mã hóa mã truy cập của sàn, Facebook, Zalo và lịch. Đặt chuỗi ngẫu nhiên dài, đổi khóa thì phải kết nối lại tất cả                    | dùng `KEY_SECRET`                  |
| `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY`                                                   | Ứng dụng Shopee                                                                                                                            | trống                              |
| `LAZADA_APP_KEY`, `LAZADA_APP_SECRET`                                                       | Ứng dụng Lazada                                                                                                                            | trống                              |
| `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET`, `TIKTOK_SERVICE_ID`                                  | Ứng dụng TikTok Shop                                                                                                                       | trống                              |
| `EINVOICE_PROVIDER` và `EINVOICE_VIETTEL_*` hoặc `EINVOICE_GATEWAY_*`                       | Hóa đơn điện tử                                                                                                                            | trống                              |
| `EINVOICE_ZERO_VAT_CODE`                                                                    | Cách gửi thuế suất 0: `0`, `-2` (không chịu thuế), `-1` (không kê khai)                                                                    | 0                                  |
| `WMS_API_URL`, `WMS_SECRET`                                                                 | Nối Kho vận                                                                                                                                | trống                              |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                    | Thông báo trình duyệt cho trang quản trị. Tạo khóa bằng `npx web-push generate-vapid-keys`, `VAPID_SUBJECT` là `mailto:` email của công ty | trống                              |
| `FB_APP_SECRET`, `FB_VERIFY_TOKEN`                                                          | Hộp thư chung: ứng dụng Meta                                                                                                               | trống                              |
| `ZALO_APP_ID`, `ZALO_APP_SECRET`, `ZALO_OA_SECRET`                                          | Hộp thư chung: ứng dụng Zalo                                                                                                               | trống                              |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TENANT` | Lịch Google và Outlook                                                                                                                     | trống                              |
| `HRM_API_URL`, `HRM_API_KEY`                                                                | Gửi hoa hồng sang bảng lương HRM                                                                                                           | trống                              |
| `RECORDING_PRIVATE_HOSTS`                                                                   | Tên máy chủ ghi âm nằm trong mạng nội bộ, dùng khi chấm điểm cuộc gọi                                                                      | trống                              |
| `SEPAY_WEBHOOK_SECRET` hoặc `SEPAY_API_KEY`                                                 | Nhận giao dịch ngân hàng từ SePay                                                                                                          | trống                              |
| `ACC_RECEIVABLE`, `ACC_REVENUE`, `ACC_RETURNS`, `ACC_VAT_OUT`, `ACC_CASH`, `ACC_BANK`       | Tài khoản khi xuất bút toán                                                                                                                | 131, 5111, 5212, 33311, 1111, 1121 |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`                   | Lưu tệp trên S3 hoặc MinIO                                                                                                                 | trống                              |
| `EXPO_PUBLIC_API_URL` (thoho-crm-mobile)                                                    | Địa chỉ API cho app                                                                                                                        | `http://localhost:4041`            |
| `VITE_API_BASE_URL` (thoho-crm-admin)                                                       | Địa chỉ API cho trang quản trị                                                                                                             |                                    |

## 3. Kết nối với hệ thống bên ngoài (cần hợp đồng hoặc tài khoản)

Code đã viết xong cho mọi mục dưới đây trừ Chấm công, điền biến môi trường là dùng được. Phần sàn, hóa đơn điện tử và SePay viết theo tài liệu công khai của họ, mới thử với máy chủ giả lập, nên phải thử với tài khoản thật trước khi dùng cho khách.

- [ ] **Email:** điền `SMTP_HOST` và tài khoản gửi. Cấu hình SPF, DKIM cho tên miền để thư không vào mục rác. Chưa điền thì tin chỉ được ghi nhật ký với mã `local-…`, không tới khách.
- [ ] **SMS thương hiệu, Zalo ZNS:** đăng ký tên thương hiệu và mẫu tin với nhà cung cấp. Hệ thống gửi POST `{ to, content, reference }` kèm `Authorization: Bearer <token>`, chờ trả `{ id }`. Nhà cung cấp dùng định dạng khác thì cần một dịch vụ trung gian nhỏ hoặc sửa `message-provider.service.ts`.
- [ ] **Tổng đài:** thuê đầu số và máy lẻ. Lệnh gọi ra là POST `{ extension, to, reference }` tới `CALL_GATEWAY_URL`. Yêu cầu nhà cung cấp gửi sự kiện về `https://<api>/api/public/calls/events`, kèm header `x-webhook-secret` bằng `CALL_WEBHOOK_SECRET`. Mỗi sự kiện là JSON `{ callId, event, direction, phone, extension, at, recordingUrl }`, với `event` là `ringing`, `answered`, `ended` hoặc `recording`. Chưa có tổng đài thì màn Bàn gọi vẫn tra số và ghi cuộc gọi bằng tay được.
- [ ] **Hóa đơn điện tử, dùng Viettel S-Invoice:** xin tài khoản API, mẫu số và ký hiệu hóa đơn. Đặt `EINVOICE_PROVIDER=viettel` và các biến `EINVOICE_VIETTEL_*`. Phát hành thử trên môi trường thử của họ (đổi `EINVOICE_VIETTEL_URL`) và để kế toán xem bản PDF trước khi chạy thật, vì hóa đơn đã phát hành không xóa được.
- [ ] **Hóa đơn điều chỉnh, thay thế qua Viettel:** thử đủ bốn loại (giảm, tăng, sửa thông tin, thay thế) trên môi trường thử, xem PDF trước. Dấu của số tiền khi điều chỉnh giảm và câu dẫn tới hóa đơn gốc viết theo tài liệu công khai, chưa thử với Viettel thật.
- [ ] **Hóa đơn điện tử, dùng nhà cung cấp khác (VNPT, MISA, BKAV…):** cần một dịch vụ trung gian nhỏ, định dạng ghi trong `src/modules/finance/einvoice.provider.ts`. Đặt `EINVOICE_PROVIDER=gateway`, `EINVOICE_GATEWAY_URL`. Chưa nối thì kế toán vẫn ghi số bằng tay như trước.
- [ ] **Kho vận (WMS):** đặt `WMS_API_URL`, `WMS_SECRET` ở CRM và `Integration__Crm__BaseUrl`, `Integration__Crm__Secret` ở Kho vận, hai chuỗi bí mật giống nhau. Khai cùng một mã cho hàng đã có ở cả hai bên trước khi nối, vì hàng được ghép theo mã. Bên Kho vận chọn kho xuất cho đơn CRM rồi bấm Đồng bộ lại toàn bộ, bên CRM bấm Gửi toàn bộ khách ở trang Nối Kho vận. Khai mã kho cho từng quầy bán. Đơn xác nhận trước lúc nối vẫn ghi giao bằng tay cho xong.
- [ ] **Kế toán:** vào Thu tiền › Xuất bút toán để lấy tệp Excel. Nếu phần mềm của công ty đòi đúng thứ tự cột riêng thì cần mẫu nhập của họ để sửa code.
- [ ] **Ngân hàng, tự động:** đăng ký SePay và nối tài khoản ngân hàng, tạo webhook gọi về `https://<api>/api/public/bank/sepay`, chọn xác thực bằng chữ ký rồi đặt khóa vào `SEPAY_WEBHOOK_SECRET` (hoặc khóa API vào `SEPAY_API_KEY`).
- [ ] **Mã VietQR:** vào Tài chính & công nợ › Hóa đơn › Tài khoản VietQR, khai tài khoản nhận tiền, rồi quét thử bằng app ngân hàng và kiểm tra tên người nhận. Muốn tự lập phiếu thu thì nối SePay ở mục trên và bật ô tương ứng.
- [ ] **Thông báo trình duyệt:** tạo khóa VAPID (mục 2), trang quản trị phải chạy HTTPS. Mỗi người bấm chuông rồi bật thông báo trên máy của mình.
- [ ] **Ngân hàng, nhập tay:** không cần đăng ký gì. Tải sao kê .xlsx hoặc .csv rồi nhập ở Tài chính & công nợ › Giao dịch ngân hàng. Thử một tệp thật của từng ngân hàng, vì mỗi nơi đặt tên cột một kiểu.
- [ ] **Shopee, Lazada, TikTok Shop:** đăng ký tài khoản nhà phát triển và tạo ứng dụng loại quản lý đơn và sản phẩm: [Shopee](https://open.shopee.com), [Lazada](https://open.lazada.com), [TikTok Shop](https://partner.tiktokshop.com). Khai địa chỉ nhận kết quả là `https://<api>/api/public/marketplace/callback`, đặt mã ứng dụng vào biến môi trường, rồi vào Kênh bán › Gian hàng sàn, mở gian hàng và bấm Kết nối.
- [ ] **Tiki:** lấy Client ID, Client Secret của gian hàng ở [Tiki Open](https://open.tiki.vn), nhập thẳng ở trang chi tiết gian hàng. Muốn đẩy tồn thì điền thêm mã kho của Tiki.
- [ ] **Sau khi kết nối mỗi sàn:** kéo thử, đối chiếu vài đơn (số lượng, giá, giảm giá, trạng thái) với trang người bán; đẩy tồn thử một mã rồi mới làm hàng loạt. Đối chiếu kỳ trả tiền đầu tiên với sao kê ngân hàng rồi mới bật tự lấy.
- [ ] **Quyền đọc tài chính trên ứng dụng sàn:** xin thêm quyền này ở Shopee, Lazada, TikTok Shop để tự lấy bảng trả tiền, rồi kết nối lại gian hàng. Tiki không có nên vẫn nhập tệp.
- [ ] **Facebook:** tạo ứng dụng Meta loại doanh nghiệp, khai webhook `https://<api>/api/public/inbox/facebook` với chuỗi trùng `FB_VERIFY_TOKEN`, đăng ký nhận tin nhắn và khách từ quảng cáo (`messages`, `leadgen`), gửi Meta duyệt quyền. Sau đó vào Chăm sóc khách hàng › Kênh chat để nối trang.
- [ ] **Zalo OA:** tạo ứng dụng Zalo gắn với OA, khai webhook `https://<api>/api/public/inbox/zalo` và địa chỉ quay về `https://<api>/api/public/inbox/zalo/callback`, rồi nối ở Kênh chat. Trả lời ngoài khung giờ Zalo cho phép có thể mất phí.
- [ ] **Chat website:** vào Kênh chat, tạo ô chat rồi dán đoạn mã vào trang web công ty.
- [ ] **Lịch Google và Outlook:** tạo ứng dụng ở Google Cloud và Microsoft Entra, khai địa chỉ quay về `<địa chỉ trang quản trị>/engagement/calendar`, đặt `GOOGLE_*`, `MS_*`. Ứng dụng Google cho người ngoài công ty phải được Google duyệt.
- [ ] **Trợ lý AI:** nối Core trước, rồi ở Core khai khóa AI và ba mục đích `chat-default`, `document-reader`, `speech-to-text`. Sau đó bật từng tính năng ở Cài đặt › Trợ lý AI. Thử vài khách, vài cuộc gọi để xem chất lượng trước khi mở cho cả công ty.
- [ ] **Bảng lương HRM:** tạo khóa ở HRM, mục Tích hợp, đặt `HRM_API_URL`, `HRM_API_KEY`. Mã nhân viên hoặc email hai bên phải trùng nhau. Kỳ hoa hồng đã duyệt sẽ có nút Gửi sang HRM.
- [ ] **Lưu ảnh:** mặc định lưu trên đĩa máy chủ API. Khi chạy nhiều máy chủ hoặc dùng container, tạo kho S3 hoặc MinIO rồi đặt các biến `S3_*`. Ảnh cũ trên đĩa vẫn xem được chừng nào còn thư mục cũ.
- [ ] **Nối Core Platform (tùy chọn):** ở Core tạo ứng dụng cho CRM, khai địa chỉ quay về `<địa chỉ API CRM>/api/auth/core/callback`, rồi đặt `CORE_URL`, `CORE_CLIENT_ID`, `CORE_CLIENT_SECRET`, `CORE_REDIRECT_URI`, `ADMIN_WEB_URL` cho crm-api. Nối xong thì đăng nhập bằng tài khoản Core, việc chờ duyệt và thông báo hiện ở Core, trường tùy chỉnh và mẫu in khai ở Core. Bỏ trống thì CRM chạy như cũ. Tài khoản do Core tạo chưa có mật khẩu riêng nên chưa vào được app điện thoại; quản trị đặt mật khẩu cho người cần dùng app.
- [ ] **Chấm công (HRM):** nếu muốn lấy check-in đi tuyến làm công, cần nối với hệ thống nhân sự.

## 4. Dữ liệu danh mục công ty phải nhập

- [ ] **Lịch làm việc và ngày lễ năm 2027** (Tết Nguyên đán, Giỗ Tổ, 30/4, 1/5, 2/9). Thời hạn SLA và hạn phản hồi yêu cầu dữ liệu cá nhân tính theo lịch này.
- [ ] **Điều khoản thanh toán** thật (số ngày nợ, tính từ ngày hóa đơn hay ngày giao).
- [ ] **Bảng giá, hàng hóa, giá vốn.**
- [ ] **Hạn mức nợ** từng khách và mức kiểm soát (cảnh báo / chặn).
- [ ] **Chính sách hoa hồng thật.** Đang có mẫu "3% tiền thu trước thuế từ 01/01/2026"; vào Chỉ tiêu & hoa hồng → Hoa hồng → Chính sách mới.
- [ ] **Chương trình tích điểm thật.** Đang có mẫu "100.000 đ = 1 điểm, 1 điểm = 1.000 đ, hết hạn sau 12 tháng"; vào Chăm sóc & đi tuyến → Tích điểm.
- [ ] **Nhóm bán hàng và trưởng nhóm.** Phạm vi dữ liệu dựa vào đây: nhân viên chỉ thấy khách của mình, trưởng nhóm thấy cả nhóm.
- [ ] **Quy tắc chia và chấm điểm tiềm năng:** Bán hàng › Thiết lập tiềm năng. Đã có sẵn 6 dấu hiệu chấm điểm; quy tắc chia phải tự tạo theo khu vực, ngành hàng, nguồn.
- [ ] **Biểu mẫu web:** tạo biểu mẫu ở cùng màn đó, bấm "Lấy mã" rồi dán vào trang web công ty.
- [ ] **Máy lẻ của nhân viên, câu báo ghi âm, số ngày giữ ghi âm:** Tổng đài › Thiết lập tổng đài.
- [ ] **Số tháng bảo hành** trên từng mặt hàng, để hệ thống tự tính ngày hết hạn.
- [ ] **Chính sách thưởng nhà phân phối** và **tài khoản cổng** cho từng nhà phân phối: Kênh bán › Thưởng nhà phân phối, và trang chi tiết nhà phân phối. Gửi mật khẩu tạm cho họ qua kênh riêng.
- [ ] **Kịch bản tiếp thị tự động:** viết nội dung tin, chạy thử với vài người trong công ty rồi mới phát hành.
- [ ] **Cách ghi công chiến dịch:** thống nhất dùng một cách khi báo cáo (Tiếp thị tự động › Ghi công chiến dịch).
- [ ] **Thông tin công ty** (tên, địa chỉ, logo) ở Cài đặt › Thông tin công ty, hiện trên báo giá trực tuyến và trang trợ giúp. `PUBLIC_BASE_URL` phải là địa chỉ khách mở được.
- [ ] **Khuyến mại, hạng thành viên, bài hướng dẫn và câu trả lời mẫu, khảo sát NPS:** nhập nội dung thật.
- [ ] **Tài khoản cổng cho khách hàng:** cấp ở trang chi tiết khách hàng. Gửi mật khẩu tạm qua kênh riêng.
- [ ] **Vai trò người dùng.** Mỗi nhân viên gán đúng một hoặc vài vai trò (NHAN_VIEN_KD, TRUONG_NHOM, KE_TOAN_CONG_NO, GIAM_DOC, CSKH, MARKETING, BAO_VE_DU_LIEU…). Nhân viên mới nhận mật khẩu tạm và phải đổi khi đăng nhập lần đầu.
- [ ] **Tuyến đi và tọa độ điểm bán.** Tọa độ có thể tự lưu ở lần check-in đầu tiên; nên rà lại cho đúng.
- [ ] **Chỉ tiêu tháng** cho công ty, nhóm, nhân viên.
- [ ] **Giờ làm việc đúng thực tế của đội đi tuyến.** App và máy chủ không lưu vị trí ngoài giờ trong lịch làm việc; lịch sai thì mất vị trí của lượt ghé hợp lệ. Hệ thống dùng lịch đang hoạt động được tạo sớm nhất.
- [ ] **Quy tắc gửi tin** (giờ được gửi, số tin tối đa mỗi ngày) theo quy định hiện hành.

## 5. Cần người có chuyên môn xác nhận

- [ ] **Luật sư hoặc người phụ trách dữ liệu cá nhân:** rà thời hạn phản hồi yêu cầu của chủ thể dữ liệu, cách tính ngày (ngày làm việc hay ngày lịch), mẫu câu xin đồng ý.
- [ ] **Quy định chống tin rác:** giờ gửi quảng cáo, số tin mỗi ngày, cách từ chối nhận tin.
- [ ] **Kế toán trưởng:** thời điểm lập hóa đơn (code đang lập đề nghị khi giao hàng, như tài liệu nghiệp vụ), cách xử lý hóa đơn điều chỉnh giảm khi trả hàng, cách tính hoa hồng trên tiền thu trước thuế.
- [ ] **Kế toán trưởng, phần mới:** các tài khoản trong tệp bút toán có đúng chế độ kế toán của công ty không; hàng thuế suất 0 gửi hóa đơn điện tử theo cách nào (`EINVOICE_ZERO_VAT_CODE`); bán tại quầy và đơn sàn đang không nằm trong tệp bút toán, cần hạch toán ra sao.
- [ ] **Kế toán trưởng, hóa đơn sai sót:** xác nhận khi nào dùng điều chỉnh, khi nào dùng thay thế, và cách hạch toán hóa đơn điều chỉnh giảm (code đang ghi giảm thẳng tài khoản doanh thu; riêng trả hàng dùng tài khoản hàng bán bị trả lại).
- [ ] **Ghi âm cuộc gọi:** luật sư duyệt câu báo ghi âm và thời hạn lưu.
- [ ] **Dùng AI với dữ liệu khách:** luật sư rà việc gửi lời thoại cuộc gọi, ảnh danh thiếp cho nhà cung cấp AI, nhất là khi máy chủ của họ ở nước ngoài. Chưa rà xong thì để tắt.
- [ ] **Thông báo cho nhân viên đi tuyến bằng văn bản** rằng app lấy vị trí khi họ bấm check-in, chỉ trong giờ làm việc (QT-44).

## 6. Phần code còn giới hạn (làm sau nếu cần)

- Hủy phiếu thu đã tính vào kỳ hoa hồng đã khóa bị chặn (chủ ý); phải lập phiếu chi hoàn hoặc điều chỉnh ở kỳ sau.
- Khi mất mạng, quầy bán và đơn điểm bán dùng giá, danh mục đã tải lúc còn mạng. Quầy phải mở ca khi còn mạng, và không đóng được ca khi còn hóa đơn chưa gửi.
- Chưa nối Kho vận thì tồn đẩy lên sàn nhập tay và lãi gộp dùng giá vốn trên danh mục hàng.
- Báo giá vẫn tính lãi theo giá vốn chuẩn nhập ở CRM; giá vốn thật chỉ có sau khi xuất kho.
- Kho vận đảo phiếu xuất sau khi đã phát hành hóa đơn điện tử: CRM báo cho kế toán, việc sửa hóa đơn làm bằng tay.

## 7. Cài app lên điện thoại

- [ ] Bản v2 có thêm phần đọc danh thiếp và câu xin quyền máy ảnh mới, nên phải build và cài lại app.
- [ ] Tạo tài khoản Expo, cài `eas-cli`, chạy `eas build -p android` để có tệp cài Android.
- [ ] **Thông báo đẩy:** chạy `eas init` trong thoho-crm-mobile để có mã dự án (`extra.eas.projectId` trong `app.json`); tạo dự án Firebase, tải `google-services.json`, khai `android.googleServicesFile` và nạp khóa FCM V1 bằng `eas credentials`. iOS thì để EAS tạo khóa APNs. Chưa làm bước này app vẫn chạy, chỉ xem được thông báo trong app. Expo Go trên Android không nhận được thông báo đẩy, phải dùng bản cài.
- [ ] iOS cần tài khoản Apple Developer (trả phí) rồi `eas build -p ios`.
- [ ] Đặt `EXPO_PUBLIC_API_URL` trỏ tới máy chủ thật (HTTPS) trước khi build.

## 8. Thử bằng tay trước khi dùng

- [ ] Chạy lại ví dụ xuyên suốt trong tài liệu nghiệp vụ với dữ liệu thật: đơn vượt hạn mức → cọc → mở giữ → giao → ghi số hóa đơn → trả 2 máy → thu tiền → hoa hồng → khóa kỳ → duyệt → xuất tệp lương.
- [ ] Thử trên điện thoại thật (mới thử bản web của app): cấp quyền vị trí, máy ảnh, thông báo; tắt mạng, check-in, lấy đơn, chụp ảnh, check-out, rồi bật mạng lại.
- [ ] Bán tại quầy, rút dây mạng, bán tiếp vài hóa đơn, cắm lại và đối chiếu.
- [ ] Gửi thử một email có đường dẫn từ chối nhận tin; gọi thử một cuộc qua tổng đài thật.
- [ ] Đăng nhập cổng bằng một tài khoản khách thử: xem đơn, quét mã trả tiền, gửi yêu cầu, rồi trả lời từ trang quản trị.
- [ ] Mở đường dẫn báo giá trực tuyến trên điện thoại và bấm chấp nhận.
- [ ] In thử đối chiếu công nợ gửi khách.
- [ ] Đăng nhập bằng từng vai trò, kiểm tra menu và dữ liệu nhìn thấy đúng phạm vi.
