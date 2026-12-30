-- Where an admin's receipt alerts are emailed. Empty means the alerts are off.
alter table public.profiles add column receipt_alert_email text;
