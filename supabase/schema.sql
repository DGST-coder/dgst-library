-- DGST Library - full database structure (PostgreSQL / Supabase).
-- The prototype runs WITHOUT a database: it reads JSON files built by the pipeline.
-- Use this schema when DGST wants (a) optional viewer accounts that sync bookmarks/notes/quiz
-- scores across devices, or (b) to move the library data from JSON files into a database.

-- 1. Library content (written only by the pipeline with the service key)
create table if not exists videos (
  id text primary key,                         -- YouTube video id
  kind text not null check (kind in ('video','live','short')),
  title text not null,
  description text,
  published_at date,
  duration_sec int,
  views bigint,
  caption_tracks text[],                       -- languages available on YouTube
  first_seen timestamptz default now(),
  last_imported timestamptz default now(),
  transcript_status text default 'none' check (transcript_status in ('none','imported','not_available','failed')),
  transcript_hash text                          -- skip re-processing when unchanged
);
create table if not exists playlists (id text primary key, title text not null);
create table if not exists playlist_videos (playlist_id text references playlists on delete cascade, video_id text references videos on delete cascade, position int, primary key (playlist_id, video_id));
create table if not exists transcript_segments (
  video_id text references videos on delete cascade,
  t int not null,                               -- start time in seconds (from the caption file)
  text text not null,
  primary key (video_id, t)
);
create table if not exists categories (
  id text primary key, name text not null,
  status text not null default 'approved' check (status in ('approved','suggested','rejected')),
  rules text[]                                  -- matching rules, for audit
);
create table if not exists video_categories (
  video_id text references videos on delete cascade, category_id text references categories on delete cascade,
  coverage text check (coverage in ('main','reference')), matched_rule text, approved boolean default false,
  primary key (video_id, category_id)
);
create table if not exists speakers (id text primary key, name text not null);
create table if not exists video_speakers (
  video_id text references videos on delete cascade, speaker_id text references speakers on delete cascade,
  source text check (source in ('title','description','admin')), primary key (video_id, speaker_id)
);
create table if not exists enrichment (
  video_id text primary key references videos on delete cascade,
  status text not null default 'draft' check (status in ('draft','approved','rejected')),
  basis text check (basis in ('transcript','description')),
  summary text, notes text, chapters jsonb, quiz jsonb, practical jsonb, faqs jsonb,
  model text, transcript_hash text, cost_usd numeric(10,4),
  reviewed_by text, reviewed_at date, created_at timestamptz default now()
);
create table if not exists legal_references (
  id bigserial primary key, video_id text references videos on delete cascade,
  type text check (type in ('section','rule','notification','circular','case','citation','other')),
  text text not null, t int, quote text,
  status text not null default 'unverified' check (status in ('unverified','verified','superseded')),
  primary_source_url text, verified_by text, verified_on date,
  updated_position text                          -- later amendment / judgment, written by DGST
);
create table if not exists description_backups (id bigserial primary key, video_id text, title text, description text, taken_at timestamptz default now());

-- 2. Optional viewer accounts (Supabase Auth). Each viewer sees only their own rows.
create table if not exists user_bookmarks (user_id uuid references auth.users on delete cascade, video_id text, t int, created_at timestamptz default now(), primary key (user_id, video_id));
create table if not exists user_notes (user_id uuid references auth.users on delete cascade, video_id text, notes text, updated_at timestamptz default now(), primary key (user_id, video_id));
create table if not exists user_progress (user_id uuid references auth.users on delete cascade, video_id text, t int, updated_at timestamptz default now(), primary key (user_id, video_id));
create table if not exists user_quiz (user_id uuid references auth.users on delete cascade, video_id text, score int, total int, taken_at timestamptz default now(), primary key (user_id, video_id));

-- 3. Anonymous usage log (no names, emails or IP addresses)
create table if not exists events (id bigserial primary key, day date default current_date, kind text, video_id text, query text, n int default 0);

-- Row-level security
alter table videos enable row level security;            create policy "public read" on videos for select using (true);
alter table playlists enable row level security;         create policy "public read" on playlists for select using (true);
alter table playlist_videos enable row level security;   create policy "public read" on playlist_videos for select using (true);
alter table transcript_segments enable row level security; create policy "public read" on transcript_segments for select using (true);
alter table categories enable row level security;        create policy "public read" on categories for select using (status = 'approved');
alter table video_categories enable row level security;  create policy "public read" on video_categories for select using (true);
alter table speakers enable row level security;          create policy "public read" on speakers for select using (true);
alter table video_speakers enable row level security;    create policy "public read" on video_speakers for select using (true);
alter table enrichment enable row level security;        create policy "approved only" on enrichment for select using (status = 'approved');
alter table legal_references enable row level security;  create policy "public read" on legal_references for select using (true);
alter table description_backups enable row level security; -- no public policy: service key only
alter table events enable row level security;            create policy "anyone can log" on events for insert with check (kind in ('search','quiz','view','topic','question'));
alter table user_bookmarks enable row level security;    create policy "own rows" on user_bookmarks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter table user_notes enable row level security;        create policy "own rows" on user_notes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter table user_progress enable row level security;     create policy "own rows" on user_progress for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter table user_quiz enable row level security;         create policy "own rows" on user_quiz for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists seg_text_idx on transcript_segments using gin (to_tsvector('simple', text));
