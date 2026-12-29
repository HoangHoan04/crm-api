# Việc cần làm tay

Phần code của 3 repo (thoho-crm-api, thoho-crm-admin, thoho-crm-mobile) đã xong theo cả 16 quy trình trong tài liệu nghiệp vụ CRM. Đây là tệp duy nhất gom mọi việc còn lại cho người làm. Dưới đây là những việc code không tự làm được: cần tài khoản, hợp đồng với bên thứ ba, quyết định của công ty, hoặc thử trên máy thật.

Đánh dấu `[x]` khi làm xong.

---

## 1. Trước khi chạy thật (bắt buộc)

- [ ] **Đổi mật khẩu quản trị.** Tài khoản `admin` đang dùng `Admin@12345`.
- [ ] **Xóa tài khoản và dữ liệu thử nghiệm.** Các tài khoản NVKD01, TN01, KT01, CS01, MK01, DPO01, TNG01, TNG02, QLCH01, SAN01, KENH01 đều dùng mật khẩu `123456`. Khách "Công ty TNHH Minh Phát (ví dụ)", các đơn, hóa đơn, phiếu thu, tuyến "Tuyến Q1" là dữ liệu chạy thử. Cách gọn nhất là tạo CSDL mới rồi chạy migration.
- [ ] **Đặt các khóa bí mật thật** trong `.env` của máy chủ: khóa JWT, mật khẩu PostgreSQL, Redis. Không dùng giá trị trong `.env.example`.
- [ ] **Chỉ bật lịch tự chạy ở một máy chủ.** Nhắc nợ, nhắc gia hạn hợp đồng, phân nhóm RFM, hết hạn điểm và chụp dự báo chạy ngay trong tiến trình API. Nếu chạy 2 bản API trở lên, đặt các biến dưới đây thành `true` ở các bản còn lại để không tạo việc trùng:
  `COLLECTION_CRON_DISABLED`, `CONTRACT_CRON_DISABLED`, `RFM_MONTHLY_DISABLED`, `LOYALTY_EXPIRE_DISABLED`, `SLA_MONITOR_DISABLED`, `LEAD_MONITOR_DISABLED`, `AUTOMATION_DISABLED`, `PUSH_DISABLED`.
- [ ] **Chạy migration trên CSDL thật:** `yarn migration:run`. Bản này thêm 2 migration (cổng nhà phân phối, tổng đài, tiếp thị tự động, thông báo, bảo hành). Sao lưu trước khi chạy.
- [ ] **Bật HTTPS** cho API và trang quản trị; giới hạn CORS đúng tên miền trang quản trị.
- [ ] **Sao lưu CSDL hằng ngày** và thử khôi phục một lần.
- [ ] **Theo dõi lỗi và nhật ký** (ví dụ Sentry, Grafana/Loki), cảnh báo khi API ngừng.

## 2. Biến môi trường cần đặt

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `CREDIT_OVERDUE_HOLD_DAYS` | Khách có nợ quá hạn hơn số ngày này thì đơn mới bị tạm giữ | 30 |
| `UPLOAD_DIR` | Thư mục lưu ảnh check-in, tệp đính kèm | `uploads` |
| `UPLOAD_MAX_MB` | Dung lượng tối đa một tệp | 10 |
| `PUBLIC_BASE_URL` | Địa chỉ công khai của API, dùng để tạo đường dẫn ảnh | `http://localhost:4041` |
| `SUPPORT_MANAGER_EMAIL` | Email nhận cảnh báo phiếu quá hạn | trống |
| `TICKET_REOPEN_DAYS` | Số ngày khách được mở lại phiếu | 7 |
| `LEAD_FIRST_CONTACT_HOURS`, `LEAD_RECALL_HOURS` | Hạn liên hệ lần đầu; quá thêm bao lâu thì thu hồi và chia lại | 24, 24 |
| `OPPORTUNITY_STALE_DAYS`, `OPPORTUNITY_POOL_GRACE_DAYS` | Cơ hội bỏ quên bao nhiêu ngày thì nhắc; thêm bao nhiêu ngày thì vào bể chung | 30, 7 |
| `SMTP_HOST`, `EMAIL_VALIDATE_ACCOUNT`, `EMAIL_VALIDATE_PASSWORD`, `EMAIL_FROM` | Gửi email thật | trống |
| `SMS_GATEWAY_URL`, `SMS_GATEWAY_TOKEN`, `ZALO_GATEWAY_URL`, `ZALO_GATEWAY_TOKEN` | Cổng gửi SMS, Zalo | trống |
| `CALL_GATEWAY_URL`, `CALL_GATEWAY_TOKEN`, `CALL_WEBHOOK_SECRET` | Tổng đài | trống |
| `EXPO_ACCESS_TOKEN` | Chỉ cần khi bật bảo mật thông báo đẩy ở tài khoản Expo | trống |
| `EXPO_PUBLIC_API_URL` (thoho-crm-mobile) | Địa chỉ API cho app | `http://localhost:4041` |
| `VITE_API_BASE_URL` (thoho-crm-admin) | Địa chỉ API cho trang quản trị | |

