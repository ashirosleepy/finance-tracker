-- 0008_period_totals.sql
-- Tổng thu / chi theo tuần - tháng - năm, cộng sẵn trên Postgres cho Dashboard
-- (trước đây Dashboard tải cả năm giao dịch về trình duyệt rồi mới cộng).
-- Chạy sau 0007. Chạy lại nhiều lần không lỗi.
--
-- Cách tính khớp với src/lib/calculations.js:
--   thu  = type 'income'
--   chi  = type 'expense' | 'credit_card_charge' | 'bnpl_charge'
--   khoảng thời gian: start <= occurred_at <= p_now (mốc đầu kỳ do trình duyệt gửi theo giờ máy)
-- security invoker -> RLS của bảng transactions vẫn áp dụng: mỗi người chỉ cộng giao dịch của mình.

create or replace function public.period_totals(
  p_week_start  timestamptz,
  p_month_start timestamptz,
  p_year_start  timestamptz,
  p_now         timestamptz default now()
)
returns table (period text, income numeric, expense numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.period,
    coalesce(sum(t.amount) filter (where t.type = 'income'), 0) as income,
    coalesce(sum(t.amount) filter (where t.type in ('expense', 'credit_card_charge', 'bnpl_charge')), 0) as expense
  from (values ('week', p_week_start), ('month', p_month_start), ('year', p_year_start)) as p(period, start_at)
  left join public.transactions t
    on t.occurred_at >= p.start_at and t.occurred_at <= p_now
  group by p.period;
$$;

revoke execute on function public.period_totals(timestamptz, timestamptz, timestamptz, timestamptz) from public, anon;
grant execute on function public.period_totals(timestamptz, timestamptz, timestamptz, timestamptz) to authenticated;
