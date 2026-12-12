-- Job search: structured details on every posting, and one search function behind every filter.
-- Safe to run more than once. Paste the whole file into the Supabase SQL editor; it finishes quickly.
-- Then run 20261215120100_job_search_backfill.sql on its own to fill in the existing rows.

alter table public.jobs
  add column if not exists work_mode text,
  add column if not exists job_type text,
  add column if not exists countries text[] not null default '{}',
  add column if not exists city text,
  add column if not exists experience_level text,
  add column if not exists salary_min numeric,
  add column if not exists salary_max numeric,
  add column if not exists salary_currency text,
  add column if not exists salary_period text,
  add column if not exists mentions_visa boolean not null default false,
  add column if not exists direct_employer boolean not null default false,
  add column if not exists company_key text not null default '',
  add column if not exists company_domain text,
  add column if not exists search_tsv tsvector,
  add column if not exists search_head tsvector;

-- Companies ------------------------------------------------------------------

create table if not exists public.companies (
  company_key text primary key,
  domain text,
  logo_url text,
  updated_at timestamptz not null default now()
);

alter table public.companies enable row level security;
drop policy if exists companies_select_all on public.companies;
create policy companies_select_all on public.companies for select to anon, authenticated using (true);
grant select on public.companies to anon, authenticated;
grant select, insert, update on public.companies to service_role;

insert into public.companies (company_key, domain) values
  ('stripe', 'stripe.com'),
  ('airbnb', 'airbnb.com'),
  ('figma', 'figma.com'),
  ('groww', 'groww.in'),
  ('druva', 'druva.com'),
  ('rubrik', 'rubrik.com'),
  ('razorpay', 'razorpay.com'),
  ('razorpay software private limited', 'razorpay.com'),
  ('observe ai', 'observe.ai'),
  ('commvault', 'commvault.com'),
  ('netskope', 'netskope.com'),
  ('zscaler', 'zscaler.com'),
  ('okta', 'okta.com'),
  ('twilio', 'twilio.com'),
  ('samsara', 'samsara.com'),
  ('databricks', 'databricks.com'),
  ('mongodb', 'mongodb.com'),
  ('elastic', 'elastic.co'),
  ('singlestore', 'singlestore.com'),
  ('yugabyte', 'yugabyte.com'),
  ('starburst', 'starburst.io'),
  ('fivetran', 'fivetran.com'),
  ('mixpanel', 'mixpanel.com'),
  ('new relic', 'newrelic.com'),
  ('datadog', 'datadoghq.com'),
  ('sumo logic', 'sumologic.com'),
  ('grafana labs', 'grafana.com'),
  ('wiz', 'wiz.io'),
  ('orca security', 'orca.security'),
  ('sentinelone', 'sentinelone.com'),
  ('fastly', 'fastly.com'),
  ('gitlab', 'gitlab.com'),
  ('jfrog', 'jfrog.com'),
  ('launchdarkly', 'launchdarkly.com'),
  ('anthropic', 'anthropic.com'),
  ('scale ai', 'scale.com'),
  ('together ai', 'together.ai'),
  ('glean', 'glean.com'),
  ('coinbase', 'coinbase.com'),
  ('bitgo', 'bitgo.com'),
  ('seekout', 'seekout.com'),
  ('karat', 'karat.com'),
  ('hackerrank', 'hackerrank.com'),
  ('turing', 'turing.com'),
  ('roblox', 'roblox.com'),
  ('scopely', 'scopely.com'),
  ('duolingo', 'duolingo.com'),
  ('coursera', 'coursera.org'),
  ('smartsheet', 'smartsheet.com'),
  ('salesloft', 'salesloft.com'),
  ('showpad', 'showpad.com'),
  ('toast', 'toasttab.com'),
  ('flexport', 'flexport.com'),
  ('project44', 'project44.com'),
  ('fourkites', 'fourkites.com'),
  ('waymo', 'waymo.com'),
  ('zocdoc', 'zocdoc.com'),
  ('komodo health', 'komodohealth.com'),
  ('stockx', 'stockx.com'),
  ('navan', 'navan.com'),
  ('tripactions', 'navan.com'),
  ('zuora', 'zuora.com'),
  ('adyen', 'adyen.com'),
  ('payoneer', 'payoneer.com'),
  ('tide', 'tide.co'),
  ('celonis', 'celonis.com'),
  ('agoda', 'agoda.com'),
  ('pure storage', 'purestorage.com'),
  ('neo4j', 'neo4j.com'),
  ('inmobi', 'inmobi.com'),
  ('glance', 'glance.com'),
  ('pubmatic', 'pubmatic.com'),
  ('yext', 'yext.com'),
  ('appian', 'appian.com'),
  ('tower research capital', 'tower-research.com'),
  ('imc', 'imc.com'),
  ('imc trading', 'imc.com'),
  ('coupang', 'coupang.com'),
  ('6sense', '6sense.com'),
  ('moloco', 'moloco.com'),
  ('taboola', 'taboola.com'),
  ('xendit', 'xendit.co'),
  ('netradyne', 'netradyne.com'),
  ('anaplan', 'anaplan.com'),
  ('zenoti', 'zenoti.com'),
  ('bloomreach', 'bloomreach.com'),
  ('highradius', 'highradius.com'),
  ('sigmoid', 'sigmoid.com'),
  ('squarepoint capital', 'squarepoint-capital.com'),
  ('worldquant', 'worldquant.com'),
  ('point72', 'point72.com'),
  ('jump trading', 'jumptrading.com'),
  ('palantir', 'palantir.com'),
  ('netflix', 'netflix.com'),
  ('meesho', 'meesho.com'),
  ('cred', 'cred.club'),
  ('paytm', 'paytm.com'),
  ('zeta', 'zeta.tech'),
  ('mindtickle', 'mindtickle.com'),
  ('fampay', 'fampay.in'),
  ('hevodata', 'hevodata.com'),
  ('pocketfm', 'pocketfm.com'),
  ('spotify', 'spotify.com'),
  ('outreach', 'outreach.io'),
  ('veeva', 'veeva.com'),
  ('gohighlevel', 'gohighlevel.com'),
  ('cyderes', 'cyderes.com'),
  ('nium', 'nium.com'),
  ('xsolla', 'xsolla.com'),
  ('acceldata', 'acceldata.io'),
  ('ashby', 'ashbyhq.com'),
  ('openai', 'openai.com'),
  ('notion', 'notion.so'),
  ('elevenlabs', 'elevenlabs.io'),
  ('harvey', 'harvey.ai'),
  ('zapier', 'zapier.com'),
  ('apollo', 'apollo.io'),
  ('plane', 'plane.so'),
  ('cognition', 'cognition.ai'),
  ('snowflake', 'snowflake.com'),
  ('temporal', 'temporal.io'),
  ('clickhouse', 'clickhouse.com'),
  ('cerebras', 'cerebras.ai'),
  ('sarvam', 'sarvam.ai'),
  ('composio', 'composio.dev'),
  ('spotdraft', 'spotdraft.com'),
  ('smallest', 'smallest.ai'),
  ('atlan', 'atlan.com'),
  ('tekion', 'tekion.com'),
  ('signoz', 'signoz.io'),
  ('nebius', 'nebius.com'),
  ('thumbtack', 'thumbtack.com'),
  ('monday com', 'monday.com'),
  ('cribl', 'cribl.io'),
  ('qualtrics', 'qualtrics.com'),
  ('andurilindustries', 'anduril.com'),
  ('anduril industries', 'anduril.com')
