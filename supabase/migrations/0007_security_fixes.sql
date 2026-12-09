-- 0007_security_fixes.sql
-- Sửa các cảnh báo của Supabase Security Advisor. Chạy sau 0006. Chạy lại nhiều lần không lỗi.

-- 1) Các view tính số dư phải chạy với quyền của NGƯỜI GỌI để RLS của bảng gốc được áp dụng.
--    Trước đây (mặc định Postgres) view chạy với quyền người tạo -> bỏ qua RLS, ai có anon key
--    cũng đọc được số dư của mọi người. bnpl_balances / installment_plan_summary đã đúng từ 0004/0005.
alter view public.account_transaction_effects set (security_invoker = true);
alter view public.account_balances            set (security_invoker = true);
alter view public.credit_card_balances        set (security_invoker = true);
alter view public.debt_balances               set (security_invoker = true);
alter view public.net_worth_summary           set (security_invoker = true);

-- 2) Cố định search_path cho các hàm (thân hàm đã ghi rõ schema public.*).
alter function public.handle_new_user()                set search_path = '';
alter function public.reset_installment_on_tx_delete() set search_path = '';

-- 3) handle_new_user chỉ dùng làm trigger khi có user mới; không cho gọi trực tiếp qua API (/rpc).
--    Trigger vẫn chạy bình thường vì quyền EXECUTE chỉ được kiểm tra lúc tạo trigger.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
