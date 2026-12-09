-- 0005_bnpl_bills.sql
-- Chuyển sang mô hình HÓA ĐƠN theo kỳ của Shopee trả sau:
--   * Mỗi tháng có 1 hóa đơn, chốt vào `statement_day` (vd 24), hạn trả `due_day` (vd 10) của THÁNG SAU.
--   * Hóa đơn gồm: các khoản mua trả một lần trong kỳ + các kỳ trả góp rơi vào hóa đơn đó.
--   * Thanh toán = trả cả hóa đơn 1 lần (1 giao dịch bnpl_payment).
-- Chạy sau 0004.

-- Mặc định theo Shopee: chốt ngày 24, trả trễ nhất ngày 10 tháng sau.
alter table public.bnpl_accounts
  alter column statement_day set default 24,
  alter column due_day set default 10;

-- Phần GỐC của một lần thanh toán (phần giảm hạn mức đã dùng). Phí/lãi không làm giảm hạn mức.
alter table public.transactions add column bnpl_principal_amount numeric;

-- Dữ liệu cũ: các giao dịch trả từng kỳ góp -> lấy phần gốc của kỳ đó.
update public.transactions t
   set bnpl_principal_amount = ip.principal_amount
  from public.installment_payments ip
 where t.installment_payment_id = ip.id and t.type = 'bnpl_payment';

-- Hóa đơn ĐÃ THANH TOÁN (mỗi hạn mức, mỗi tháng chốt tối đa một dòng; tạo khi bấm thanh toán).
-- Khớp với code (src/lib/queries.js -> payBill dùng bill_key) và với database đang chạy.
-- (Gộp từ file nháp bnpl_bills_migration.sql trước đây.)
create table if not exists public.bnpl_bills (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bnpl_account_id uuid not null references public.bnpl_accounts(id) on delete cascade,
  bill_key        text not null check (bill_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),  -- 'YYYY-MM' của tháng chốt
  paid_at         timestamptz not null default now(),
  paid_amount     numeric not null check (paid_amount > 0),
  transaction_id  uuid references public.transactions(id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (bnpl_account_id, bill_key)
);

alter table public.bnpl_bills enable row level security;
drop policy if exists "bnpl_bills_own" on public.bnpl_bills;
create policy "bnpl_bills_own" on public.bnpl_bills
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Chỉ cần khi NÂNG CẤP database đã có dữ liệu từ trước 0005 (cài mới thì bỏ qua):
-- đưa hạn các kỳ trả góp cũ về ngày 10 (ngày <= 10 -> ngày 10 cùng tháng, > 10 -> ngày 10 tháng sau).
-- update public.bnpl_accounts set statement_day = 24, due_day = 10;
-- update public.installment_payments
--    set due_date = (make_date(extract(year from due_date)::int, extract(month from due_date)::int, 10)
--      + case when extract(day from due_date) > 10 then interval '1 month' else interval '0' end)::date;
-- update public.installment_plans
--    set first_due_date = (make_date(extract(year from first_due_date)::int, extract(month from first_due_date)::int, 10)
--      + case when extract(day from first_due_date) > 10 then interval '1 month' else interval '0' end)::date;

-- Xoá giao dịch thanh toán -> kỳ góp quay về "chưa trả" và hóa đơn quay về "chưa thanh toán".
create or replace function public.reset_installment_on_tx_delete()
returns trigger language plpgsql as $$
begin
  update public.installment_payments
     set paid_at = null, transaction_id = null
   where transaction_id = old.id;
  delete from public.bnpl_bills where transaction_id = old.id;
  return old;
end $$;

-- Hạn mức đã dùng = tổng mua trả sau - phần gốc của các lần thanh toán.
create or replace view public.bnpl_balances
with (security_invoker = true) as
select
  b.id as bnpl_id,
  b.user_id,
  b.name,
  b.credit_limit,
  b.statement_day,
  b.due_day,
  b.note,
  u.used_balance,
  b.credit_limit - u.used_balance as available_balance
from public.bnpl_accounts b
cross join lateral (
  select greatest(
    coalesce((select sum(t.amount) from public.transactions t
               where t.bnpl_account_id = b.id and t.type = 'bnpl_charge'
                 and t.affects_balance), 0)
    - coalesce((select sum(coalesce(t.bnpl_principal_amount, t.amount)) from public.transactions t
                 where t.bnpl_account_id = b.id and t.type = 'bnpl_payment'
                   and t.affects_balance), 0),
    0) as used_balance
) u;
