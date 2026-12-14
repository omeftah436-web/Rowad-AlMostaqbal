-- إضافات آمنة لمحرك البناء: لا تحذف الجداول الحالية ولا تنفذ SQL مولّدًا من الذكاء الاصطناعي.
create table if not exists public.workspace_generations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  project_name text not null check (char_length(project_name) between 1 and 120),
  project_type text not null default '',
  brief text not null check (char_length(brief) between 30 and 12000),
  result jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists workspace_generations_owner_created_idx
  on public.workspace_generations(owner_id, created_at desc);
alter table public.workspace_generations enable row level security;
drop policy if exists "Users read their own generations" on public.workspace_generations;
create policy "Users read their own generations" on public.workspace_generations
  for select to authenticated using (auth.uid() = owner_id);
drop policy if exists "Users add their own generations" on public.workspace_generations;
create policy "Users add their own generations" on public.workspace_generations
  for insert to authenticated with check (auth.uid() = owner_id);

-- جدول داخلي لمحاولات الدخول. لا توجد له سياسات للمستخدمين؛ تستخدمه الدالة الخادمية فقط.
create table if not exists public.username_auth_attempts (
  id bigint generated always as identity primary key,
  lookup_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists username_auth_attempts_lookup_created_idx
  on public.username_auth_attempts(lookup_hash, created_at desc);
alter table public.username_auth_attempts enable row level security;

-- ملفات المخرجات تحفظ كبيانات مشروع ولا تنفذ تلقائيًا.
create table if not exists public.workspace_generated_files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  generation_id uuid not null references public.workspace_generations(id) on delete cascade,
  file_path text not null check (char_length(file_path) between 1 and 180),
  language text not null default 'text',
  content text not null check (char_length(content) <= 200000),
  created_at timestamptz not null default now(),
  unique(generation_id, file_path)
);
create index if not exists workspace_generated_files_owner_idx
  on public.workspace_generated_files(owner_id, generation_id);
alter table public.workspace_generated_files enable row level security;
drop policy if exists "Users read their own generated files" on public.workspace_generated_files;
create policy "Users read their own generated files" on public.workspace_generated_files
  for select to authenticated using (auth.uid() = owner_id);
drop policy if exists "Users add their own generated files" on public.workspace_generated_files;
create policy "Users add their own generated files" on public.workspace_generated_files
  for insert to authenticated with check (
    auth.uid() = owner_id and exists (
      select 1 from public.workspace_generations g
      where g.id = generation_id and g.owner_id = auth.uid()
    )
  );
