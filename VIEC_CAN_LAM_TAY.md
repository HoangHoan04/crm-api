# Việc cần làm tay

Phần code của 3 repo (crm-api, crm-admin, crm-mobile) đã xong theo tài liệu nghiệp vụ CRM-01 đến CRM-13. Dưới đây là những việc code không tự làm được: cần tài khoản, hợp đồng với bên thứ ba, quyết định của công ty, hoặc thử trên máy thật.

Đánh dấu `[x]` khi làm xong.

---

## 1. Trước khi chạy thật (bắt buộc)

- [ ] **Đổi mật khẩu quản trị.** Tài khoản `admin` đang dùng `Admin@12345`.
- [ ] **Xóa tài khoản và dữ liệu thử nghiệm.** Các tài khoản NVKD01, TN01, KT01, CS01, MK01, DPO01, TNG01, TNG02, QLCH01, SAN01, KENH01 đều dùng mật khẩu `123456`. Khách "Công ty TNHH Minh Phát (ví dụ)", các đơn, hóa đơn, phiếu thu, tuyến "Tuyến Q1" là dữ liệu chạy thử. Cách gọn nhất là tạo CSDL mới rồi chạy migration.
- [ ] **Đặt các khóa bí mật thật** trong `.env` của máy chủ: khóa JWT, mật khẩu PostgreSQL, Redis. Không dùng giá trị trong `.env.example`.
- [ ] **Chỉ bật lịch tự chạy ở một máy chủ.** Nhắc nợ, nhắc gia hạn hợp đồng, phân nhóm RFM, hết hạn điểm và chụp dự báo chạy ngay trong tiến trình API. Nếu chạy 2 bản API trở lên, đặt các biến dưới đây thành `true` ở các bản còn lại để không tạo việc trùng:
  `COLLECTION_CRON_DISABLED`, `CONTRACT_CRON_DISABLED`, `RFM_MONTHLY_DISABLED`, `LOYALTY_EXPIRE_DISABLED`, `SLA_MONITOR_DISABLED`.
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
| `EXPO_PUBLIC_API_URL` (crm-mobile) | Địa chỉ API cho app | `http://localhost:4041` |
| `VITE_API_BASE_URL` (crm-admin) | Địa chỉ API cho trang quản trị | |

## 3. Kết nối với hệ thống bên ngoài (cần hợp đồng hoặc tài khoản)

Hiện code đã có đủ chỗ nối, nhưng chưa gọi dịch vụ thật.

- [ ] **Nhà cung cấp gửi tin:** SMS thương hiệu, Zalo ZNS, email (SMTP hoặc dịch vụ gửi mail). Kiểm tra đồng ý, giờ gửi và số tin mỗi ngày đã làm; chỉ còn thiếu phần gửi đi thật trong `MessagingService`.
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
- [ ] **Vai trò người dùng.** Mỗi nhân viên gán đúng một hoặc vài vai trò (NHAN_VIEN_KD, TRUONG_NHOM, KE_TOAN_CONG_NO, GIAM_DOC, CSKH, MARKETING, BAO_VE_DU_LIEU…). Nhân viên mới nhận mật khẩu tạm và phải đổi khi đăng nhập lần đầu.
- [ ] **Tuyến đi và tọa độ điểm bán.** Tọa độ có thể tự lưu ở lần check-in đầu tiên; nên rà lại cho đúng.
- [ ] **Chỉ tiêu tháng** cho công ty, nhóm, nhân viên.
- [ ] **Quy tắc gửi tin** (giờ được gửi, số tin tối đa mỗi ngày) theo quy định hiện hành.

## 5. Cần người có chuyên môn xác nhận

- [ ] **Luật sư hoặc người phụ trách dữ liệu cá nhân:** rà thời hạn phản hồi yêu cầu của chủ thể dữ liệu, cách tính ngày (ngày làm việc hay ngày lịch), mẫu câu xin đồng ý.
- [ ] **Quy định chống tin rác:** giờ gửi quảng cáo, số tin mỗi ngày, cách từ chối nhận tin.
- [ ] **Kế toán trưởng:** thời điểm lập hóa đơn (code đang lập đề nghị khi giao hàng, như tài liệu nghiệp vụ), cách xử lý hóa đơn điều chỉnh giảm khi trả hàng, cách tính hoa hồng trên tiền thu trước thuế.
- [ ] **Thông báo cho nhân viên đi tuyến bằng văn bản** rằng app lấy vị trí khi họ bấm check-in, chỉ trong giờ làm việc (QT-44).

## 6. Phần code còn giới hạn (làm sau nếu cần)

- Đổi điểm thành giảm giá mới có ở bán tại quầy; chưa có trong báo giá và đơn hàng B2B (QT-52).
- Hủy phiếu thu không tự trừ điểm đã cộng; nếu cần, điều chỉnh điểm bằng tay ở màn Tích điểm.
- Hủy phiếu thu đã tính vào kỳ hoa hồng đã khóa bị chặn; phải lập phiếu chi hoàn hoặc điều chỉnh ở kỳ sau.
- App chạy khi mất mạng mới áp dụng cho check-in và check-out; lấy đơn điểm bán vẫn cần mạng.
- Chưa có thông báo đẩy (push) trên điện thoại; việc nhắc hiện nằm trong danh sách Việc cần làm.
- Xuất dữ liệu là tệp CSV (mở được bằng Excel), chưa phải tệp .xlsx.
- Cổng cho nhà phân phối tự đăng nhập (QT-83) chưa làm.

## 7. Cài app lên điện thoại

- [ ] Tạo tài khoản Expo, cài `eas-cli`, chạy `eas build -p android` để có tệp cài Android.
- [ ] iOS cần tài khoản Apple Developer (trả phí) rồi `eas build -p ios`.
- [ ] Đặt `EXPO_PUBLIC_API_URL` trỏ tới máy chủ thật (HTTPS) trước khi build.

## 8. Thử bằng tay trước khi dùng

- [ ] Chạy lại ví dụ xuyên suốt trong tài liệu nghiệp vụ với dữ liệu thật: đơn vượt hạn mức → cọc → mở giữ → giao → ghi số hóa đơn → trả 2 máy → thu tiền → hoa hồng → khóa kỳ → duyệt → xuất tệp lương.
- [ ] Thử check-in trên điện thoại thật: cấp quyền vị trí, máy ảnh, tắt mạng rồi bật lại.
- [ ] In thử đối chiếu công nợ gửi khách.
- [ ] Đăng nhập bằng từng vai trò, kiểm tra menu và dữ liệu nhìn thấy đúng phạm vi.
