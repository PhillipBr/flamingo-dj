create table if not exists public.dj_request_operators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.dj_request_operators enable row level security;
revoke all on public.dj_request_operators from anon, authenticated;
grant select on public.dj_request_operators to authenticated;
create policy "operators see their own access" on public.dj_request_operators
  for select to authenticated using (user_id = (select auth.uid()));

create table if not exists public.dj_guest_requests (
  id bigint generated always as identity primary key,
  song_id text not null check (char_length(song_id) between 1 and 40),
  title text not null check (char_length(title) between 1 and 500),
  artist text not null check (char_length(artist) between 1 and 500),
  guest_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'played')),
  created_at timestamptz not null default now(),
  unique (guest_id, song_id)
);
create index if not exists dj_guest_requests_newest on public.dj_guest_requests (created_at desc, id desc);
alter table public.dj_guest_requests enable row level security;
revoke all on public.dj_guest_requests from anon, authenticated;
grant select, delete on public.dj_guest_requests to authenticated;
grant update (status) on public.dj_guest_requests to authenticated;
create policy "operators manage requests" on public.dj_guest_requests
  for all to authenticated
  using (exists (select 1 from public.dj_request_operators where user_id = (select auth.uid())))
  with check (exists (select 1 from public.dj_request_operators where user_id = (select auth.uid())));

create or replace function public.submit_dj_guest_request(
  p_song_id text, p_title text, p_artist text, p_guest_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.dj_request_operators) then
    raise exception 'Requests are not open';
  end if;
  insert into public.dj_guest_requests (song_id, title, artist, guest_id)
  values (btrim(p_song_id), btrim(p_title), btrim(p_artist), p_guest_id)
  on conflict (guest_id, song_id) do nothing;
end;
$$;
revoke all on function public.submit_dj_guest_request(text, text, text, uuid) from public;
grant execute on function public.submit_dj_guest_request(text, text, text, uuid) to anon, authenticated;

-- Run separately with the email used to sign in to Flamingo DJ.
-- insert into public.dj_request_operators (user_id)
-- select id from auth.users where email = 'YOUR_DJ_ACCOUNT_EMAIL'
-- on conflict do nothing;
