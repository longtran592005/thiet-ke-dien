# Thiết Kế Điện

Ứng dụng nội bộ để **vẽ mặt bằng và thiết kế hệ thống điện** cho căn hộ, nhà ở, văn
phòng, nhà xưởng và công trình nhiều tầng. Kích thước thật theo đơn vị **mm**, chia
lộ – cân pha – tính tải, xuất DXF/PDF phục vụ thi công.

> ⚠️ **Kết quả tính toán trong ứng dụng là sơ bộ.** Kỹ sư phải kiểm tra, đối chiếu
> tiêu chuẩn và xác nhận trước khi thi công. Các bảng tra tham chiếu TCVN 9206:2012,
> TCVN 9207:2012 và IEC; giá trị chưa kiểm chứng sẽ được đánh dấu _cần kỹ sư xác
> nhận_ thay vì tự suy đoán.

## Trạng thái

| Giai đoạn | Nội dung                                                                 | Trạng thái |
| --------- | ------------------------------------------------------------------------ | ---------- |
| 1         | Khung dự án, đăng nhập/đăng ký bằng mã mời, phân quyền, CRUD dự án, deploy | ✅ Hoàn thành |
| 2         | Trình vẽ mặt bằng (tường, cửa, phòng, nội thất), lưới/bắt điểm/đo          | ⏳ Sắp tới |
| 3         | Thiết bị điện, dây nhiều đoạn, chia lộ và pha, tính tải, sơ đồ nguyên lý    | ⏳ Sắp tới |
| 4         | Nhập ảnh/PDF/DXF + hiệu chỉnh tỷ lệ, bóc tách vật tư, báo giá, xuất Excel   | ⏳ Sắp tới |
| 5         | Xuất DXF (mm, layer, block, chữ tiếng Việt) và PDF có khung tên             | ⏳ Sắp tới |

## Công nghệ

- **Next.js 16.5** (App Router, Turbopack) + **React 19** + **TypeScript strict**
- **Tailwind CSS 4** — giao diện tiếng Việt, tối ưu cho màn hình máy tính
- **PostgreSQL (Neon)** + **Drizzle ORM** + migration bằng `drizzle-kit`
- **Better Auth 1.7** — email/mật khẩu, phiên lưu trong DB, rate limit trong DB
- **Vitest** (unit) + **Playwright** (end-to-end)
- **Vercel Blob** (giai đoạn 2) — tải tệp trực tiếp từ trình duyệt

## Bắt đầu nhanh (máy local)

### 1. Cài phụ thuộc

```bash
npm install
```

### 2. Tạo cơ sở dữ liệu

Cách khuyến nghị là dùng **Neon** (như trên Vercel). Có thể dùng PostgreSQL cài trên
máy để phát triển.

Tạo database local (ví dụ PostgreSQL 16+):

```bash
createdb thiet_ke_dien
```

### 3. Cấu hình biến môi trường

```bash
cp .env.example .env.local   # Windows: Copy-Item .env.example .env.local
```

Điền tối thiểu:

| Biến | Ý nghĩa |
| ---- | ------- |
| `DATABASE_URL` | Chuỗi kết nối Postgres cho ứng dụng (local hoặc Neon có `-pooler`) |
| `DATABASE_URL_UNPOOLED` | Chuỗi kết nối trực tiếp, chỉ dùng cho `drizzle-kit migrate` |
| `BETTER_AUTH_SECRET` | Chuỗi bí mật ≥ 32 byte, **mỗi môi trường một giá trị khác nhau** |
| `BETTER_AUTH_URL` | URL công khai: `http://localhost:3000` khi local |
| `BETTER_AUTH_TRUSTED_ORIGINS` | (tuỳ chọn) origin bổ sung, phân tách bằng dấu phẩy, ví dụ URL preview của Vercel |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Chỉ dùng khi chạy script tạo quản trị viên đầu tiên |

Tạo secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

### 4. Chạy migration và tạo quản trị viên

```bash
npm run db:migrate
npm run db:seed-admin
```