on conflict (company_key) do nothing;

-- Places ---------------------------------------------------------------------

create table if not exists public.job_places (
  code text primary key,
  names text not null,   -- regex alternation of country names
  cities text not null   -- regex alternation of well-known cities
);
alter table public.job_places enable row level security;

insert into public.job_places (code, names, cities) values
  ('IN', 'india|bharat', 'bengaluru|bangalore|hyderabad|pune|mumbai|delhi|new delhi|gurgaon|gurugram|noida|chennai|kolkata|ahmedabad|coimbatore|kochi|jaipur|indore|chandigarh'),
  ('US', 'united states( of america)?|usa|u\.s\.a?\.?', 'new york|nyc|san francisco|seattle|austin|boston|chicago|los angeles|denver|atlanta|dallas|houston|miami|washington|san jose|mountain view|palo alto|sunnyvale|new mexico|portland|philadelphia|phoenix|san diego'),
  ('GB', 'united kingdom|uk|england|scotland|wales|great britain', 'london|manchester|birmingham|edinburgh|bristol|leeds|glasgow|cambridge|oxford|belfast'),
  ('DE', 'germany|deutschland', 'berlin|münchen|munich|hamburg|köln|cologne|frankfurt|stuttgart|düsseldorf|dusseldorf|leipzig|dresden|hannover|nürnberg|nuremberg|bremen|dortmund|essen|bonn|karlsruhe|mannheim|augsburg|münster'),
  ('CH', 'switzerland|schweiz|suisse', 'zürich|zurich|geneva|genève|bern|basel|lausanne|luzern|zug|winterthur'),
  ('NL', 'netherlands|nederland', 'amsterdam|rotterdam|utrecht|eindhoven|the hague|den haag|delft'),
  ('FR', 'france', 'paris|lyon|marseille|toulouse|lille|nantes|bordeaux'),
  ('CA', 'canada', 'toronto|vancouver|montreal|montréal|ottawa|calgary'),
  ('AU', 'australia', 'sydney|melbourne|brisbane|perth|adelaide'),
  ('IE', 'ireland', 'dublin|cork|galway'),
  ('ES', 'spain|españa', 'madrid|barcelona|valencia|málaga|malaga'),
  ('IT', 'italy|italia', 'milan|milano|rome|roma|turin'),
  ('PL', 'poland|polska', 'warsaw|krakow|kraków|wroclaw|wrocław|gdansk'),
  ('PT', 'portugal', 'lisbon|lisboa|porto'),
  ('AT', 'austria|österreich', 'vienna|wien|graz|linz|salzburg'),
  ('BE', 'belgium|belgië|belgique', 'brussels|antwerp|ghent'),
  ('SE', 'sweden', 'stockholm|gothenburg|malmö'),
  ('DK', 'denmark', 'copenhagen|aarhus'),
  ('NO', 'norway', 'oslo|bergen'),
  ('FI', 'finland', 'helsinki|espoo'),
  ('CZ', 'czechia|czech republic', 'prague|brno'),
  ('RO', 'romania', 'bucharest|cluj'),
  ('HR', 'croatia', 'zagreb'),
  ('SG', 'singapore', 'singapore'),
  ('AE', 'united arab emirates|uae', 'dubai|abu dhabi'),
  ('JP', 'japan', 'tokyo|osaka'),
  ('CN', 'china', 'beijing|shanghai|shenzhen'),
  ('HK', 'hong kong', 'hong kong'),
  ('IL', 'israel', 'tel aviv'),
  ('BR', 'brazil|brasil', 'são paulo|sao paulo|rio de janeiro'),
  ('MX', 'mexico|méxico', 'mexico city|guadalajara|monterrey'),
  ('AR', 'argentina', 'buenos aires'),
  ('CO', 'colombia', 'bogota|bogotá|medellin|medellín'),
  ('ZA', 'south africa', 'cape town|johannesburg'),
  ('PH', 'philippines', 'manila'),
  ('ID', 'indonesia', 'jakarta'),
  ('MY', 'malaysia', 'kuala lumpur'),
  ('NZ', 'new zealand', 'auckland|wellington'),
  ('KR', 'south korea|korea', 'seoul')
