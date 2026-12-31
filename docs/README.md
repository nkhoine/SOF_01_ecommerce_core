# Tài liệu đặc tả hệ thống (`docs/`)

Thư mục lưu trữ bộ tài liệu đặc tả nghiệp vụ và kỹ thuật gốc (Phiên bản 1.0) làm chuẩn đối chiếu cho toàn bộ quá trình phát triển Backend (`BE/`), Web Frontend (`ecommerce-fe/`), Mobile App (`ecommerce-mobile/`), cơ sở dữ liệu (`mysql/`) và kiểm thử nghiệm thu (UAT).

---

## 1. Danh sách tài liệu

| Tệp | Mã tài liệu | Số trang | Nội dung chính |
| :--- | :--- | :---: | :--- |
| `Tai_Lieu_Dac_Ta_Nghiep_Vu_Dat_Hang_Thanh_Toan_TMDT.docx` | `EC-BRD-ORD-001` | 13 | Đặc tả nghiệp vụ gốc (BRD/SRS) về quy trình Đặt hàng, Giỏ hàng, Giữ chỗ tồn kho (Soft Lock), Thanh toán trực tuyến/COD, Vận chuyển 3PL, vòng đời đơn hàng và tiêu chí nghiệm thu. |
| `Bo_Tai_Lieu_Dac_Ta_BRD_SRS_UserStories_TMDT.docx` | `EC-DOC-ORD-001` | 16 | Bộ tài liệu chuẩn hóa 3 tầng: **Phần 1 (BRD)** — phạm vi & 10 quy tắc nghiệp vụ (`BR-01`..`BR-10`); **Phần 2 (SRS)** — luồng xử lý (`FR-01`..`FR-06`), máy trạng thái, 7 kịch bản ngoại lệ (`EX-01`..`EX-07`), danh mục UAT (`TC-01`..`TC-08`); **Phần 3 (Agile)** — User Stories & Acceptance Criteria (Given/When/Then). |
| `Dac_Ta_API_OpenAPI_Ma_Loi_Chuan_TMDT.docx` | `EC-API-ORD-001` | 28 | Hợp đồng API chuẩn RESTful JSON (OpenAPI 3.0.3), quy ước Header (`Authorization`, `Idempotency-Key`, `X-Correlation-ID`, `X-Signature`), cấu trúc Envelope phản hồi, đặc tả các endpoint lõi và bộ mã lỗi + `ui_action` chuẩn cho 7 kịch bản ngoại lệ (`EX-01`..`EX-07`). |

---

## 2. Tài liệu kỹ thuật liên quan trong dự án

- Đặc tả OpenAPI dạng máy đọc: [BE/openapi.yaml](../BE/openapi.yaml)
- Bộ kiểm thử Postman: [BE/postman_collection.json](../BE/postman_collection.json)
- Schema cơ sở dữ liệu 12 bảng: [mysql/DB_TMDT_MySQL.sql](../mysql/DB_TMDT_MySQL.sql)
