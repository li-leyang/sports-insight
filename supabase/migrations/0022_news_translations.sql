-- News in Chinese: each headline item's title and a one or two sentence summary, machine translated once by the
-- news job (src/features/brief/translate-job.ts, Gemini's free tier) and kept with the item. The page shows them
-- in Chinese, marked as AI translation, with the English original a tap away; an item without one shows in English.
-- brief_view and brief_ingest_state return whole news_items rows, so the new columns reach the app as they are.

alter table public.news_items
  add column title_zh text check (length(title_zh) between 1 and 300),
  add column summary_zh text check (length(summary_zh) <= 600),
  -- The model that translated it and when (shown with it: it is AI-generated).
  add column zh_model text check (length(zh_model) <= 100),
  add column zh_at timestamptz;

-- As in 0015_daily_brief.sql, except that an item whose title or summary changes loses its translation (it no
-- longer says the same), so the job translates it again.
create or replace function public.add_news_items(token text, items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  added integer;
begin
  perform private.check_brief_writer(token);
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 1000 then
    raise exception 'items must be an array of at most 1000' using errcode = '22023';
  end if;
  insert into public.news_items (id, source, kind, topic, title, summary, url, published_at, byline, reporter,
                                 paywalled, players, teams, game_id, body)
  select i.id, i.source, i.kind, i.topic, i.title, i.summary, i.url, i.published_at, i.byline, i.reporter,
         coalesce(i.paywalled, false), coalesce(i.players, '{}'), coalesce(i.teams, '{}'), i.game_id, i.body
  from jsonb_populate_recordset(null::public.news_items, items) i
  on conflict (id) do update
    set kind = excluded.kind, topic = excluded.topic, title = excluded.title, summary = excluded.summary,
        url = excluded.url, published_at = excluded.published_at, byline = excluded.byline,
        reporter = excluded.reporter, paywalled = excluded.paywalled, players = excluded.players,
        teams = excluded.teams, game_id = excluded.game_id, body = coalesce(excluded.body, news_items.body),
        title_zh = case when news_items.title = excluded.title
                         and news_items.summary is not distinct from excluded.summary
                        then news_items.title_zh end,
        summary_zh = case when news_items.title = excluded.title
                           and news_items.summary is not distinct from excluded.summary
                          then news_items.summary_zh end,
        zh_model = case when news_items.title = excluded.title
                         and news_items.summary is not distinct from excluded.summary
                        then news_items.zh_model end,
        zh_at = case when news_items.title = excluded.title
                      and news_items.summary is not distinct from excluded.summary
                     then news_items.zh_at end;
  get diagnostics added = row_count;
  return added;
end;
$$;

-- Stores translations: `rows` is a JSON array of {id, title, title_zh, summary_zh, model}. Each goes to its item
-- only while the item's title is still `title`, the one translated; one changed since is left for the next run.
create or replace function public.save_news_translations(token text, rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved integer;
begin
  perform private.check_brief_writer(token);
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 200 then
    raise exception 'rows must be an array of at most 200' using errcode = '22023';
  end if;
  update public.news_items n
    set title_zh = r.title_zh, summary_zh = nullif(r.summary_zh, ''), zh_model = r.model, zh_at = now()
    from jsonb_to_recordset(rows) as r(id text, title text, title_zh text, summary_zh text, model text)
    where n.id = r.id and n.title = r.title;
  get diagnostics saved = row_count;
  return saved;
end;
$$;

revoke all on function public.save_news_translations(text, jsonb) from public;
-- The token is the check; the app calls it with the publishable key, as it does add_news_items.
grant execute on function public.save_news_translations(text, jsonb) to anon, authenticated;
