-- AOB Performance Observability v1. Service-only ingestion, 30-day retention.
create table public.performance_sessions (
 session_id uuid primary key,
 build_id text not null check (build_id ~ '^[a-f0-9]{40}$'),
 environment text not null check (environment = 'preview'),
 started_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 elapsed_ms bigint not null check (elapsed_ms between 0 and 86400000),
 outcome text not null check (outcome in ('loading','playable','failed','aborted')),
 metadata jsonb not null check (jsonb_typeof(metadata)='object' and octet_length(metadata::text)<=4096),
 batch_count int not null default 1 check (batch_count between 1 and 260)
);
create index performance_sessions_started_at_idx on public.performance_sessions(started_at);
create index performance_sessions_build_id_idx on public.performance_sessions(build_id,started_at);
create table public.startup_operations (
 session_id uuid not null references public.performance_sessions(session_id) on delete cascade,
 ordinal int not null check (ordinal between 0 and 1799),
 operation_id text not null check (length(operation_id) between 1 and 240),
 label text not null check (length(label) between 1 and 180),
 kind text not null check (kind in ('stage','world','asset','resource','physics','render','main-thread')),
 state text not null check (state in ('loading','loaded','failed')),
 started_ms double precision not null check (started_ms between 0 and 86400000),
 ended_ms double precision check (ended_ms between started_ms and 86400000),
 duration_ms double precision not null check (duration_ms between 0 and 86400000),
 bytes bigint check (bytes between 0 and 2147483647),
 transfer_bytes bigint check (transfer_bytes between 0 and 2147483647),
 cache_evidence text check (cache_evidence in ('network-observed','cache-or-service-worker','unknown')),
 primary key(session_id,ordinal)
);
create table public.runtime_samples (
 session_id uuid not null references public.performance_sessions(session_id) on delete cascade,
 sample_no int not null check (sample_no between 0 and 179),
 elapsed_ms bigint not null check (elapsed_ms between 0 and 86400000),
 metrics jsonb not null check (jsonb_typeof(metrics)='object' and octet_length(metrics::text)<=4096),
 primary key(session_id,sample_no)
);
create table public.performance_errors (
 session_id uuid not null references public.performance_sessions(session_id) on delete cascade,
 error_no int not null check (error_no between 0 and 1863),
 elapsed_ms bigint not null check (elapsed_ms between 0 and 86400000),
 code text not null check (code in ('startup-operation-failed','runtime-error','unhandled-rejection')),
 primary key(session_id,error_no)
);
alter table public.performance_sessions enable row level security;
alter table public.startup_operations enable row level security;
alter table public.runtime_samples enable row level security;
alter table public.performance_errors enable row level security;
revoke all on public.performance_sessions,public.startup_operations,public.runtime_samples,public.performance_errors from public,anon,authenticated;
grant select,insert,update on public.performance_sessions,public.startup_operations,public.runtime_samples,public.performance_errors to service_role;

-- Atomic idempotent upserts. Limits cap anonymous preview telemetry storage.
-- Browser identity is intentionally not trusted; UUID is a correlation ID.
create function public.ingest_performance_batch(p jsonb) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare sid uuid := (p->>'session_id')::uuid;
declare accepted uuid;
begin
 if octet_length(p::text)>100000 or jsonb_array_length(p->'operations')>100
    or jsonb_array_length(p->'samples')>20 or jsonb_array_length(p->'errors')>64 then
  return false;
 end if;
 -- Prevent concurrent new-session requests from bypassing the daily quota.
 if not exists(select 1 from public.performance_sessions where session_id=sid) then
  perform pg_catalog.pg_advisory_xact_lock(19312026);
  if not exists(select 1 from public.performance_sessions where session_id=sid)
     and (select count(*) from public.performance_sessions where started_at>=now()-interval '24 hours')>=25 then
   return false;
  end if;
 end if;
 insert into public.performance_sessions(session_id,build_id,environment,elapsed_ms,outcome,metadata)
 values(sid,p->>'build_id',p->>'environment',(p->>'elapsed_ms')::bigint,p->>'outcome',p->'metadata')
 on conflict(session_id) do update set
  last_seen_at=now(), elapsed_ms=greatest(public.performance_sessions.elapsed_ms,excluded.elapsed_ms),
  outcome=case when public.performance_sessions.outcome='loading' then excluded.outcome else public.performance_sessions.outcome end,
  batch_count=public.performance_sessions.batch_count+1
 where public.performance_sessions.batch_count<260
   and public.performance_sessions.build_id=excluded.build_id
   and public.performance_sessions.started_at>=now()-interval '24 hours'
 returning session_id into accepted;
 if accepted is null then return false; end if;
 insert into public.startup_operations(session_id,ordinal,operation_id,label,kind,state,started_ms,ended_ms,duration_ms,bytes,transfer_bytes,cache_evidence)
 select sid,x.ordinal,x.operation_id,x.label,x.kind,x.state,x.started_ms,x.ended_ms,x.duration_ms,x.bytes,x.transfer_bytes,x.cache_evidence
 from jsonb_to_recordset(p->'operations') as x(ordinal int,operation_id text,label text,kind text,state text,started_ms double precision,ended_ms double precision,duration_ms double precision,bytes bigint,transfer_bytes bigint,cache_evidence text)
 on conflict(session_id,ordinal) do update set state=excluded.state,ended_ms=excluded.ended_ms,duration_ms=excluded.duration_ms,bytes=excluded.bytes,transfer_bytes=excluded.transfer_bytes,cache_evidence=excluded.cache_evidence
 where public.startup_operations.state='loading' and public.startup_operations.operation_id=excluded.operation_id;
 insert into public.runtime_samples(session_id,sample_no,elapsed_ms,metrics)
 select sid,x.sample_no,x.elapsed_ms,x.metrics from jsonb_to_recordset(p->'samples') as x(sample_no int,elapsed_ms bigint,metrics jsonb)
 on conflict(session_id,sample_no) do nothing;
 insert into public.performance_errors(session_id,error_no,elapsed_ms,code)
 select sid,x.error_no,x.elapsed_ms,x.code from jsonb_to_recordset(p->'errors') as x(error_no int,elapsed_ms bigint,code text)
 on conflict(session_id,error_no) do nothing;
 return true;
end $$;
revoke all on function public.ingest_performance_batch(jsonb) from public,anon,authenticated;
grant execute on function public.ingest_performance_batch(jsonb) to service_role;
create extension if not exists pg_cron;
select cron.schedule('aob-performance-retention-v1','17 3 * * *',$job$delete from public.performance_sessions where started_at < now()-interval '30 days'$job$);
