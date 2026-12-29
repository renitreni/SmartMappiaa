-- Money SmartMappia has sent to a driver for prepaid jobs. `cash_offset` is the
-- part of the same payout that was not sent, because the driver was already
-- holding that much cash from cash jobs.
create table public.driver_payouts (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid references public.profiles(id) on delete set null,
  amount numeric(14,2) not null check(amount>=0),
  cash_offset numeric(14,2) not null default 0 check(cash_offset>=0),
  method text not null check(method in ('bank_transfer','stcpay','cash')),
  reference text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check(amount+cash_offset>0)
);
create index driver_payouts_driver_id_idx on public.driver_payouts(driver_id);
create index driver_payouts_created_by_idx on public.driver_payouts(created_by);
