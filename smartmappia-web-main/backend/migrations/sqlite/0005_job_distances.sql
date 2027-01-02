-- The planned road distance of a job, kept as the driver saw it when they took
-- it. One row per driver, so a job passed on keeps each driver's own numbers.
create table job_distances (
  kind text not null check(kind in ('food','shop','ride')),
  code text not null,
  driver_id text not null references profiles(id) on delete cascade,
  to_pickup_km numeric(12,1) check(to_pickup_km>=0),
  trip_km numeric(12,1) check(trip_km>=0),
  approximate integer not null default 0 check(approximate in (0,1)),
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  primary key(kind,code,driver_id)
);
create index job_distances_driver_id_idx on job_distances(driver_id);