`db:seed-admin` tạo tài khoản `admin` với mật khẩu trong `ADMIN_PASSWORD`. Nếu tài
khoản đã tồn tại, script chỉ nâng vai trò lên `admin`, **không** đổi mật khẩu.

Sau khi đăng nhập lần đầu, hãy vào **Quản trị → Tạo mã mời** để cấp tài khoản cho
thành viên. Mã mời quyết định vai trò (`admin`, `engineer`, `viewer`), người dùng
không tự chọn được vai trò.

### 5. Chạy ứng dụng

```bash
npm run dev
```

Mở <http://localhost:3000>. Trang chủ tự chuyển tới `/du-an` hoặc `/dang-nhap`.

## Scripts

| Lệnh | Mô tả |
| ---- | ----- |
| `npm run dev` | Chạy dev server |
| `npm run build` | Build production |
| `npm run start` | Chạy bản build production |
| `npm run lint` | ESLint |
| `npm run typecheck` | Kiểm tra kiểu TypeScript |
| `npm test` | Unit test (Vitest) |
| `npm run test:e2e` | End-to-end test (Playwright, cần `npx playwright install chromium`) |
| `npm run db:generate` | Sinh migration mới từ `src/lib/db/schema.ts` |
| `npm run db:migrate` | Áp dụng migration lên database |
| `npm run db:studio` | Mở Drizzle Studio |
| `npm run db:seed-admin` | Tạo/nâng tài khoản quản trị đầu tiên |

Khi thay đổi schema:

```bash
npm run db:generate   # tạo file SQL trong drizzle/
npm run db:migrate    # áp dụng
```

**Không** sửa tay file đã sinh trong `drizzle/`; luôn tạo migration mới.

## Phân quyền

| Vai trò | Quyền chính |
| ------- | ----------- |
| `admin` | Toàn quyền: quản lý người dùng, mã mời, xoá mọi dự án |
| `engineer` | Tạo/sửa mọi dự án, chỉ xoá dự án của mình |
| `viewer` | Chỉ xem và xuất hồ sơ, không sửa dữ liệu |

Ma trận quyền nằm trong `src/lib/rbac.ts`. Mọi trang, server action và API đều kiểm
tra lại quyền ở server (`src/lib/session.ts`); proxy chỉ chuyển hướng sớm dựa trên
cookie, **không** phải lớp bảo mật. Vai trò lạ luôn bị hạ về `viewer`.

## Bảo mật & giới hạn đăng nhập

- Đăng ký **bắt buộc có mã mời**. Server chiếm một lượt dùng mã bằng câu `UPDATE`
  có điều kiện, sau đó phát "vé đăng ký" dùng một lần cho email đó; hook tạo user
  của Better Auth từ chối nếu không có vé. Gọi thẳng `/api/auth/sign-up/email`
  cũng không bỏ qua được mã mời.
- Sai mật khẩu **5 lần** → khoá tạm **15 phút**. Bộ đếm lưu trong bảng
  `login_attempts` nên dùng chung giữa các instance serverless.
- Better Auth có rate limit riêng, lưu trong bảng `rate_limit`.
- Mật khẩu do Better Auth băm (scrypt); ứng dụng không lưu mật khẩu thô.
- Không dùng cấu hình cứng cho secret; mọi secret chỉ nằm trong biến môi trường.

## Triển khai lên Vercel

### 1. Tạo database Neon cho từng môi trường

Trong Vercel: **Storage → Marketplace → Neon**, tạo một database cho
**Production** và một database riêng cho **Preview** (không dùng chung, tránh dữ
liệu thử lẫn dữ liệu thật). Chọn region gần người dùng, ví dụ **Singapore
(`sin1`)** — cấu hình `regions` trong `vercel.json` đã đặt `sin1`.

Neon cung cấp sẵn các biến:

- `DATABASE_URL` — có pooler, dùng cho ứng dụng
- `DATABASE_URL_UNPOOLED` — kết nối trực tiếp, dùng cho migration

Gắn database vào đúng môi trường (Production/Preview) trong phần **Environment
Variables**.

### 2. Thêm biến môi trường còn lại

