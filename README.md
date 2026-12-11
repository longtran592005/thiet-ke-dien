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
- **Hạn chế đã biết (Giai đoạn 1):** khoá đăng nhập hiện tính **theo email**; địa chỉ
  IP chỉ được ghi lại để đối soát, chưa tham gia quyết định khoá. Kẻ tấn công biết
  email nạn nhân có thể cố tình nhập sai 5 lần để khoá tài khoản đó 15 phút
  (từ chối dịch vụ mức tài khoản). Cần siết ở Giai đoạn 1.1 (ví dụ khoá theo
  email + IP, hoặc CAPTCHA/delay tăng dần) trước khi mở cho nhiều người dùng.
- Quản trị viên đổi được **vai trò** người dùng; **khoá tài khoản** và **đặt lại mật
  khẩu** từ trang quản trị **chưa có** ở Giai đoạn 1 (đề xuất Giai đoạn 1.1).
- Better Auth có rate limit riêng, lưu trong bảng `rate_limit`.
- Mật khẩu do Better Auth băm (scrypt); ứng dụng không lưu mật khẩu thô.
- Không dùng cấu hình cứng cho secret; mọi secret chỉ nằm trong biến môi trường.

## Triển khai lên Vercel

### 0. Đẩy mã nguồn lên GitHub

Repo GitHub còn trống và nhánh local `main` đã trỏ vào bản Giai đoạn 1. Từ thư mục
dự án, chạy (lần đầu cần đăng nhập GitHub qua trình duyệt/Git Credential Manager):

```powershell
git push -u origin main
git push origin phase-1-nen-tang   # tuỳ chọn: giữ thêm nhánh giai đoạn
```

**Không force push.** Nếu lệnh bị từ chối vì remote đã có lịch sử khác, dừng lại và
báo nguyên nhân — không dùng `--force`.

Mỗi pull request và mỗi lần push lên `main` sẽ tự chạy CI
(`.github/workflows/ci.yml`): lint → typecheck → unit test → build.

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

### 2. Thêm biến môi trường cho từng môi trường

Vào Vercel → dự án → **Settings → Environment Variables**, thêm từng biến với đúng
phạm vi **Production** hoặc **Preview**. Production và Preview dùng hai database
Neon khác nhau nên mọi chuỗi kết nối/secret dưới đây cũng khác nhau theo môi trường.

| Biến | Ý nghĩa | Lấy ở đâu |
| ---- | ------- | --------- |
| `DATABASE_URL` | Kết nối runtime của ứng dụng (có pooler) | Neon → database tương ứng → Connection details → **Pooled connection**. Production dùng chuỗi của DB Production, Preview dùng chuỗi của DB Preview. Nếu gắn Neon bằng Vercel Marketplace integration, các biến có tiền tố project (`<PROJECT>_POSTGRES_URL`, `<PROJECT>_POSTGRES_URL_NON_POOLING`) cũng được ứng dụng tự nhận diện — không cần tạo thêm `DATABASE_URL`/`DATABASE_URL_UNPOOLED` bằng tay |
| `DATABASE_URL_UNPOOLED` | Kết nối trực tiếp, dùng cho `drizzle-kit migrate` | Cùng màn hình Neon → **Direct connection** (không có `-pooler`). Chỉ dùng khi chạy migration từ máy, không cần thiết ở runtime |
| `BETTER_AUTH_SECRET` | Khoá ký phiên đăng nhập (≥ 32 byte) | Tự sinh bằng lệnh ở mục 3 bên dưới. **Mỗi môi trường một giá trị** |
| `BETTER_AUTH_URL` | URL công khai của ứng dụng | Production: `https://<miền-của-bạn>`. Preview: để trống (ứng dụng tự suy từ request) hoặc đặt URL preview cố định; nếu đăng nhập báo “Invalid origin” thì bổ sung origin cụ thể ở biến dưới |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Origin được phép gọi API đăng nhập (chống CSRF) | Preview: mẫu wildcard `https://*-<team-slug>.vercel.app` (thay `<team-slug>` bằng slug team Vercel thật, xem URL preview đầu tiên). Production: để trống nếu chỉ dùng miền chính |
| `BLOB_READ_WRITE_TOKEN` | Token Vercel Blob (tải tệp riêng tư) | Vercel → Storage → Blob. Chỉ cần từ Giai đoạn 2 |
| `DEMO_ADMIN_ENABLED` | Bật nút “Đăng nhập admin demo” một chạm ở trang đăng nhập | Chỉ đặt `1` cho môi trường học tập/trình diễn (Production của dự án học tập này). Mật khẩu demo do server tự sinh mỗi lần bấm — không khai báo mật khẩu ở đây, không bật trên hệ thống dữ liệu thật |