on conflict (code) do update set names = excluded.names, cities = excluded.cities;

-- Extraction -----------------------------------------------------------------

create or replace function public.jobs_decode(value text) returns text
language plpgsql immutable as $$
declare
  out text := value;
  hit text[];
begin
  if out is null or position('&' in out) = 0 then return out; end if;
  for hit in select regexp_matches(value, '&#([0-9]{2,5});', 'g') loop
    -- Zero and half of a surrogate pair are not characters; chr() would abort the whole import.
    continue when hit[1]::int = 0 or hit[1]::int between 55296 and 57343;
    out := replace(out, '&#' || hit[1] || ';', chr(hit[1]::int));
  end loop;
  out := replace(out, '&#x27;', '''');
  out := replace(out, '&quot;', '"');
  out := replace(out, '&apos;', '''');
  out := replace(out, '&nbsp;', ' ');
  out := replace(out, '&lt;', '<');
  out := replace(out, '&gt;', '>');
  return replace(out, '&amp;', '&');
end $$;

create or replace function public.jobs_company_key(value text) returns text
language sql immutable as $$
  select btrim(regexp_replace(lower(coalesce(value, '')), '[^[:alnum:]]+', ' ', 'g'))
$$;

create or replace function public.jobs_work_mode(title text, location text, description text, source text)
returns text language sql immutable as $$
  select case
    when (location || ' ' || title) ~* '\mhybrid\M'
      or description ~* '\mhybrid (role|position|job|work|working|schedule|model|setup|arrangement)\M'
      or description ~* '\m(role|position) is hybrid\M' then 'hybrid'
    when (location || ' ' || title) ~* '\m(remote|work from home|wfh)\M' then 'remote'
    when source in ('remoteok', 'remotejobs', 'jobicy') then 'remote'
    when description ~* '(\mfully|100%)[ -]remote\M'
      or description ~* '\mremote[- ](role|position|job|first)\M'
      or description ~* '\mwork from home\M' then 'remote'
    when btrim(location) <> '' and location <> 'Location TBD' then 'onsite'
  end
$$;

create or replace function public.jobs_job_type(title text, description text)
returns text language sql immutable as $$
  select case
    when title ~* '\m(intern|internship|werkstudent|werkstudentin|praktikum|praktikant|praktikantin|co-op)\M' then 'internship'
    when title ~* '\m(part[- ]?time|teilzeit)\M' and title !~* '\m(full[- ]?time|vollzeit)\M' then 'part_time'
    when title ~* '(\(|\[|-|–|,|\|)\s*(contract|freelance)\M'
      or title ~* '\m(contract|freelance)\s*(\)|\]|$)'
      or title ~* '\m(contractor|freelancer|freelance)\M'
      or title ~* '\m[0-9]+[- ]month contract\M' then 'contract'
    when title ~* '\m(temporary|temp|seasonal)\M' then 'temporary'
    when title ~* '\m(full[- ]?time|vollzeit)\M' then 'full_time'
    when description ~* '\m(type|commitment)\s*:\s*full[- _]?time' then 'full_time'
    when description ~* '\m(type|commitment)\s*:\s*part[- _]?time' then 'part_time'
    when description ~* '\m(type|commitment)\s*:\s*(contract|freelance)' then 'contract'
    when description ~* '\m(type|commitment)\s*:\s*intern' then 'internship'
    when description ~* '\m(fixed[- ]term|[0-9]+[- ]month contract|contract (role|position))\M' then 'contract'
    when description ~* '\mpart[- ]time (role|position|job)\M' then 'part_time'
    when description ~* '\m(full[- ]?time|vollzeit)\M' then 'full_time'
  end
$$;

create or replace function public.jobs_experience_level(title text, description text)
returns text language plpgsql immutable as $$
declare
  years int;
begin
  if title ~* '\m(intern|internship|junior|jr|graduate|entry[- ]level|trainee|werkstudent|werkstudentin|praktikant|praktikantin)\M' then return 'entry'; end if;
  if title ~* '\m(director|vice president|vp|svp|evp|head of|chief|ceo|cto|cfo|coo|cmo)\M' then return 'executive'; end if;
  if title ~* '\m(lead|principal|staff)\M' then return 'lead'; end if;
  if title ~* '\m(senior|sr)\M' then return 'senior'; end if;
  years := (regexp_match(description,
    '\m([0-9]{1,2})\s*(\+|plus|(-|–|to)\s*[0-9]{1,2})?\s*(years?|yrs?)''?\s+(of\s+)?([[:alpha:]-]+\s+){0,3}experience', 'i'))[1]::int;
  if years is null then return null; end if;
  return case when years <= 2 then 'entry' when years <= 4 then 'mid' when years <= 7 then 'senior' else 'lead' end;
end $$;

create or replace function public.jobs_currency(token text) returns text
language sql immutable as $$
  select case lower(replace(token, '.', ''))
    when '$' then 'USD' when 'usd' then 'USD'
    when '₹' then 'INR' when 'inr' then 'INR' when 'rs' then 'INR'
    when '€' then 'EUR' when 'eur' then 'EUR'
    when '£' then 'GBP' when 'gbp' then 'GBP'
  end
$$;

create or replace function public.jobs_amount(digits text, kilo text) returns numeric
language sql immutable as $$
  select replace(digits, ',', '')::numeric * case when coalesce(kilo, '') <> '' then 1000 else 1 end
$$;

/** Pay only when the posting states a currency or a pay unit. Monthly and weekly figures are left out. */
create or replace function public.jobs_pay(description text)
returns table (pay_min numeric, pay_max numeric, currency text, period text)
language plpgsql immutable as $$
declare
  cur constant text := '(₹|\$|€|£|\mINR|\mUSD|\mEUR|\mGBP|\mRs\.?)';
  num constant text := '([0-9][0-9,]*(?:\.[0-9]+)?)';
  sep constant text := '(?:-|–|—|\mto\M)';
  hour constant text := '(?:/\s*h(?:ou)?r|per hour|an hour)';
  not_yearly constant text := '^\s*(?:(?:per|a|each|/)\s*(?:month|mo|week|wk|day)|monthly|weekly|daily|million|billion|[mb]\M)';
  m text[];
  lo numeric;
  hi numeric;
begin
  -- Lakhs per annum
  m := regexp_match(description, num || '\s*' || sep || '\s*(?:₹\s*)?' || num || '\s*(?:lpa|lakhs? per annum|lacs? per annum)', 'i');
  if m is not null then
    return query select public.jobs_amount(m[1], null) * 100000, public.jobs_amount(m[2], null) * 100000, 'INR', 'year';
    return;
  end if;
  m := regexp_match(description, num || '\s*(?:lpa|lakhs? per annum|lacs? per annum)', 'i');
  if m is not null then
    return query select public.jobs_amount(m[1], null) * 100000, public.jobs_amount(m[1], null) * 100000, 'INR', 'year';
    return;
  end if;
  -- Hourly
  m := regexp_match(description, cur || '\s*' || num || '\s*(k)?\s*' || sep || '\s*' || cur || '?\s*' || num || '\s*(k)?\s*' || hour, 'i');
  if m is not null then
    return query select public.jobs_amount(m[2], m[3]), public.jobs_amount(m[5], m[6]), public.jobs_currency(m[1]), 'hour';
    return;
  end if;
  m := regexp_match(description, cur || '\s*' || num || '\s*(k)?\s*' || hour, 'i');
  if m is not null then
    return query select public.jobs_amount(m[2], m[3]), public.jobs_amount(m[2], m[3]), public.jobs_currency(m[1]), 'hour';
    return;
  end if;
  -- Yearly range
  m := regexp_match(description, cur || '\s*' || num || '\s*(k)?\s*' || sep || '\s*' || cur || '?\s*' || num || '\s*(k)?(.{0,20})', 'i');
  if m is not null and coalesce(m[7], '') !~* not_yearly then
    lo := public.jobs_amount(m[2], coalesce(m[3], m[6]));
    hi := public.jobs_amount(m[5], coalesce(m[6], m[3]));
    if lo >= 5000 and hi >= lo and hi <= 100000000 and hi <= lo * 6 then
      return query select lo, hi, public.jobs_currency(m[1]), 'year';
      return;
    end if;
  end if;
  -- Single yearly figure, only next to a word that says it is pay
  m := regexp_match(description,
    '\m(?:salary|compensation|ctc|package|base pay|pay)\M[^$€£₹.0-9]{0,40}' || cur || '\s*' || num || '\s*(k)?(.{0,20})', 'i');
  if m is not null and coalesce(m[4], '') !~* not_yearly then
    lo := public.jobs_amount(m[2], m[3]);
    if lo >= 5000 and lo <= 100000000 then
      return query select lo, lo, public.jobs_currency(m[1]), 'year';
    end if;
  end if;
end $$;

/** The employer's own website, read from an apply link that is not on a shared job board. */
create or replace function public.jobs_apply_domain(apply_url text) returns text
language plpgsql immutable as $$
declare
  host text := lower(substring(apply_url from '^https?://([^/:?#]+)'));
  parts text[];
  n int;
begin
  if host is null then return null; end if;
  if host ~ '(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|arbeitnow\.[a-z.]+|remotejobs\.org|remoteok\.com|remoteok\.io|jobicy\.com|adzuna\.[a-z.]+|usajobs\.gov|myworkdayjobs\.com|smartrecruiters\.com|jobvite\.com|bamboohr\.com|icims\.com|taleo\.net|workable\.com|recruitee\.com|breezy\.hr|personio\.[a-z.]+|ycombinator\.com|reddit\.com|linkedin\.com|google\.com|notion\.site|typeform\.com|bit\.ly)$' then
    return null;
  end if;
  parts := string_to_array(host, '.');
  n := array_length(parts, 1);
  if n < 2 then return null; end if;
  if n >= 3 and length(parts[n]) = 2 and parts[n - 1] in ('co', 'com', 'org', 'net', 'ac') then
    return parts[n - 2] || '.' || parts[n - 1] || '.' || parts[n];
  end if;
  return parts[n - 1] || '.' || parts[n];
end $$;

create or replace function public.jobs_countries(location text, source text, apply_url text) returns text[]
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  text_in text := coalesce(location, '');
  segment text;
  state text;
  named text[];
  here text[];
  found text[] := '{}';
begin
  for segment in select regexp_split_to_table(text_in, '[;|]') loop
    select coalesce(array_agg(code) filter (where by_name), '{}'), coalesce(array_agg(code), '{}')
      into named, here
      from (select code,
                   (case when code = 'MX' then regexp_replace(segment, 'new mexico', '', 'gi') else segment end)
                     ~* ('(^|[^[:alnum:]])(' || names || ')($|[^[:alnum:]])') as by_name,
                   segment ~* ('\m(' || cities || ')\M') as by_city
              from public.job_places) places
     where by_name or by_city;

    -- "Cambridge, MA" is in the US. "Bangalore, IN" and "Berlin, DE" keep the city's own country.
    state := (regexp_match(segment, ',\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|IA|ID|IL|IN|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY|DC)($|[^[:alnum:]])'))[1];
    if state is not null and cardinality(named) = 0 and not (state = any(here)) then here := array['US']; end if;
    if segment ~ '(^|[^[:alnum:]])US-' then here := array_append(here, 'US'); end if;
    found := found || here;
  end loop;
  found := array(select distinct code from unnest(found) as t(code) order by code);

  if cardinality(found) = 0 and source = 'arbeitnow' and btrim(text_in) <> '' and text_in !~* '\mremote\M' then
    found := case
      when apply_url ~* 'arbeitnow\.co\.uk' then array['GB']
      when apply_url ~* 'arbeitnow\.fr' then array['FR']
      when apply_url ~* 'arbeitnow\.nl' then array['NL']
      when apply_url ~* 'arbeitnow\.ch' then array['CH']
      when apply_url ~* 'arbeitnow\.com' then array['DE']
      else found
    end;
  end if;
  return found;
end $$;

create or replace function public.jobs_city(location text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  part text := btrim(regexp_replace(split_part(split_part(split_part(split_part(coalesce(location, ''), ',', 1), '(', 1), '|', 1), ';', 1), '\s+', ' ', 'g'));
begin
  if part = '' or length(part) > 40
     or part ~* '\m(remote|anywhere|worldwide|global|hybrid|location tbd|work from home|europe|emea|apac)\M'
     or part ~ '^US-' or part ~ '/' then
    return null;
  end if;
  if part <> 'Singapore' and exists (select 1 from public.job_places where part ~* ('^(' || names || ')$')) then
    return null;
  end if;
  return part;
end $$;

/** "C++", "C#", ".NET" and "IT" would otherwise be read as "c", "c", "net" and the word "it". */
create or replace function public.jobs_search_text(value text) returns text
language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(value, ''),
    'c\+\+', ' cplusplus ', 'gi'),
    '\mc#', ' csharp ', 'gi'),
    '(asp|^|[^[:alnum:]])\.net\M', '\1 dotnet ', 'gi'),
    '\mIT\M', ' infotech ', 'g')
