# E-Commerce Core Mobile (`ecommerce-mobile/`)

Ứng dụng di động dành cho **Người mua (BUYER)** xây dựng bằng **Expo SDK 52**, **React Native 0.76**, **Expo Router 4**, **TypeScript**, **TanStack Query v5** và **Zustand**. Ứng dụng kết nối trực tiếp tới Backend REST API (`BE/api/v1/*`) bằng Bearer JWT lưu trong `expo-secure-store` (không đi qua Next.js BFF).

Giao diện áp dụng phong cách **Flat Native** (phẳng, tối giản, không viền hộp/bóng đổ kiểu web, dùng `StyleSheet.hairlineWidth` và `SectionDivider`), hỗ trợ đầy đủ **Light & Dark Mode** và đồng bộ màu thương hiệu ECom Core (`#1D4ED8`).

---

## 1. Cấu trúc thư mục

```text
ecommerce-mobile/
├── app/
│   ├── _layout.tsx             # Root Stack, QueryClientProvider, SafeAreaProvider, auto /auth/me
│   ├── (auth)/
│   │   ├── login.tsx           # Đăng nhập + chọn nhanh tài khoản demo (__DEV__)
│   │   └── register.tsx        # Đăng ký tài khoản người mua
│   ├── (tabs)/
│   │   ├── _layout.tsx         # Bottom Tab Bar phẳng (Trang chủ, Giỏ hàng + badge, Đơn hàng, Cá nhân)
│   │   ├── index.tsx           # Feed sản phẩm 2 cột/danh sách, tìm kiếm, chip danh mục ghim, Filter Bottom Sheet
│   │   ├── cart.tsx            # Giỏ hàng phẳng, chọn mục thanh toán, cảnh báo tồn kho (EX-01)
│   │   ├── orders.tsx          # Danh sách đơn hàng, lọc trạng thái & tìm theo mã đơn
│   │   └── profile.tsx         # Hồ sơ, đổi mật khẩu, sổ địa chỉ & tùy biến giao diện
│   ├── product/[id].tsx        # Chi tiết sản phẩm, chọn SKU, sản phẩm liên quan
│   ├── checkout.tsx            # Thanh toán: địa chỉ, đơn vị vận chuyển, voucher sẵn có + nhập mã thủ công, COD/VietQR
│   ├── payment/[code].tsx      # Thanh toán VietQR: đếm ngược, lưu ảnh QR, copy CK, polling & mock pay (__DEV__)
│   └── order/[code].tsx        # Chi tiết đơn hàng, lịch sử trạng thái, thanh toán lại, hủy đơn, mua lại
├── components/
│   ├── ProductCard.tsx         # Card sản phẩm phẳng (React.memo), hỗ trợ grid/list, cảnh báo sắp hết/hết hàng
│   ├── ProductCardSkeleton.tsx # Skeleton loading nhấp nháy cho grid & list
│   ├── CategoryChip.tsx        # Pill danh mục phẳng + dấu ghim (pinnedCategories)
│   ├── SectionDivider.tsx      # Dải phân cách xám phẳng 8px
│   ├── SkuBottomSheet.tsx      # Bottom Sheet chọn phân loại SKU & số lượng
│   ├── StatusBadge.tsx         # Nhãn trạng thái nền nhạt + chữ đậm (Semantic)
│   └── EmptyState.tsx          # Trạng thái rỗng / lỗi kèm nút hành động
├── lib/
│   ├── theme.ts                # Design System tokens (Light & Dark, spacing, radius, accent, fontScale)
│   ├── useTheme.ts             # Hook useAppTheme() đọc preferences & system color scheme
│   ├── api-client.ts           # Fetch wrapper, gắn Bearer JWT, resolveAssetUrl, Idempotency UUID
│   ├── api-types.ts            # Kiểu dữ liệu khớp BE OpenAPI
│   ├── constants.ts            # Metadata trạng thái đơn/thanh toán, đơn vị vận chuyển, tài khoản demo
│   └── format.ts               # Format VNĐ, ngày giờ, đếm ngược, thuộc tính biến thể
└── stores/
    ├── auth.store.ts           # Trạng thái đăng nhập & SecureStore persistence
    └── preferences.store.ts    # Theme mode, accentColor (mặc định blue #1D4ED8), fontScale, layout, pinnedCategories
```

