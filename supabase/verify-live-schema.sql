-- READ-ONLY. Paste into the Supabase SQL editor and run. It changes nothing.
-- One row per check; the "status" column says ok or missing. Fix every "missing"
-- row before running supabase/founder-panel-run-now.sql.

with
expected_tables(name) as (values
  ('profiles'),('applications'),('cover_letters'),('feature_usage'),('payments'),
  ('product_events'),('consent_log'),('job_alerts'),('prep_packs'),('job_preferences'),
  ('resume_documents'),('resume_versions'),('match_reports'),
  ('vault_experiences'),('vault_purchases'),('vault_reviews'),
  ('vault_guide_reports'),('vault_refund_requests'),
  ('jobs'),('companies'),('job_places'),('vault_seller_agreements')
),
t as (
  select 'table ' || e.name as check_name,
         case when exists (select 1 from information_schema.tables x
                           where x.table_schema = 'public' and x.table_name = e.name)
              then 'ok' else 'missing' end as status
  from expected_tables e
),
rls as (
  select 'row level security on ' || e.name as check_name,
         case when c.relrowsecurity then 'ok' else 'missing' end as status
  from expected_tables e
  join pg_class c on c.relname = e.name
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
  where e.name not in ('jobs','companies','job_places') -- public job data may be readable by design
),
cols as (
  select 'profiles.' || e.col as check_name,
         case when exists (select 1 from information_schema.columns x
                           where x.table_schema = 'public' and x.table_name = 'profiles'
                             and x.column_name = e.col)
              then 'ok' else 'missing' end as status
  from (values ('subscription_tier'),('subscription_expires_at')) e(col)
),
checks as (
  select 'feature_usage check allows resume_report' as check_name,
         case when exists (
           select 1 from pg_constraint
           where conrelid = to_regclass('public.feature_usage')
             and conname = 'feature_usage_feature_check'
             and pg_get_constraintdef(oid) like '%resume_report%')
         then 'ok' else 'missing' end as status
  union all
  select 'subscription lock trigger on profiles',
         case when exists (
           select 1 from pg_trigger
           where tgrelid = to_regclass('public.profiles')
             and tgname = 'profiles_guard_subscription_columns' and not tgisinternal)
         then 'ok' else 'missing' end
  union all
  select 'payments unique index on provider_order_id',
         case when exists (select 1 from pg_indexes where schemaname = 'public'
                and indexname = 'payments_provider_order_id_key') then 'ok' else 'missing' end
  union all
  select 'payments unique index on provider_payment_id',
         case when exists (select 1 from pg_indexes where schemaname = 'public'
                and indexname = 'payments_provider_payment_id_key') then 'ok' else 'missing' end
  union all
  select 'payments status check (created, paid, failed)',
         case when exists (
           select 1 from pg_constraint
           where conrelid = to_regclass('public.payments') and conname = 'payments_status_check')
         then 'ok' else 'missing' end
),
-- Interview Vault access rules. A "missing" row here means that migration is not applied.
vault_columns as (
  select column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'vault_experiences'
),
vault as (
  -- 20261213120000_vault_lock_paid_body.sql
  select 'vault paid text hidden: ' || r.role || ' cannot read ' || v.column_name as check_name,
         case when has_column_privilege(r.role, to_regclass('public.vault_experiences'), v.column_name, 'SELECT')
              then 'missing' else 'ok' end as status
  from vault_columns v
  cross join (values ('anon'),('authenticated')) r(role)
  where v.column_name in ('questions_html','tips_html','rounds_data')
  union all
  -- 20261228120000_vault_protect_columns.sql
  select 'vault column protected: authenticated cannot ' || a.action || ' ' || v.column_name,
         case when has_column_privilege('authenticated', to_regclass('public.vault_experiences'), v.column_name, a.action)
              then 'missing' else 'ok' end
  from vault_columns v
  cross join (values ('INSERT'),('UPDATE')) a(action)
  where v.column_name in ('removed_at','view_count','sales_count','avg_rating')
  union all
  -- 20261231120000_vault_publish_server_only.sql
  select 'vault publishing only through the server',
         case when exists (
           select 1 from pg_trigger
           where tgrelid = to_regclass('public.vault_experiences')
             and tgname = 'vault_experiences_publish_guard' and not tgisinternal)
         then 'ok' else 'missing' end
),
-- Interview question bank (20261229120000_question_bank.sql).
question_bank as (
  select 'question bank table: ' || name as check_name,
         case when to_regclass('public.' || name) is null then 'missing' else 'ok' end as status
  from (values ('questions'),('question_unlocks')) as q(name)
  union all
  select 'question bank locked text hidden from ' || r.role,
         case when to_regclass('public.question_content') is null
                or has_table_privilege(r.role, to_regclass('public.question_content'), 'SELECT')
              then 'missing' else 'ok' end
  from (values ('anon'),('authenticated')) r(role)
  union all
  select 'question bank function unlock_question',
         case when to_regprocedure('public.unlock_question(uuid,uuid,integer)') is null then 'missing' else 'ok' end
  union all
  -- Phase 2, contribute (20261230120000_question_contribute.sql).
  select 'contribute table private from ' || r.role || ': ' || name,
         case when to_regclass('public.' || name) is null
                or has_table_privilege(r.role, to_regclass('public.' || name), 'SELECT')
              then 'missing' else 'ok' end
  from (values ('question_submissions'),('question_rewards'),('question_sightings'),
               ('question_company_requests'),('takedown_requests')) q(name)
  cross join (values ('anon'),('authenticated')) r(role)
  union all
  select 'contribute function approve_debrief closed to ' || r.role,
         case when to_regprocedure('public.approve_debrief(uuid,uuid,text,text,text,jsonb,integer)') is null
                or has_function_privilege(r.role,
                     to_regprocedure('public.approve_debrief(uuid,uuid,text,text,text,jsonb,integer)'), 'EXECUTE')
              then 'missing' else 'ok' end
  from (values ('anon'),('authenticated')) r(role)
),
-- Guide studio and price bands (20261231160000_vault_guide_studio.sql).
guide_studio as (
  select 'guide studio column: ' || q.name as check_name,
         case when exists (
           select 1 from information_schema.columns
           where table_schema = 'public' and table_name = 'vault_experiences' and column_name = q.name)
         then 'ok' else 'missing' end as status
  from (values ('guide_type'),('preview_summary')) q(name)
  union all
  select 'guide studio price band trigger',
         case when exists (
           select 1 from pg_trigger
           where tgrelid = to_regclass('public.vault_experiences') and tgname = 'vault_experiences_price_band')
         then 'ok' else 'missing' end
  union all
  select 'guide studio seller check closed to ' || r.role,
         case when to_regprocedure('public.vault_seller_is_proven(uuid)') is null
                or has_function_privilege(r.role, to_regprocedure('public.vault_seller_is_proven(uuid)'), 'EXECUTE')
              then 'missing' else 'ok' end
  from (values ('anon'),('authenticated')) r(role)
),
-- Guide facts (20261231170000_vault_guide_facts.sql).
guide_facts as (
  select 'guide facts column: ' || q.name as check_name,
         case when exists (
           select 1 from information_schema.columns
           where table_schema = 'public' and table_name = 'vault_experiences' and column_name = q.name)
         then 'ok' else 'missing' end as status
  from (values ('experience_years'),('interview_mode'),('city'),('applied_via'),('process_weeks')) q(name)
),
-- Seller account id (20261231210000_vault_hide_seller_id.sql).
seller_id_hidden as (
  select 'seller id hidden from ' || r.role || ': ' || q.name as check_name,
         case when not exists (
                select 1 from information_schema.columns c
                where c.table_schema = 'public' and c.table_name = q.name and c.column_name = 'seller_id') then 'missing'
              when has_column_privilege(r.role, to_regclass('public.' || q.name), 'seller_id', 'SELECT') then 'missing'
              else 'ok' end as status
  from (values ('vault_experiences'),('vault_guide_resources')) q(name),
       (values ('anon'),('authenticated')) r(role)
),
-- Seller payouts (20261231180000 and 20261231190000).
seller_payouts as (
  select 'seller payouts table: ' || q.name as check_name,
         case when to_regclass('public.' || q.name) is not null then 'ok' else 'missing' end as status
  from (values ('vault_seller_payout_details'),('vault_payouts'),('vault_payout_sales')) q(name)
  union all
  select 'seller payouts closed to ' || r.role || ': ' || q.name,
         case when to_regclass('public.' || q.name) is null
                or has_table_privilege(r.role, to_regclass('public.' || q.name), 'SELECT, INSERT, UPDATE, DELETE')
              then 'missing' else 'ok' end
  from (values ('vault_seller_payout_details'),('vault_payouts'),('vault_payout_sales')) q(name),
       (values ('anon'),('authenticated')) r(role)
  union all
  select 'guide city check',
         case when exists (select 1 from pg_constraint where conname = 'vault_experiences_city_check')
              then 'ok' else 'missing' end
),
-- Account ids that could be listed (20261231230000_hide_listed_account_ids.sql).
listed_ids as (
  select 'review ids hidden from ' || r.role || ': ' || q.name as check_name,
         case when not exists (
                select 1 from information_schema.columns c
                where c.table_schema = 'public' and c.table_name = 'vault_reviews' and c.column_name = q.name) then 'missing'
              when has_column_privilege(r.role, to_regclass('public.vault_reviews'), q.name, 'SELECT') then 'missing'
              else 'ok' end as status
  from (values ('user_id'),('hidden_by'),('purchase_id')) q(name),
       (values ('anon'),('authenticated')) r(role)
  union all
  -- Any read rule on the photos that does not look at who is asking allows listing.
  select 'photo folders closed to listing',
         case when exists (
                select 1 from pg_policies
                where schemaname = 'storage' and tablename = 'objects' and cmd in ('SELECT', 'ALL')
                  and (qual = 'true' or (qual like '%avatars%' and qual not like '%uid()%')))
              then 'missing' else 'ok' end
  union all
  select 'photo owner can still replace',
         case when exists (
                select 1 from pg_policies
                where schemaname = 'storage' and tablename = 'objects' and cmd in ('SELECT', 'ALL')
                  and qual like '%avatars%' and qual like '%uid()%')
              then 'ok' else 'missing' end
),
-- Daily view counts (20270106120000_vault_guide_views_daily.sql).
guide_views as (
  select 'daily guide views table' as check_name,
         case when to_regclass('public.vault_guide_views_daily') is null then 'missing' else 'ok' end as status
  union all
  select 'daily guide views function',
         case when to_regprocedure('public.record_vault_guide_view(uuid)') is null then 'missing' else 'ok' end
)
select check_name, status from (
  select check_name, status from t
  union all select check_name, status from rls
  union all select check_name, status from cols
  union all select check_name, status from checks
  union all select check_name, status from vault
  union all select check_name, status from question_bank
  union all select check_name, status from guide_studio
  union all select check_name, status from guide_facts
  union all select check_name, status from seller_payouts
  union all select check_name, status from seller_id_hidden
  union all select check_name, status from listed_ids
  union all select check_name, status from guide_views
) all_checks
order by (status = 'ok'), check_name; -- "missing" rows first