$$;

/**
 * Title, company and location on their own. search_jobs reads this for every matching row, and reading
 * search_tsv that often took many seconds; search_tsv is for the index to match against.
 */
create or replace function public.jobs_search_head(title text, company text, location text) returns tsvector
language sql immutable as $$
  select setweight(to_tsvector('english', public.jobs_search_text(title)), 'A') ||
         setweight(to_tsvector('english', public.jobs_search_text(company)), 'B') ||
         setweight(to_tsvector('english', public.jobs_search_text(location)), 'B')
$$;

create or replace function public.jobs_fill_details() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  body text;
begin
  new.title := public.jobs_decode(new.title);
  new.company := public.jobs_decode(new.company);
  new.location := public.jobs_decode(new.location);
  -- Every ingest rewrites these columns; recompute only when one of them really changed.
  if tg_op = 'UPDATE' and old.search_tsv is not null
     and (new.title, new.company, new.location, new.description, new.apply_url, new.source)
         is not distinct from (old.title, old.company, old.location, old.description, old.apply_url, old.source) then
    return new;
  end if;
  body := left(coalesce(new.description, ''), 60000);

  new.work_mode := public.jobs_work_mode(new.title, new.location, body, new.source);
  new.job_type := public.jobs_job_type(new.title, body);
  new.countries := public.jobs_countries(new.location, new.source, new.apply_url);
  new.city := public.jobs_city(new.location);
  new.experience_level := public.jobs_experience_level(new.title, body);

  new.salary_min := null;
  new.salary_max := null;
  new.salary_currency := null;
  new.salary_period := null;
  if body ~* '(₹|\$|€|£|usd|inr|eur|gbp|lpa|per annum)' then
    select p.pay_min, p.pay_max, p.currency, p.period
      into new.salary_min, new.salary_max, new.salary_currency, new.salary_period
      from public.jobs_pay(body) p;
  end if;

  new.mentions_visa := body ~* '(visa sponsorship|sponsor(s|ship)? (your |work )?visas?|h-?1b sponsorship)'
    and body !~* '\m(no|not|unable to|cannot|can''t|without|won''t|don''t|doesn''t)\M[^.]{0,40}(visa|sponsor)';
  new.direct_employer := new.source in ('greenhouse', 'lever', 'ashby', 'workday', 'smartrecruiters', 'usajobs');
  new.company_key := public.jobs_company_key(new.company);
  new.company_domain := coalesce(
    (select c.domain from public.companies c where c.company_key = new.company_key),
    public.jobs_apply_domain(new.apply_url));
  new.search_head := public.jobs_search_head(new.title, new.company, new.location);
  new.search_tsv := new.search_head ||
    -- No word positions and only the opening of the posting: the database has little room to spare.
    strip(to_tsvector('english', public.jobs_search_text(left(body, 4000))));
  return new;
