-- روّاد المستقبل: مخطط قاعدة البيانات الأولي
-- شغّلي هذا الملف من Supabase SQL Editor.

create table if not exists public.workspace_products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '',
  status text not null default 'فكرة جديدة',
  version text not null default '1.0.0',
  preview_url text not null default '',
  client_name text not null default '',
  agreement_date date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists workspace_products_owner_updated_idx on public.workspace_products(owner_id, updated_at desc);

create table if not exists public.workspace_activity (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists workspace_activity_owner_created_idx on public.workspace_activity(owner_id, created_at desc);

alter table public.workspace_products enable row level security;
alter table public.workspace_activity enable row level security;

drop policy if exists "Users manage their own workspace products" on public.workspace_products;
create policy "Users manage their own workspace products" on public.workspace_products
  for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "Users manage their own workspace activity" on public.workspace_activity;
create policy "Users manage their own workspace activity" on public.workspace_activity
  for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
