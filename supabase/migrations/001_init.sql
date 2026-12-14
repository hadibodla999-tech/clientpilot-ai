create extension if not exists vector;

create table businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  slug text not null unique,
  weekly_hours jsonb not null default '{}',
  slot_duration_mins int not null default 30,
  timezone text not null default 'UTC',
  deposit_cents int not null default 0,
  created_at timestamptz not null default now()
);

create table knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  source_title text,
  content text not null,
  embedding vector(768) not null,
  created_at timestamptz not null default now()
);
create index knowledge_chunks_business_id_idx on knowledge_chunks (business_id);
create index knowledge_chunks_embedding_idx on knowledge_chunks using hnsw (embedding vector_cosine_ops);

create table leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  name text,
  email text,
  phone text,
  intent text,
  budget text,
  timeline text,
  qualified boolean not null default false,
  raw_json jsonb,
  created_at timestamptz not null default now()
);
create index leads_business_id_idx on leads (business_id);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  lead_id uuid references leads (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  payment_status text not null default 'not_required' check (payment_status in ('not_required', 'unpaid', 'paid')),
  stripe_session_id text,
  created_at timestamptz not null default now()
);
-- Blocks double-booking. shortcut: a cancelled booking still holds its slot, add a partial index when cancel is built.
create unique index bookings_business_id_starts_at_key on bookings (business_id, starts_at);

alter table businesses enable row level security;
alter table knowledge_chunks enable row level security;
alter table leads enable row level security;
alter table bookings enable row level security;

create policy owner_all on businesses for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy owner_all on knowledge_chunks for all to authenticated
  using (business_id in (select id from businesses where owner_id = auth.uid()))
  with check (business_id in (select id from businesses where owner_id = auth.uid()));

create policy owner_all on leads for all to authenticated
  using (business_id in (select id from businesses where owner_id = auth.uid()))
  with check (business_id in (select id from businesses where owner_id = auth.uid()));

create policy owner_all on bookings for all to authenticated
  using (business_id in (select id from businesses where owner_id = auth.uid()))
  with check (business_id in (select id from businesses where owner_id = auth.uid()));

-- Runs as the caller: the widget uses the service role, the dashboard is limited by RLS.
create function match_knowledge_chunks(
  query_embedding vector(768),
  target_business_id uuid,
  match_count int
) returns table (id uuid, source_title text, content text, similarity float)
language sql stable as $$
  select id, source_title, content, 1 - (embedding <=> query_embedding) as similarity
  from knowledge_chunks
  where business_id = target_business_id
  order by embedding <=> query_embedding
  limit match_count;
$$;
