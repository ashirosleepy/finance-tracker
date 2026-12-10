# Quản lý tài chính cá nhân

Website quản lý tài chính cá nhân cho 1 người dùng. React + Vite + Tailwind CSS ở frontend,
Supabase (Auth + PostgreSQL + Row Level Security) ở backend, host miễn phí trên GitHub Pages.

## 1. Cấu trúc thư mục

```
finance-tracker/
├── supabase/
│   ├── migrations/                # 0001 → 0008, chạy lần lượt theo số (xem mục 2)
│   └── seed.sql                   # dữ liệu mẫu để kiểm thử
├── public/
│   ├── 404.html                   # cho phép routing hoạt động đúng trên GitHub Pages
│   ├── manifest.webmanifest       # cài web như app trên điện thoại (PWA)
│   └── sw.js                      # service worker: chỉ lưu giao diện, không lưu dữ liệu tài chính
├── src/
│   ├── components/                # Layout, form, table, các UI dùng chung
│   ├── context/AuthContext.jsx    # quản lý session đăng nhập
│   ├── lib/
│   │   ├── queries.js             # toàn bộ lệnh gọi Supabase (data access layer)
│   │   ├── calculations.js        # công thức tài sản / nợ / net worth / dự báo / ngân sách / nhắc hạn
│   │   ├── alerts.js              # gom cảnh báo cho chuông thông báo
│   │   ├── shopeeBill.js          # quy tắc kỳ hóa đơn Shopee trả sau
│   │   └── formatters.js          # định dạng tiền tệ, ngày tháng, nhãn hiển thị
│   ├── pages/                     # 1 file cho mỗi trang trong menu
│   ├── App.jsx                    # định tuyến (routing)
│   └── main.jsx                   # entry point
├── tests/finance.test.mjs         # kiểm thử các công thức (npm test)
├── e2e/                           # test luồng thao tác bằng Playwright (npm run e2e)
├── .env.example
└── vite.config.js
```

**Nguyên tắc quan trọng nhất trong code:** không có bảng nào lưu "số dư hiện tại" trực tiếp.
Số dư tài khoản, dư nợ thẻ, số nợ còn lại đều được **tính từ bảng `transactions`** thông qua
các SQL view (`account_balances`, `credit_card_balances`, `debt_balances`). Sửa hoặc xóa một
giao dịch → số dư tự cập nhật đúng, không cần logic đồng bộ thủ công ở phía frontend.

## 2. Tạo project Supabase