---

## 2. Cài đặt & Cấu hình môi trường

```powershell
cd ecommerce-mobile
npm install
copy .env.example .env
```

Cấu hình `EXPO_PUBLIC_API_URL` trong `.env`:

| Môi trường | Giá trị `EXPO_PUBLIC_API_URL` |
| :--- | :--- |
| **Android Emulator** | `http://10.0.2.2:8000` (mặc định trong `.env.example`) |
| **iOS Simulator** | `http://127.0.0.1:8000` |
| **Điện thoại thật (Expo Go)** | `http://<IP_LAN_CUA_MAY_HOST>:8000` (ví dụ `http://192.168.1.10:8000`, cùng mạng Wi-Fi) |

> **Lưu ý:** Không hardcode `localhost` trong source code; toàn bộ request đọc từ `process.env.EXPO_PUBLIC_API_URL`. Khi chạy Backend PHP cho Emulator/điện thoại thật, khởi chạy với `php -S 0.0.0.0:8000 -t BE/public`.

---

## 3. Khởi chạy & Kiểm tra

```powershell
# Chạy Metro bundler
npx expo start
# Nhấn 'a' (Android Emulator), 'i' (iOS Simulator) hoặc quét QR bằng Expo Go

# Kiểm tra TypeScript (Windows PowerShell dùng npm.cmd nếu bị chặn script policy)
npm run typecheck
# hoặc:
npm.cmd run typecheck
```

---

## 4. Tính năng chính

- **Trang chủ & Tìm kiếm:** Feed sản phẩm phân trang vô hạn (`useInfiniteQuery`), chuyển đổi linh hoạt giữa lưới 2 cột và danh sách 1 cột, lọc khoảng giá & sắp xếp qua Filter Bottom Sheet, Skeleton loading, Pull-to-refresh và Error state có nút thử lại.
- **Giỏ hàng & Thanh toán:** Chọn từng sản phẩm hợp lệ để thanh toán, tự động kiểm tra tồn kho (`EX-01`) & biến động giá (`EX-05`), báo giá vận chuyển theo nhà vận chuyển (`GHN`, `GHTK`, `Viettel Post`, `J&T Express`).
- **Mã giảm giá:** Tải danh sách mã khả dụng theo giá trị đơn (`GET /vouchers/available?order_merchandise_amount=...&sku_ids=...`) kèm hỗ trợ **nhập mã giảm giá thủ công** cho các mã mới do Admin tạo.
- **Thanh toán VietQR & COD:** Tự động polling trạng thái thanh toán, lưu ảnh QR vào thư viện, sao chép số tài khoản/nội dung CK, hỗ trợ mô phỏng thanh toán thành công ở chế độ `__DEV__`.
- **Tùy biến giao diện (`Cá nhân → Tùy biến giao diện`, lưu bằng `AsyncStorage`):**
  - Chế độ hiển thị: `Sáng` / `Tối` / `Hệ thống`
  - 5 màu chủ đạo (`Xanh ECom #1D4ED8` mặc định, Cam, Xanh ngọc, Tím, Đỏ)
  - Cỡ chữ: `Nhỏ (0.9x)` / `Vừa (1.0x)` / `Lớn (1.15x)` (áp dụng đồng bộ qua `theme.fs()`)
  - Bố cục sản phẩm: `Lưới 2 cột` / `Danh sách 1 cột`
  - Ghim danh mục yêu thích lên đầu Trang chủ & nút khôi phục **Mặc định**

---

## 5. Tài khoản test (`mysql/seed.sql`)

Mật khẩu chung cho tài khoản demo: **`password`** *(nút chọn nhanh hiển thị tự động trên màn Đăng nhập khi chạy `__DEV__`)*.

| Email | Vai trò | Ghi chú kiểm thử |
| :--- | :--- | :--- |
| `an.buyer@test.vn` | `BUYER` | Có sẵn địa chỉ & giỏ hàng tiêu chuẩn |
| `binh.buyer@test.vn` | `BUYER` | Giỏ hàng có SKU hết hàng & thiếu tồn (`EX-01`) |
| `bomhang1.buyer@test.vn` | `BUYER` | Tài khoản bị khóa COD (`BR-09`) |
