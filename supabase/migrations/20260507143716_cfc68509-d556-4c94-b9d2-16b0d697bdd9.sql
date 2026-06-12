
-- Extensions
create extension if not exists vector;
create extension if not exists pgcrypto;

-- ============ ENUMS ============
create type public.app_role as enum ('admin', 'operator', 'viewer');
create type public.source_kind as enum ('arxiv', 'github', 'rss', 'hackernews', 'openalex');
create type public.signal_category as enum ('Infrastructure', 'Agents', 'OSS', 'Enterprise', 'LLMs', 'Uncategorized');
create type public.cluster_momentum as enum ('rising', 'stable', 'fading');
create type public.analysis_dimension as enum (
  'infrastructure','enterprise','coordination','automation','economic',
  'opportunity','strategic','risk','long_term','ecosystem'
);
create type public.content_type as enum ('newsletter', 'linkedin_post', 'linkedin_article', 'research_article');
create type public.content_status as enum ('pending', 'generating', 'ready', 'published', 'failed');
create type public.run_status as enum ('pending', 'running', 'success', 'failed');

-- ============ USER ROLES (separate table, never on profiles) ============
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

alter table public.user_roles enable row level security;

-- SECURITY DEFINER role check (avoids RLS recursion)
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

-- Convenience: any authenticated user is at least a viewer
create or replace function public.is_operator_or_admin(_user_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role in ('operator','admin')
  )
$$;

-- Auto-grant viewer role on signup
create or replace function public.handle_new_user_role()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.user_roles (user_id, role) values (new.id, 'viewer')
  on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user_role();

create policy "Users can read their own roles"
  on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "Admins manage roles"
  on public.user_roles for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- ============ SOURCES ============
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  kind public.source_kind not null,
  name text not null,
  url text not null,
  config jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  last_run_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.sources enable row level security;

-- ============ SIGNALS ============
create table public.signals (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources(id) on delete set null,
  external_id text,
  title text not null,
  url text,
  summary_raw text,
  category public.signal_category not null default 'Uncategorized',
  published_at timestamptz,
  ingested_at timestamptz not null default now(),
  content_hash text not null,
  embedding vector(1536),
  raw jsonb not null default '{}'::jsonb,
  unique (content_hash)
);
create index signals_published_at_idx on public.signals (published_at desc);
create index signals_category_idx on public.signals (category);
create index signals_embedding_idx on public.signals using ivfflat (embedding vector_cosine_ops) with (lists = 100);
alter table public.signals enable row level security;

-- ============ SIGNAL SCORES ============
create table public.signal_scores (
  id uuid primary key default gen_random_uuid(),
  signal_id uuid not null references public.signals(id) on delete cascade,
  scorer text not null,
  score int not null check (score between 0 and 100),
  rationale text,
  scored_at timestamptz not null default now(),
  unique (signal_id, scorer)
);
create index signal_scores_signal_idx on public.signal_scores (signal_id);
alter table public.signal_scores enable row level security;

-- ============ CLUSTERS ============
create table public.clusters (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  week_iso text not null,
  momentum public.cluster_momentum not null default 'stable',
  velocity_pct int not null default 0,
  signal_count int not null default 0,
  prev_count int not null default 0,
  centroid jsonb,
  created_at timestamptz not null default now(),
  unique (label, week_iso)
);
alter table public.clusters enable row level security;

create table public.cluster_signals (
  cluster_id uuid not null references public.clusters(id) on delete cascade,
  signal_id uuid not null references public.signals(id) on delete cascade,
  distance real,
  primary key (cluster_id, signal_id)
);
alter table public.cluster_signals enable row level security;

-- ============ ANALYSES ============
create table public.analyses (
  id uuid primary key default gen_random_uuid(),
  signal_id uuid not null references public.signals(id) on delete cascade,
  dimension public.analysis_dimension not null,
  body text not null,
  model text,
  created_at timestamptz not null default now(),
  unique (signal_id, dimension)
);
alter table public.analyses enable row level security;

-- ============ CONTENT ============
create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  type public.content_type not null,
  title text not null,
  status public.content_status not null default 'pending',
  body_md text,
  body_html text,
  meta jsonb not null default '{}'::jsonb,
  week_iso text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index content_items_status_idx on public.content_items (status, updated_at desc);
alter table public.content_items enable row level security;