```bash
vercel env add BETTER_AUTH_SECRET production
vercel env add BETTER_AUTH_URL production      # https://<ten-mien-cua-ban>
vercel env add BETTER_AUTH_TRUSTED_ORIGINS production
vercel env add ADMIN_EMAIL production
vercel env add ADMIN_PASSWORD production
vercel env add ADMIN_NAME production
```

Với **Preview**, đặt `BETTER_AUTH_URL` là URL preview cố định của dự án
(`https://<du-an>-git-<nhanh>-<team>.vercel.app`) hoặc thêm các origin preview vào
`BETTER_AUTH_TRUSTED_ORIGINS`. `BETTER_AUTH_SECRET` của Preview phải **khác**
Production.

`BLOB_READ_WRITE_TOKEN` sẽ được thêm ở giai đoạn 2 khi bật Vercel Blob. Blob dùng
quyền **private**; tệp được tải trực tiếp từ trình duyệt bằng token tạm (giới hạn
4,5 MB thân request của hàm Vercel).

### 3. Chạy migration trên database thật

Chạy một lần từ máy (trỏ vào database production):

```bash
DATABASE_URL_UNPOOLED="postgresql://...neon.tech/..." npm run db:migrate
DATABASE_URL_UNPOOLED="postgresql://..." ADMIN_EMAIL="..." ADMIN_PASSWORD="..." npm run db:seed-admin
```

Windows PowerShell:

```powershell
$env:DATABASE_URL_UNPOOLED="postgresql://...neon.tech/..."
$env:ADMIN_EMAIL="admin@congty.vn"
$env:ADMIN_PASSWORD="MatKhauManh123"
npm run db:migrate
npm run db:seed-admin
```

Sau đó đổi mật khẩu admin hoặc tạo tài khoản riêng và hạ quyền tài khoản khởi tạo.

### 4. Deploy

```bash
vercel --prod
```

`vercel.json` chỉ khai báo framework và region:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "nextjs",
  "regions": ["sin1"]
}
```

Kiểm tra sau khi deploy:

1. Mở `/dang-nhap`, đăng nhập bằng tài khoản admin.
2. Tạo dự án, xem chi tiết, đổi tên và xoá dự án.
3. Vào `/quan-tri`, tạo mã mời, đăng ký một tài khoản mới bằng mã đó.
4. Đăng nhập bằng tài khoản `viewer` (nếu có) và xác nhận không sửa được dự án.

### Kiểm thử trước khi phát hành

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e        # cần database local và ADMIN_EMAIL/ADMIN_PASSWORD trong .env.local
npm run build
```

## Cấu trúc mã nguồn

```
src/
  app/
    (auth)/                # đăng nhập, đăng ký
    (app)/                 # khu vực đã đăng nhập: dự án, quản trị
    actions/               # server actions (auth, dự án, quản trị)
    api/auth/[...all]/     # route handler của Better Auth
  components/              # UI: auth shell, app shell, form, badge…
  lib/
    auth.ts                # cấu hình Better Auth
    rbac.ts                # ma trận phân quyền (thuần TS, có unit test)
    session.ts             # lấy phiên, chặn theo quyền cho trang và API
    validation.ts          # schema Zod + chuẩn hoá chuyển hướng
    db/                    # schema Drizzle + kết nối lazy
    projects/categories.ts # loại công trình
  proxy.ts                 # chuyển hướng sớm theo cookie (không phải lớp bảo mật)
e2e/                       # kiểm thử Playwright
drizzle/                   # migration SQL đã sinh
scripts/seed-admin.ts      # tạo quản trị viên đầu tiên
```

## Ghi chú kỹ thuật

- Module tính toán điện và xuất DXF (giai đoạn 3–5) sẽ nằm ngoài UI, là hàm thuần
  TypeScript có unit test; bảng tra đặt trong `src/config` kèm nguồn trích dẫn.
- Dự án có trường `version` (và mỗi tầng cũng có `version`) để phát hiện xung đột
  khi nhiều người cùng sửa — sẽ dùng ở giai đoạn 2–3.
- Không ghi tệp xuống đĩa trên server; không lưu phiên trong RAM. Mọi trạng thái
  chia sẻ đều nằm trong Postgres.