1. Vào [supabase.com](https://supabase.com) → tạo project mới (free tier).
2. Vào **SQL Editor** → chạy **lần lượt từng file** trong `supabase/migrations/` theo đúng thứ tự
   (dán nội dung một file → Run → xong mới sang file tiếp):

   | File | Nội dung |
   |---|---|
   | `0001_init.sql` | toàn bộ bảng, enum, view tính số dư, Row Level Security |
   | `0002_add_affects_balance.sql` | tùy chọn giao dịch không ảnh hưởng số dư |
   | `0003_add_bnpl_enum_values.sql` | thêm loại giao dịch trả sau — **phải chạy riêng một lần**, xong rồi mới chạy 0004 (Postgres không cho dùng giá trị enum mới trong cùng lần chạy) |
   | `0004_add_bnpl_installments.sql` | Shopee trả sau + kế hoạch trả góp |
   | `0005_bnpl_bills.sql` | hóa đơn trả sau theo kỳ |
   | `0006_transaction_templates.sql` | mẫu giao dịch hay dùng |
   | `0007_security_fixes.sql` | cho các view số dư tuân theo RLS + sửa cảnh báo bảo mật |
   | `0008_period_totals.sql` | hàm cộng thu/chi tuần-tháng-năm cho Dashboard |

   Sau khi chạy xong, vào **Advisors → Security Advisor** kiểm tra không còn lỗi đỏ. Nên bật thêm
   **Authentication → Leaked password protection**.
3. Vào **Project Settings → API** → copy `Project URL` và `anon public` key.

## 3. Kết nối Supabase với frontend

```bash
cp .env.example .env
```

Mở `.env` và điền:
```
VITE_SUPABASE_URL=https://xxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJxxxxx...
```

`.env` đã có trong `.gitignore` — **không commit file này lên GitHub**.

Cài đặt và chạy thử ở local:
```bash
npm install
npm run dev
```

Mở trình duyệt, bấm "Chưa có tài khoản? Đăng ký" để tạo tài khoản đăng nhập đầu tiên
(chính là tài khoản duy nhất của bạn — mọi RLS policy đều khóa theo `auth.uid()` nên
không ai khác xem được dữ liệu của bạn kể cả khi biết URL Supabase).

## 4. Nạp dữ liệu mẫu (tùy chọn, để kiểm thử)

1. Đăng ký/đăng nhập vào app một lần (để có user trong Supabase Auth).
2. Mở `supabase/seed.sql`, sửa dòng `'YOUR_EMAIL_HERE'` thành email bạn vừa đăng ký.
3. Chạy file này trong SQL Editor của Supabase.

Dữ liệu mẫu bao gồm đủ các trường hợp: thu nhập không đều (freelance), chi tiêu thường ngày,
chuyển tiền giữa ngân hàng và ví điện tử, cho vay + được trả một phần, đi vay, mua hàng bằng
thẻ tín dụng + thanh toán một phần dư nợ thẻ, khoản phải trả hàng tháng (tiền phòng, internet),
và chuyển tiền vào tài khoản tiết kiệm.

## 5. Deploy lên GitHub Pages

1. Tạo repo GitHub mới, ví dụ tên `finance-tracker`.
2. Nếu bạn đặt tên repo khác, sửa `base: '/finance-tracker/'` trong `vite.config.js` và
   `basename="/finance-tracker"` trong `src/App.jsx` cho khớp tên repo.
3. Push code:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/<username>/finance-tracker.git
   git push -u origin main
   ```
4. Thêm 2 secret cho GitHub Actions: repo → **Settings → Secrets and variables → Actions** →
   `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (cùng giá trị như trong `.env`).
5. Vào repo trên GitHub → **Settings → Pages** → Source chọn nhánh `gh-pages`, thư mục `/ (root)`.
6. Từ đó, **mỗi lần push lên `main` là tự deploy**: workflow `.github/workflows/deploy.yml` chạy
   `npm run lint` → `npm test` → `npm run build` → đẩy `dist/` lên nhánh `gh-pages`. Bước nào hỏng
   thì dừng và trang web giữ nguyên bản cũ. Xem kết quả ở tab **Actions** của repo.
7. Sau 1–2 phút, trang sẽ chạy tại `https://<username>.github.io/finance-tracker/`.

**Lưu ý:** biến môi trường không nằm trên GitHub Pages (static hosting, không có server). Lúc build,
Vite nhúng URL/anon key của Supabase vào file JS công khai. Điều này **an toàn** vì `anon key` được
thiết kế để lộ ra frontend — chính Row Level Security mới là lớp bảo vệ dữ liệu, không phải việc
giấu key.

## 6. Cập nhật website sau mỗi lần sửa code

```bash
npm run lint             # kiểm tra lỗi code (ESLint)
npm test                 # kiểm tra các công thức tính tiền
npm run e2e              # (tùy chọn) test luồng thao tác trên máy, xem mục 6b
git add .
git commit -m "Mô tả thay đổi"
git push                 # GitHub Actions tự kiểm tra + build + deploy
```

Không cần (và không nên) deploy tay từ máy: chỉ một đường deploy là GitHub Actions để hai bản build
không ghi đè nhau.

Nếu đã cài web như app trên điện thoại: bản mới tự được tải khi mở app có mạng; nếu chưa thấy,
đóng hẳn app rồi mở lại. Nếu đang mở tab cũ đúng lúc deploy, app tự tải lại trang khi gặp file cũ
đã bị thay (xem `src/components/ErrorBoundary.jsx`).

Dữ liệu tài chính nằm hoàn toàn trên Supabase (không nằm trong code), nên **không bao giờ mất dữ
liệu** khi cập nhật/deploy lại frontend.

### 6b. Test luồng thao tác (Playwright, chạy trên máy)

```bash
npx playwright install msedge   # chỉ lần đầu, nếu máy chưa có Microsoft Edge
npm run e2e:login               # mở trình duyệt để BẠN tự đăng nhập một lần; phiên lưu ở e2e/.auth/ (đã gitignore)
npm run e2e                     # build bản hiện tại, chạy test ở cỡ laptop và điện thoại
```

Test chạy trên database thật nên gần như chỉ đọc: mở mọi trang (không lỗi console, không tràn
ngang trên điện thoại), giả lập mất mạng và lỗi tải file sau khi deploy, chuông thông báo. Riêng
test thêm/xóa giao dịch tạo một giao dịch `[E2E] …` **không tính vào số dư** rồi xóa ngay. Các luồng
ghi nhiều dữ liệu (trả nợ, import JSON) chưa có test tự động: muốn test an toàn cần một project
Supabase riêng để thử, không dùng dữ liệu thật. Phiên đăng nhập hết hạn thì chạy lại `npm run e2e:login`.

## 7. Kiểm tra Row Level Security

Cách nhanh nhất để tự kiểm chứng RLS hoạt động đúng:

1. Vào Supabase → **Authentication** → tạo thêm 1 user thử nghiệm thứ hai (email bất kỳ).
2. Đăng nhập vào app bằng user thứ hai này.
3. Nếu bạn thấy dashboard trống trơn (không thấy giao dịch/tài khoản của user đầu tiên) →
   RLS đang hoạt động đúng.
4. Kiểm tra sâu hơn trong Supabase: vào **Table Editor** → mở bảng `transactions` → cột
   `user_id` phải khác nhau giữa các dòng tùy theo ai tạo ra chúng — nhưng khi app gọi
   `select * from transactions`, Postgres tự động lọc theo `auth.uid()` nhờ policy
   `for all using (auth.uid() = user_id)`, nên mỗi user chỉ thấy đúng dòng của mình dù
   code frontend không hề tự thêm điều kiện lọc `user_id` vào câu query.
5. Nếu muốn chắc chắn hơn nữa, vào **SQL Editor**, chạy `set role authenticated;` rồi thử
   `select * from transactions` — Supabase SQL Editor mặc định chạy với quyền `service_role`
   (bỏ qua RLS) nên cách kiểm tra đáng tin cậy nhất vẫn là đăng nhập bằng 2 tài khoản thật
   như bước 1–3.

## 8. Ghi chú về các luồng tiền dễ nhầm (đã xử lý trong code)

| Tình huống | Cách xử lý |
|---|---|
| Chuyển tiền giữa 2 tài khoản của mình | type = `transfer`, không tính vào báo cáo thu/chi |
| Mua hàng bằng thẻ tín dụng | type = `credit_card_charge`, tính là chi tiêu thật, KHÔNG trừ tiền ngân hàng |
| Thanh toán dư nợ thẻ tín dụng | type = `credit_card_payment`, trừ tiền ngân hàng + giảm dư nợ thẻ, KHÔNG tính là chi tiêu (tránh đếm 2 lần) |
| Chuyển tiền vào tài khoản tiết kiệm | vẫn là `transfer` bình thường (tiết kiệm chỉ là 1 loại tài khoản) |
| Cho người khác vay / đi vay | type = `debt_lend` / `debt_borrow`, không tính thu/chi |
| Thu nợ / trả nợ | type = `debt_collect` / `debt_repay`, không tính thu/chi |
| Dự báo tài chính | không cộng "người khác nợ tôi" cho tới khi thực sự có giao dịch `debt_collect` |

## 9. Quét ảnh hóa đơn để tự tạo giao dịch (miễn phí)

Nút **📷 Quét ảnh** ở trang Giao dịch: chụp hoặc chọn ảnh hóa đơn, ảnh chụp màn hình chuyển
khoản (app ngân hàng, MoMo...). Ảnh được thu nhỏ trên máy, gửi tới Edge Function
`supabase/functions/scan-receipt`, hàm này gọi Gemini (gói miễn phí) để đọc số tiền, ngày giờ,
nội dung và gợi ý danh mục / tài khoản. Form hiện ra đã điền sẵn, **chỉ lưu khi bạn bấm lưu**.
Ảnh không được lưu ở đâu.

Lưu ý: ở gói miễn phí, Google có thể dùng nội dung gửi lên để cải thiện sản phẩm. Muốn kín hơn
thì cắt bớt số tài khoản trước khi quét. Hết lượt miễn phí thì app báo lỗi, bạn nhập tay như cũ.

Cài đặt một lần:

1. **Lấy API key Gemini:** vào <https://aistudio.google.com/apikey>, đăng nhập Google,
   bấm **Create API key**. Không cần thẻ.
2. **Lưu key vào Supabase:** Supabase Dashboard → **Edge Functions** → **Secrets** → thêm
   `GEMINI_API_KEY` = key vừa tạo.
   - Thêm `ALLOWED_USER_IDS` = user id của bạn (Authentication → Users → copy UID). Bắt buộc:
     thiếu secret này hàm sẽ từ chối mọi yêu cầu, để người lạ không xài ké hạn mức Gemini.
   - Tùy chọn `GEMINI_MODELS` (mặc định `gemini-3.5-flash-lite,gemini-3.8-flash`): danh sách model
     thử lần lượt, model sau là dự phòng khi model trước hết lượt.
3. **Triển khai hàm**, chọn một trong hai cách:
   - Trên web: Dashboard → **Edge Functions** → **Deploy a new function** → **Via Editor**, đặt tên
     đúng `scan-receipt`, dán toàn bộ nội dung `supabase/functions/scan-receipt/index.ts`, bấm Deploy.
   - Bằng lệnh: `npx supabase login` rồi
     `npx supabase functions deploy scan-receipt --project-ref <project-ref>`.
   Giữ nguyên tùy chọn **Verify JWT** (bật).
4. Mở app, vào Giao dịch → **📷 Quét ảnh** để thử.