end $$;

drop trigger if exists jobs_fill_details on public.jobs;
create trigger jobs_fill_details
  before insert or update of title, company, location, description, apply_url, source
  on public.jobs for each row execute function public.jobs_fill_details();

create index if not exists ix_jobs_live_posted on public.jobs (posted_at desc nulls last) where is_community = false;
create index if not exists ix_jobs_company_key on public.jobs (company_key);
create index if not exists ix_jobs_search_tsv on public.jobs using gin (search_tsv);

-- Search ---------------------------------------------------------------------

create or replace function public.jobs_list(f jsonb, name text) returns text[]
language sql immutable as $$
  select nullif(array(
    select left(btrim(value), 80) from jsonb_array_elements_text(
      case when jsonb_typeof(f -> name) = 'array' then f -> name else '[]'::jsonb end) as t(value)
    where btrim(value) <> '' limit 60), '{}')
$$;

/** Words become prefix terms, so "anal" finds "analyst". Punctuation never reaches the query parser. */
create or replace function public.jobs_terms(value text, weight text default '') returns text
language sql immutable as $$
  select string_agg(quote_literal(word)
           || case when length(word) > 2 then ':*' || weight when weight <> '' then ':' || weight else '' end, ' & ')
    from (select word from regexp_split_to_table(
             lower(regexp_replace(public.jobs_search_text(value), '\mit\M', ' infotech ', 'gi')), '[^[:alnum:]]+') as t(word)
           where word <> '' limit 12) words