create table public.content_sources (
  content_id uuid not null references public.content_items(id) on delete cascade,
  signal_id uuid not null references public.signals(id) on delete cascade,
  weight real not null default 1.0,
  primary key (content_id, signal_id)
);
alter table public.content_sources enable row level security;

-- ============ AGENT RUNS (debate loop + observability) ============
create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  workflow text not null,
  step text not null,
  status public.run_status not null default 'pending',
  parent_run_id uuid references public.agent_runs(id) on delete set null,
  input jsonb,
  output jsonb,
  model text,
  latency_ms int,
  cost_usd numeric(10,6),
  error text,
  created_at timestamptz not null default now()
);
create index agent_runs_workflow_idx on public.agent_runs (workflow, created_at desc);
alter table public.agent_runs enable row level security;

-- ============ INGEST RUNS ============
create table public.ingest_runs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  items_seen int not null default 0,
  items_new int not null default 0,
  items_failed int not null default 0,
  error text
);
create index ingest_runs_started_idx on public.ingest_runs (started_at desc);
alter table public.ingest_runs enable row level security;

-- ============ RLS POLICIES ============
-- Read policies: any authenticated user can read most things
create policy "auth read sources" on public.sources for select to authenticated using (true);
create policy "auth read signals" on public.signals for select to authenticated using (true);
create policy "auth read signal_scores" on public.signal_scores for select to authenticated using (true);
create policy "auth read clusters" on public.clusters for select to authenticated using (true);
create policy "auth read cluster_signals" on public.cluster_signals for select to authenticated using (true);
create policy "auth read analyses" on public.analyses for select to authenticated using (true);
create policy "auth read content_items" on public.content_items for select to authenticated using (true);
create policy "auth read content_sources" on public.content_sources for select to authenticated using (true);

-- Operator/admin write policies
create policy "ops write sources" on public.sources for all to authenticated
  using (public.is_operator_or_admin(auth.uid())) with check (public.is_operator_or_admin(auth.uid()));
create policy "ops write signals" on public.signals for all to authenticated
  using (public.is_operator_or_admin(auth.uid())) with check (public.is_operator_or_admin(auth.uid()));
create policy "ops write signal_scores" on public.signal_scores for all to authenticated
  using (public.is_operator_or_admin(auth.uid())) with check (public.is_operator_or_admin(auth.uid()));
create policy "ops write clusters" on public.clusters for all to authenticated
  using (public.is_operator_or_admin(auth.uid())) with check (public.is_operator_or_admin(auth.uid()));
create policy "ops write cluster_signals" on public.cluster_signals for all to authenticated
  using (public.is_operator_or_admin(auth.uid())) with check (public.is_operator_or_admin(auth.uid()));
create policy "ops write analyses" on public.analyses for all to authenticated
  using (public.is_operator_or_admin(auth.uid())) with check (public.is_operator_or_admin(auth.uid()));
create policy "ops write content_items" on public.content_items for all to authenticated
  using (public.is_operator_or_admin(auth.uid())) with check (public.is_operator_or_admin(auth.uid()));
create policy "ops write content_sources" on public.content_sources for all to authenticated
  using (public.is_operator_or_admin(auth.uid())) with check (public.is_operator_or_admin(auth.uid()));

-- Admin-only observability tables
create policy "admin read agent_runs" on public.agent_runs for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
create policy "admin write agent_runs" on public.agent_runs for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "admin read ingest_runs" on public.ingest_runs for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
create policy "admin write ingest_runs" on public.ingest_runs for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- updated_at trigger for content_items
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger content_items_touch before update on public.content_items
  for each row execute function public.touch_updated_at();

-- Seed sources
insert into public.sources (kind, name, url, config) values
  ('arxiv', 'arXiv cs.AI', 'http://export.arxiv.org/api/query', '{"query":"cat:cs.AI OR cat:cs.LG OR cat:cs.CL","max_results":50}'::jsonb),
  ('github', 'GitHub Trending AI', 'https://api.github.com/search/repositories', '{"q":"topic:llm OR topic:agents OR topic:ai-infrastructure","sort":"stars"}'::jsonb),
  ('hackernews', 'HN Top Stories', 'https://hacker-news.firebaseio.com/v0', '{"limit":30}'::jsonb),
  ('rss', 'Anthropic Blog', 'https://www.anthropic.com/news/rss.xml', '{}'::jsonb),
  ('rss', 'OpenAI Blog', 'https://openai.com/news/rss.xml', '{}'::jsonb);
