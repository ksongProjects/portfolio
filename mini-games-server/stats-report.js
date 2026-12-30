import { CHAMBER } from './rules/arcade-chamber.js';

const MOST = 40; // lines in one table
const AWAY = 3; // days without a player until we say that they have stopped

/** Everything the stats page shows about the last `days` days. The database does the work, so that running matches do not feel it. */
export async function report(sql, { days, now, zone }) {
  const since = new Date(now - days * 86_400_000);
  const day = sql`(at at time zone ${zone})::date`;
  const secs = sql`case when jsonb_typeof(data->'secs') = 'number' then (data->>'secs')::float end`;
  const matches = sql`select *, ${secs} as secs, (data->>'won')::boolean as won, data->>'end' = 'quit' as quit, split_part(what, '/', 1) as mode from arcade_events where kind = 'match' and at >= ${since}`;
  /** One after the other: this shares two connections with the saving, and nobody waits but us. */
  const queries = {
    sums: sql`
      with m as (${matches}), firsts as (select player, min(at) as first from arcade_events group by player)
      select (select count(distinct player) from arcade_events where at >= ${since})::int as players,
        (select count(*) from firsts where first >= ${since})::int as fresh,
        (select count(*) from arcade_events where kind = 'open' and at >= ${since})::int as visits,
        (select count(*) from m)::int as matches, coalesce((select sum(secs) from m), 0)::float as played,
        coalesce((select sum(${secs}) from arcade_events where kind = 'page' and at >= ${since}), 0)::float as used,
        (select count(*) from arcade_events)::int as kept, (select min(at) from arcade_events) as oldest`,
    days: sql`
      select d::date::text as day, count(distinct e.player)::int as players, (count(*) filter (where e.kind = 'match'))::int as matches
      from generate_series((${since}::timestamptz at time zone ${zone})::date + 1, (${now}::timestamptz at time zone ${zone})::date, interval '1 day') d
      left join arcade_events e on (e.at at time zone ${zone})::date = d::date and e.at >= ${since} group by d order by d`,
    hours: sql`
      select h::int as hour, count(e.id)::int as matches from generate_series(0, 23) h
      left join arcade_events e on e.kind = 'match' and e.at >= ${since} and extract(hour from e.at at time zone ${zone}) = h group by h order by h`,
    back: sql`
      with firsts as (select player, min(${day}) as first from arcade_events group by player),
        seen as (select distinct player, ${day} as day from arcade_events), today as (select (${now}::timestamptz at time zone ${zone})::date as day)
      select n::int as after, count(*)::int as players, (count(*) filter (where exists (select 1 from seen s where s.player = f.player and s.day >= f.first + n)))::int as back
      from firsts f, today t, unnest(array[1, 3, 7, 30]) n where f.first + n <= t.day group by n order by n`,
    modes: sql`
      select case when mode in ('queue', 'room') then what else mode end as name, count(*)::int as matches, count(distinct player)::int as players, coalesce(sum(secs), 0)::float as secs,
        avg(won::int)::float as won, avg(quit::int)::float as quit from (${matches}) m group by 1 order by matches desc limit ${MOST}`,
    levels: sql`
      select what as name, count(*)::int as tries, count(distinct player)::int as players, (count(*) filter (where won))::int as wins, (count(*) filter (where quit))::int as quits,
        (count(distinct player) filter (where won))::int as winners, avg(secs)::float as secs, avg((data->>'lost')::float)::float as lost,
        mode() within group (order by nullif(data->>'why', '')) filter (where not won) as why
      from (${matches}) m where mode in ('tale', 'story', 'weekly') group by what order by (count(*) filter (where won) + 1.0) / (count(*) + 2), tries desc limit 80`,
    foes: sql`
      select o->>1 as name, count(*)::int as count, count(distinct player)::int as players from (${matches}) m, jsonb_array_elements(data->'outs') o group by 1 order by 2 desc limit ${MOST}`,
    stopped: sql`
      with last as (select distinct on (player) player, at, what, data from arcade_events where kind = 'match' order by player, at desc, id desc),
        seen as (select player, max(at) as at from arcade_events group by player)
      select l.what as name, count(*)::int as players, (count(*) filter (where l.data->>'won' = 'true'))::int as won, (count(*) filter (where l.data->>'end' = 'quit'))::int as quit
      from last l join seen s using (player) where s.at < ${now}::timestamptz - ${AWAY} * interval '1 day' and s.at >= ${since} group by 1 order by 2 desc, 1 limit ${MOST}`,
    gear: sql`
      with m as (${matches}), used as (
        select 'weapon' as sort, data->>'gun' as name, player, won from m
        union all select 'upgrade', a, player, won from m, jsonb_array_elements_text(data->'ammo') a
        union all select 'trait', a, player, won from m, jsonb_array_elements_text(data->'traits') a
        union all select 'hat', data->>'hat', player, won from m where data->>'hat' <> ''
        union all select 'outfit', data->>'outfit', player, won from m where data->>'outfit' <> ''
        union all select 'reward picked', a, player, won from m, jsonb_array_elements_text(data->'picks') a)
      select sort, name, count(*)::int as matches, count(distinct player)::int as players, avg(won::int)::float as won from used where name is not null group by 1, 2 order by 1, 3 desc limit 120`,
    shop: sql`
      select what as name, (count(*) filter (where data->>'no' = ''))::int as done, (count(*) filter (where data->>'no' in ('gold', 'gems')))::int as poor,
        (count(*) filter (where data->>'no' = 'level'))::int as young, (count(*) filter (where data->>'no' = 'soon'))::int as soon, count(distinct player)::int as players
      from arcade_events where kind in ('shop', 'wish') and at >= ${since} group by 1 order by 2 desc, 3 desc limit 80`,
    waves: sql`
      select what as name, count(*)::int as runs, avg((data->>'wave')::float)::float as wave, max((data->>'wave')::float)::int as best, avg(quit::int)::float as quit from (${matches}) m where mode = 'waves' group by 1 order by 2 desc`,
    jobs: sql`
      select split_part(what, '/', 1) as name, count(*)::int as tries, count(distinct player)::int as players, avg((what like '%/won')::int)::float as won, avg((data->>'rounds')::float)::float as rounds, avg(${secs})::float as secs
      from arcade_events where kind = 'army' and at >= ${since} group by 1 order by 2 desc`,
    units: sql`
      select unit as name, count(*)::int as tries, count(distinct player)::int as players, avg((what like '%/won')::int)::float as won
      from arcade_events, unnest(string_to_array(data->>'team', ' ')) as unit where kind = 'army' and unit <> '' and at >= ${since} group by 1 order by 2 desc`,
    chamber: sql`
      select split_part(what, '/', 2) as dummy, split_part(what, '/', 3) as distance, data->>'gun' as gun, count(*)::int as count, count(distinct player)::int as players,
        avg((data->>'soak')::float)::float as soak, avg((data->>'dps')::float)::float as dps, avg((data->>'burst')::float)::float as burst, avg((data->>'rate')::float)::float as rate, avg((data->>'tank')::float)::float as tank,
        avg((data->>'hit')::float)::float as hit, avg((data->>'slow')::float)::float as slow
      from arcade_events where kind = 'chamber' and data->>'rules' = ${String(CHAMBER)} and what like 'robot/%' and at >= ${since} group by 1, 2, 3 order by 1, 2, dps desc nulls last limit 120`,
    builds: sql`
      with r as (select *, split_part(what, '/', 1) as by, split_part(what, '/', 2) as dummy, split_part(what, '/', 3) as distance from arcade_events where kind = 'chamber' and data->>'rules' = ${String(CHAMBER)} and at >= ${since})
      select dummy, distance, data->>'gun' as gun, data->'ammo' as ammo, data->'traits' as traits, data->'finds' as finds, coalesce(data->>'style', '') as style, count(*)::int as count, count(distinct player)::int as players,
        avg((data->>'soak')::float)::float as soak, avg((data->>'dps')::float)::float as dps
      from r where by = 'robot' group by 1, 2, 3, 4, 5, 6, 7, data->'low' order by dps desc nulls last, count desc limit ${MOST}`,
    hands: sql`
      with r as (select *, split_part(what, '/', 1) as by, split_part(what, '/', 2) as dummy from arcade_events where kind = 'chamber' and data->>'rules' = ${String(CHAMBER)} and at >= ${since})
      select data->>'gun' as gun, dummy, (count(*) filter (where by = 'hand'))::int as count, (count(distinct player) filter (where by = 'hand'))::int as players,
        (avg((data->>'hit')::float) filter (where by = 'hand'))::float as hit, (avg((data->>'hit')::float) filter (where by = 'robot'))::float as robot,
        (avg((data->>'dps')::float) filter (where by = 'hand'))::float as dps, (avg((data->>'dps')::float) filter (where by = 'robot'))::float as best
      from r group by 1, 2 having count(*) filter (where by = 'hand') > 0 order by 3 desc limit ${MOST}`,
    tested: sql`
      with r as (select * from arcade_events where kind = 'chamber' and data->>'rules' = ${String(CHAMBER)} and at >= ${since}), used as (
        select 'Weapon' as sort, data->>'gun' as name, player from r
        union all select 'Upgrade', a, player from r, jsonb_array_elements_text(data->'ammo') a
        union all select 'Trait', a, player from r, jsonb_array_elements_text(data->'traits') a
        union all select 'Find', a, player from r, jsonb_object_keys(data->'finds') a)
      select sort, name, count(*)::int as count, count(distinct player)::int as players from used group by 1, 2 order by 3 desc limit ${MOST}`,
    waits: sql`
      select what as name, count(*)::int as count, avg(${secs})::float as secs, avg((data->>'got')::boolean::int)::float as got from arcade_events where kind = 'wait' and at >= ${since} group by 1 order by 2 desc`,
    pages: sql`
      select what as name, count(*)::int as count, count(distinct player)::int as players, avg(${secs})::float as secs from arcade_events where kind = 'page' and at >= ${since} group by 1 order by 2 desc limit ${MOST}`,
    clips: sql`
      select what as name, count(*)::int as count, avg((data->>'skipped')::boolean::int)::float as skipped, avg(${secs})::float as secs from arcade_events where kind = 'clip' and at >= ${since} group by 1 order by 3 desc, 2 desc limit ${MOST}`,
    taps: sql`select what as name, count(*)::int as count, count(distinct player)::int as players from arcade_events where kind = 'tap' and at >= ${since} group by 1 order by 2 desc limit ${MOST}`,
    smooth: sql`
      select coalesce(data->>'phone', '?') as phone, coalesce(data->>'version', '?') as version, count(*)::int as matches, avg((data->>'fps')::float)::float as fps, avg((data->>'low')::float)::float as low,
        avg((data->>'ping')::float)::float as ping, max((data->>'hz')::float)::float as hz from arcade_events where kind = 'smooth' and at >= ${since} group by 1, 2 order by fps limit ${MOST}`,
    errors: sql`
      select what, coalesce(data->>'text', '') as text, coalesce(data->>'version', '') as version, count(*)::int as count, count(distinct player)::int as players, max(at) as at from arcade_events
      where kind in ('error', 'net') and at >= ${since} group by 1, 2, 3 order by count desc limit ${MOST}`,
    phones: sql`
      with last as (select distinct on (player) player, data from arcade_events where kind = 'open' and at >= ${since} order by player, at desc, id desc)
      select sort, coalesce(data->>sort, '?') as name, count(*)::int as players from last, unnest(array['os', 'phone', 'version', 'language', 'zone']) sort group by 1, 2 order by 1, 3 desc limit 120`,
    settings: sql`
      with last as (select distinct on (player, what) player, what, data->>'to' as value from arcade_events where kind = 'set' and at >= ${since} order by player, what, at desc, id desc)
      select what as name, value, count(*)::int as players from last group by 1, 2 order by 3 desc, 1 limit ${MOST}`,
    newest: sql`select at, left(player, 6) as player, kind, what, data from arcade_events order by at desc, id desc limit 60`,
    months: sql`
      select to_char(day, 'YYYY-MM') as month, (max(players) filter (where kind = ''))::int as players, coalesce(sum(count) filter (where kind = 'match'), 0)::int as matches,
        coalesce(sum(secs) filter (where kind = 'match'), 0)::float as secs from arcade_event_days group by 1 order by 1 desc limit 24`,
  };
  const found = { range: days, now };
  for (const [name, query] of Object.entries(queries)) found[name] = [...await query].map((row) => ({ ...row }));
  [found.sums] = found.sums;
  return found;
}