$$;

create or replace function public.jobs_place_pattern(place text) returns text
language sql immutable as $$
  select '(' || coalesce(
    (select alias from unnest(array['bangalore|bengaluru', 'gurgaon|gurugram', 'bombay|mumbai', 'madras|chennai',
                                    'calcutta|kolkata', 'munich|münchen', 'cologne|köln', 'zurich|zürich']) as a(alias)
      where lower(place) = any(string_to_array(alias, '|')) limit 1),
    regexp_replace(lower(place), '([^[:alnum:][:space:]])', '\\\1', 'g')) || ')'
$$;

/** Pay as roughly yearly dollars, only to put different currencies and hourly rates in one order. Never shown. */
create or replace function public.jobs_pay_rank(amount numeric, currency text, period text) returns numeric
language sql immutable as $$
  select amount
    * case currency when 'INR' then 0.012 when 'EUR' then 1.1 when 'GBP' then 1.3 else 1 end
    * case period when 'hour' then 2080 else 1 end
$$;

/**
 * "San Francisco, CA" is one place: every part of it has to match. A country name also matches by
 * country, and a state after a city matches any US job, since postings often write "California" or nothing.
 */
create or replace function public.jobs_place(place text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_agg(jsonb_build_object(
           're', '(^|[^[:alnum:]])' || public.jobs_place_pattern(part) || '($|[^[:alnum:]])',
           'code', coalesce(
             (select p.code from public.job_places p where part ~* ('^(' || p.names || ')$') limit 1),
             case when position > 1 and upper(part) = any(string_to_array(
               'AL AK AZ AR CA CO CT DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY DC', ' '))
             then 'US' end)))
    from (select btrim(piece) as part, position
            from regexp_split_to_table(place, ',') with ordinality as t(piece, position) limit 4) parts
   where part <> ''
$$;

/**
 * Every jobs filter in one place. Each facet is counted with all the other filters applied,
 * so a number beside an option says what choosing it would show.
 */
create or replace function public.search_jobs(f jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_custom_plan as $$
declare
  v_q_text text := public.jobs_terms(left(f ->> 'q', 200));
  v_q tsquery := to_tsquery('english', coalesce(v_q_text, ''));
  v_titles tsquery := to_tsquery('english', coalesce(
    (select string_agg('(' || public.jobs_terms(t, 'A') || ')', ' | ')
       from unnest(public.jobs_list(f, 'titles')) as t where public.jobs_terms(t) is not null), ''));
  v_places jsonb := (
    select coalesce(jsonb_agg(public.jobs_place(p)) filter (where public.jobs_place(p) is not null), '[]')
      from unnest(coalesce(public.jobs_list(f, 'places'), '{}')
        || array_remove(array[nullif(btrim(left(f ->> 'place', 80)), '')], null)) as p);
  v_modes text[] := public.jobs_list(f, 'modes');
  v_types text[] := public.jobs_list(f, 'types');
  v_levels text[] := public.jobs_list(f, 'levels');
  v_countries text[] := public.jobs_list(f, 'countries');
  v_companies text[] := public.jobs_list(f, 'companies');
  v_sources text[] := public.jobs_list(f, 'sources');
  v_exclude text[] := coalesce(array(select jsonb_array_elements_text(
    case when jsonb_typeof(f -> 'exclude_urls') = 'array' then f -> 'exclude_urls' else '[]'::jsonb end) limit 500), '{}');
  v_posted int := (f ->> 'posted')::int;
  v_currency text := nullif(f ->> 'currency', '');
  v_salary_min numeric := (f ->> 'salary_min')::numeric;
  v_pay_stated boolean := coalesce((f ->> 'pay_stated')::boolean, false);
  v_direct boolean := coalesce((f ->> 'direct')::boolean, false);
  v_visa boolean := coalesce((f ->> 'visa')::boolean, false);
  v_hide_old boolean := coalesce((f ->> 'hide_old')::boolean, false);
  v_sort text := coalesce(f ->> 'sort', 'newest');
  v_limit int := least(greatest(coalesce((f ->> 'limit')::int, 25), 1), 100);
  v_offset int := least(greatest(coalesce((f ->> 'offset')::int, 0), 0), 20000);
  result jsonb;
begin
  with skill_hits as materialized (
    -- One index lookup for each skill: how many of them each posting mentions.
    select h.id, count(*) as score
      from unnest(public.jobs_list(f, 'skills')) as wanted(skill)
     cross join lateral (
       select s.id from public.jobs s
        where s.search_tsv @@ to_tsquery('english', coalesce(public.jobs_terms(wanted.skill), ''))) h
     where v_sort = 'skills'
     group by h.id
  ),
  base as materialized (
    select j.id, j.posted_at, j.work_mode, j.job_type, j.experience_level, j.countries, j.company_key, j.company,
           j.company_domain, j.salary_max, j.salary_currency, public.jobs_pay_rank(j.salary_max, j.salary_currency, j.salary_period) as pay_rank,
           -- A description that only mentions the word comes after a job that is named for it.
           coalesce(v_q_text is not null and j.search_head @@ v_q, false) as in_head,
           j.direct_employer, j.mentions_visa,
           sh.score,
           (v_modes is null or coalesce(j.work_mode = any(v_modes), false)) as ok_mode,
           (v_types is null or coalesce(j.job_type = any(v_types), false)) as ok_type,
           (v_levels is null or coalesce(j.experience_level = any(v_levels), false)) as ok_level,
           (v_countries is null or j.countries && v_countries) as ok_country,
           (v_companies is null or j.company_key = any(v_companies)) as ok_company,
           (v_posted is null or coalesce(j.posted_at >= now() - make_interval(days => v_posted), false)) as ok_posted,
           (not v_pay_stated or j.salary_max is not null)
             and (v_currency is null or coalesce(j.salary_currency = v_currency, false))
             and (v_salary_min is null or coalesce(j.salary_period = 'year' and j.salary_max >= v_salary_min, false)) as ok_pay,
           (not v_direct or j.direct_employer) as ok_direct,
           (not v_visa or j.mentions_visa) as ok_visa
      from public.jobs j
      left join skill_hits sh on sh.id = j.id
     where j.is_community = false
       and (v_sources is null or j.source = any(v_sources))
       and (v_q_text is null or j.search_tsv @@ v_q)
       and (numnode(v_titles) = 0 or j.search_head @@ v_titles)
       and (jsonb_array_length(v_places) = 0 or exists (
         select 1 from jsonb_array_elements(v_places) as wanted(parts)
          where not exists (
            select 1 from jsonb_array_elements(wanted.parts) as part(v)
             where not (j.location ~* (part.v ->> 're') or coalesce(j.countries @> array[part.v ->> 'code'], false)))))
       -- Same threshold as lib/job-staleness.ts: day 30 is current, day 31 is not.
       and (not v_hide_old or j.posted_at is null or j.posted_at > now() - interval '31 days')
       and not (j.apply_url = any(v_exclude))
  ),
  hits as materialized (
    select * from base
     where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_posted and ok_pay and ok_direct and ok_visa
  ),
  page as (
    select id, row_number() over (
      order by case when v_sort = 'salary' then pay_rank end desc nulls last,
               case when v_sort <> 'salary' then in_head end desc,
               score desc nulls last, posted_at desc nulls last, id desc) as position
      from hits
     order by position
     limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'total', (select count(*) from hits),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', coalesce(nullif(j.external_id, ''), j.id::text), 'title', j.title, 'company', j.company,
               'company_key', j.company_key, 'location', j.location, 'city', j.city, 'countries', j.countries,
               'work_mode', j.work_mode, 'job_type', j.job_type, 'experience_level', j.experience_level,
               'salary_min', j.salary_min, 'salary_max', j.salary_max, 'salary_currency', j.salary_currency,
               'salary_period', j.salary_period, 'mentions_visa', j.mentions_visa,
               'direct_employer', j.direct_employer, 'apply_url', j.apply_url, 'posted_at', j.posted_at,
               'source', j.source, 'description', left(j.description, 8000),
               'company_domain', coalesce(c.domain, j.company_domain),
               'logo_url', c.logo_url) order by p.position)
        from page p
        join public.jobs j on j.id = p.id
        left join public.companies c on c.company_key = j.company_key), '[]'::jsonb),
    'facets', jsonb_build_object(
      'work_mode', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select work_mode as k, count(*) as n from base
         where ok_type and ok_level and ok_country and ok_company and ok_posted and ok_pay and ok_direct and ok_visa
           and work_mode is not null group by 1) x),
      'job_type', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select job_type as k, count(*) as n from base
         where ok_mode and ok_level and ok_country and ok_company and ok_posted and ok_pay and ok_direct and ok_visa
           and job_type is not null group by 1) x),
      'experience', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select experience_level as k, count(*) as n from base
         where ok_mode and ok_type and ok_country and ok_company and ok_posted and ok_pay and ok_direct and ok_visa
           and experience_level is not null group by 1) x),
      'country', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select code as k, count(*) as n from base, unnest(countries) as code
         where ok_mode and ok_type and ok_level and ok_company and ok_posted and ok_pay and ok_direct and ok_visa
         group by 1) x),
      'currency', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select salary_currency as k, count(*) as n from base
         where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_posted and ok_direct and ok_visa
           and salary_currency is not null group by 1) x),
      'posted', (select jsonb_build_object(
          '1', count(*) filter (where posted_at >= now() - interval '1 day'),
          '7', count(*) filter (where posted_at >= now() - interval '7 days'),
          '30', count(*) filter (where posted_at >= now() - interval '30 days'))
        from base where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_pay and ok_direct and ok_visa),
      'pay_stated', (select count(*) from base
         where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_posted and ok_direct and ok_visa
           and salary_max is not null),
      'direct', (select count(*) from base
         where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_posted and ok_pay and ok_visa
           and direct_employer),
      'visa', (select count(*) from base
         where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_posted and ok_pay and ok_direct
           and mentions_visa),
      'company', (select coalesce(jsonb_agg(jsonb_build_object(
          'key', x.key, 'name', x.name, 'count', x.n,
          'domain', coalesce(c.domain, x.domain), 'logo_url', c.logo_url)
          order by x.n desc, x.name), '[]')
        from (select company_key as key, min(company) as name, count(*) as n,
                     max(company_domain) as domain
                from base
               where ok_mode and ok_type and ok_level and ok_country and ok_posted and ok_pay and ok_direct and ok_visa
                 and company_key <> ''
               group by 1 order by 3 desc, 2 limit 100) x
        left join public.companies c on c.company_key = x.key)
    )
  ) into result;
  return result;
end $$;

grant execute on function public.search_jobs(jsonb) to anon, authenticated;
