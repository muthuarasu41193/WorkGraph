-- Interview Vault product events. Run after the product_events table exists. Safe to run again.
-- Only widens the list of allowed event names; no row or column is changed.
-- Events hold the signed-in account id and short codes, never names, text or answers.
-- Until this is run, the new events are dropped and nothing else is affected.

alter table public.product_events drop constraint if exists product_events_event_check;
alter table public.product_events
  add constraint product_events_event_check
  check (event in (
    'signup',
    'resume_uploaded',
    'match_viewed',
    'tailoring_run',
    'cover_letter',
    'pass_checkout_started',
    'pass_purchased',
    'vault_purchased',
    'digest_sent',
    'digest_unsubscribed',
    'application_added',
    'follow_up_marked',
    'vault_report_submitted',
    'vault_refund_requested',
    'vault_review_reported',
    'prep_pack_started',
    'prep_pack_completed',
    'vault_guide_clicked',
    'vault_return_visit',
    'vault_guide_freshness',
    'vault_contributor_earnings',
    'vault_guide_first_use',
    'vault_question_practised',
    'vault_question_done',
    'vault_mock_completed',
    'vault_rating',
    'vault_link_clicked'
  ));