Đặt `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` ở phạm vi **Production** cho lần
deploy đầu: build script dùng chúng để tạo quản trị viên đầu tiên **chỉ khi hệ thống
chưa có admin nào** (xem mục 3). Deploy thành công lần đầu xong có thể xoá các biến
này khỏi Vercel — từ đó script tự bỏ qua, không cần và không đổi mật khẩu hiện tại.

`BLOB_READ_WRITE_TOKEN` sẽ được thêm ở giai đoạn 2 khi bật Vercel Blob. Blob dùng
quyền **private**; tệp được tải trực tiếp từ trình duyệt bằng token tạm (giới hạn
4,5 MB thân request của hàm Vercel).

### 3. Migration và tạo admin: tự động khi build trên Vercel

Không cần chạy lệnh tay cho Production. `vercel.json` đặt **Build Command** là
`npm run build`, và `scripts/vercel-build.mjs` thực hiện theo `VERCEL_ENV`:

- **Production:** chạy migration bằng `DATABASE_URL_UNPOOLED` (chuỗi Direct
  connection của Neon) → tạo quản trị viên đầu tiên **chỉ khi chưa có admin nào**
  (dùng `ADMIN_EMAIL`/`ADMIN_PASSWORD` ở phạm vi Production; không ghi đè mật khẩu,
  không in mật khẩu ra log) → `next build`. Lỗi ở bước nào thì dừng build ngay,
  Vercel không deploy bản lỗi. Migration chỉ áp dụng các file đã sinh trong
  `drizzle/` — không có bước xoá dữ liệu tự động; thay đổi phá dữ liệu phải được
  duyệt riêng trong pull request.
- **Preview:** mặc định **bỏ qua hoàn toàn** migration/tạo admin để không bao giờ
  chạm vào database production. Chỉ khi Preview có database riêng và đặt
  `ALLOW_PREVIEW_MIGRATE=1` ở phạm vi Preview thì build Preview mới migrate/seed
  lên database Preview đó.
- Thiếu `DATABASE_URL_UNPOOLED` ở môi trường cần migrate → build dừng với thông
  báo hướng dẫn, không âm thầm dùng chuỗi kết nối khác.

Việc chạy tay `npm run db:migrate` / `npm run db:seed-admin` chỉ còn cần cho máy
local (mục “Bắt đầu nhanh”) hoặc khi khắc phục sự cố; cùng một script seed an toàn
nên chạy lại bao nhiêu lần cũng không tạo thêm admin.

### 4. Import dự án vào Vercel (giao diện web)

1. Vercel → **Add New → Project** → Import repo `thiet-ke-dien`. Framework được nhận
   diện là **Next.js**, Root Directory giữ nguyên `./`, **Build Command** để là
   `npm run build` (đã khai báo trong `vercel.json`; nếu dashboard ghi đè thì đặt lại
   đúng giá trị này — đây là bước chạy migration/tạo admin tự động).
2. Trước lần deploy đầu, thêm các biến ở mục 2 cho đúng phạm vi Production/Preview
   (đổi biến môi trường xong phải **Redeploy** ở mục Deployments thì bản mới nhận).
3. Bấm Deploy. Lần build Production đầu tiên sẽ tự tạo bảng và tài khoản admin.
   URL Production dùng để kiểm tra mục 5.

`vercel.json` khai báo framework, build command và region:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "nextjs",
  "buildCommand": "npm run build",
  "regions": ["sin1"]
}
```

### 5. Kiểm tra trên URL thật sau khi deploy

Phần này **chưa có bằng chứng** cho tới khi dự án được deploy thật và có URL
Production — không thay bằng kết quả chạy local. Khi có URL, kiểm tra lần lượt:

1. Mở `/dang-nhap`, đăng nhập bằng tài khoản admin vừa tạo ở mục 3.
2. Đăng ký thử bằng mã mời sai → phải bị từ chối với thông báo “Mã mời không hợp lệ”.
3. Tạo dự án, xem chi tiết, đổi tên và xoá dự án (kèm hộp xác nhận xoá).
4. Vào `/quan-tri`, tạo mã mời vai trò `viewer`, đăng ký tài khoản viewer; đăng nhập
   bằng tài khoản đó và xác nhận: xem được danh sách/chi tiết dự án nhưng **không**
   tạo, đổi tên hay xoá được (cả nút bấm lẫn thao tác gọi thẳng đều bị chặn ở server).
5. Gửi URL Production cho người phát triển để kiểm tra lại bốn mục trên trên môi
   trường thật và ghi kết quả.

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