## 3. Kết nối với hệ thống bên ngoài (cần hợp đồng hoặc tài khoản)

Phần gửi email, SMS, Zalo, gọi điện và thông báo đẩy đã viết xong, điền biến môi trường là chạy. Các mục còn lại phải có tài khoản hoặc tài liệu API của đối tác rồi mới viết được đoạn nối.

- [ ] **Email:** điền `SMTP_HOST` và tài khoản gửi. Cấu hình SPF, DKIM cho tên miền để thư không vào mục rác. Chưa điền thì tin chỉ được ghi nhật ký với mã `local-…`, không tới khách.
- [ ] **SMS thương hiệu, Zalo ZNS:** đăng ký tên thương hiệu và mẫu tin với nhà cung cấp. Hệ thống gửi POST `{ to, content, reference }` kèm `Authorization: Bearer <token>`, chờ trả `{ id }`. Nhà cung cấp dùng định dạng khác thì cần một dịch vụ trung gian nhỏ hoặc sửa `message-provider.service.ts`.
- [ ] **Tổng đài:** thuê đầu số và máy lẻ. Lệnh gọi ra là POST `{ extension, to, reference }` tới `CALL_GATEWAY_URL`. Yêu cầu nhà cung cấp gửi sự kiện về `https://<api>/api/public/calls/events`, kèm header `x-webhook-secret` bằng `CALL_WEBHOOK_SECRET`. Mỗi sự kiện là JSON `{ callId, event, direction, phone, extension, at, recordingUrl }`, với `event` là `ringing`, `answered`, `ended` hoặc `recording`. Chưa có tổng đài thì màn Bàn gọi vẫn tra số và ghi cuộc gọi bằng tay được.
- [ ] **Hóa đơn điện tử:** kế toán đang ghi số hóa đơn bằng tay trên màn Hóa đơn. Khi ký hợp đồng với nhà cung cấp (VNPT, Viettel, MISA, BKAV…), nối API để tự lấy số và ký hiệu.
- [ ] **Kho:** trừ tồn khi giao, giá vốn thật. Lãi gộp trong báo cáo đang dùng giá vốn trên danh mục hàng.
- [ ] **Kế toán:** chuyển phiếu thu, hóa đơn, hóa đơn giảm sang sổ kế toán.
- [ ] **Ngân hàng:** đọc sao kê để gợi ý phiếu thu tự động (hiện kế toán ghi tay).
- [ ] **Sàn thương mại điện tử:** API Shopee, Lazada, TikTok Shop, Tiki để kéo đơn và đẩy tồn (hiện có đường nhập đơn và đối soát, chưa kết nối thật).
- [ ] **Lưu ảnh:** ảnh đang lưu trên đĩa máy chủ API. Khi chạy nhiều máy chủ hoặc dùng container, chuyển sang S3 hoặc MinIO (sửa `FileService`).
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
- [ ] **Vai trò người dùng.** Mỗi nhân viên gán đúng một hoặc vài vai trò (NHAN_VIEN_KD, TRUONG_NHOM, KE_TOAN_CONG_NO, GIAM_DOC, CSKH, MARKETING, BAO_VE_DU_LIEU…). Nhân viên mới nhận mật khẩu tạm và phải đổi khi đăng nhập lần đầu.
- [ ] **Tuyến đi và tọa độ điểm bán.** Tọa độ có thể tự lưu ở lần check-in đầu tiên; nên rà lại cho đúng.
- [ ] **Chỉ tiêu tháng** cho công ty, nhóm, nhân viên.
- [ ] **Giờ làm việc đúng thực tế của đội đi tuyến.** App và máy chủ không lưu vị trí ngoài giờ trong lịch làm việc; lịch sai thì mất vị trí của lượt ghé hợp lệ. Hệ thống dùng lịch đang hoạt động được tạo sớm nhất.
- [ ] **Quy tắc gửi tin** (giờ được gửi, số tin tối đa mỗi ngày) theo quy định hiện hành.

