-- Money SmartMappia has sent to a driver for prepaid jobs. `cash_offset` is the
-- part of the same payout that was not sent, because the driver was already
-- holding that much cash from cash jobs.
create table driver_payouts (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  driver_id text references profiles(id) on delete set null,
  amount numeric(14,2) not null check(amount>=0),
  cash_offset numeric(14,2) not null default 0 check(cash_offset>=0),
  method text not null check(method in ('bank_transfer','stcpay','cash')),
  reference text,
  created_by text references profiles(id) on delete set null,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  check(amount+cash_offset>0)
);
create index driver_payouts_driver_id_idx on driver_payouts(driver_id);
create index driver_payouts_created_by_idx on driver_payouts(created_by);
