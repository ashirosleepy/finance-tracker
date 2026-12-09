-- 0006_transaction_templates.sql
-- Mẫu giao dịch hay dùng (vd "Cà phê 35k bằng Momo") để thêm giao dịch bằng một chạm.
-- Chạy sau 0005. Chạy lại nhiều lần không lỗi.

create table if not exists public.transaction_templates (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  name              text not null,
  type              transaction_type not null,
  amount            numeric(18,2) check (amount is null or amount > 0), -- null = hỏi số tiền mỗi lần
  from_account_id   uuid references public.accounts(id) on delete set null,
  to_account_id     uuid references public.accounts(id) on delete set null,
  category_id       uuid references public.categories(id) on delete set null,
  credit_card_id    uuid references public.credit_cards(id) on delete set null,
  bnpl_account_id   uuid references public.bnpl_accounts(id) on delete set null,
  description       text,
  note              text,
  sort_order        int not null default 0,
  created_at        timestamptz not null default now()
);

create index if not exists transaction_templates_user_id_idx on public.transaction_templates(user_id);

alter table public.transaction_templates enable row level security;

drop policy if exists "transaction_templates: own rows" on public.transaction_templates;
create policy "transaction_templates: own rows" on public.transaction_templates
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