## 5. Cần người có chuyên môn xác nhận

- [ ] **Luật sư hoặc người phụ trách dữ liệu cá nhân:** rà thời hạn phản hồi yêu cầu của chủ thể dữ liệu, cách tính ngày (ngày làm việc hay ngày lịch), mẫu câu xin đồng ý.
- [ ] **Quy định chống tin rác:** giờ gửi quảng cáo, số tin mỗi ngày, cách từ chối nhận tin.
- [ ] **Kế toán trưởng:** thời điểm lập hóa đơn (code đang lập đề nghị khi giao hàng, như tài liệu nghiệp vụ), cách xử lý hóa đơn điều chỉnh giảm khi trả hàng, cách tính hoa hồng trên tiền thu trước thuế.
- [ ] **Ghi âm cuộc gọi:** luật sư duyệt câu báo ghi âm và thời hạn lưu.
- [ ] **Thông báo cho nhân viên đi tuyến bằng văn bản** rằng app lấy vị trí khi họ bấm check-in, chỉ trong giờ làm việc (QT-44).

## 6. Phần code còn giới hạn (làm sau nếu cần)

- Hủy phiếu thu đã tính vào kỳ hoa hồng đã khóa bị chặn (chủ ý); phải lập phiếu chi hoàn hoặc điều chỉnh ở kỳ sau.
- Khi mất mạng, quầy bán và đơn điểm bán dùng giá, danh mục đã tải lúc còn mạng. Quầy phải mở ca khi còn mạng, và không đóng được ca khi còn hóa đơn chưa gửi.
- Tồn kho và giá vốn thật chưa có cho tới khi nối WMS.
- Trang quản trị nhận thông báo bằng chuông trong trang (tự làm mới), chưa có thông báo của trình duyệt.

## 7. Cài app lên điện thoại

- [ ] Tạo tài khoản Expo, cài `eas-cli`, chạy `eas build -p android` để có tệp cài Android.
- [ ] **Thông báo đẩy:** chạy `eas init` trong thoho-crm-mobile để có mã dự án (`extra.eas.projectId` trong `app.json`); tạo dự án Firebase, tải `google-services.json`, khai `android.googleServicesFile` và nạp khóa FCM V1 bằng `eas credentials`. iOS thì để EAS tạo khóa APNs. Chưa làm bước này app vẫn chạy, chỉ xem được thông báo trong app. Expo Go trên Android không nhận được thông báo đẩy, phải dùng bản cài.
- [ ] iOS cần tài khoản Apple Developer (trả phí) rồi `eas build -p ios`.
- [ ] Đặt `EXPO_PUBLIC_API_URL` trỏ tới máy chủ thật (HTTPS) trước khi build.

## 8. Thử bằng tay trước khi dùng

- [ ] Chạy lại ví dụ xuyên suốt trong tài liệu nghiệp vụ với dữ liệu thật: đơn vượt hạn mức → cọc → mở giữ → giao → ghi số hóa đơn → trả 2 máy → thu tiền → hoa hồng → khóa kỳ → duyệt → xuất tệp lương.
- [ ] Thử trên điện thoại thật (mới thử bản web của app): cấp quyền vị trí, máy ảnh, thông báo; tắt mạng, check-in, lấy đơn, chụp ảnh, check-out, rồi bật mạng lại.
- [ ] Bán tại quầy, rút dây mạng, bán tiếp vài hóa đơn, cắm lại và đối chiếu.
- [ ] Gửi thử một email có đường dẫn từ chối nhận tin; gọi thử một cuộc qua tổng đài thật.
- [ ] In thử đối chiếu công nợ gửi khách.
- [ ] Đăng nhập bằng từng vai trò, kiểm tra menu và dữ liệu nhìn thấy đúng phạm vi.
