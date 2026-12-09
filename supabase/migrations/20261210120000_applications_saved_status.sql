-- Tracker stage for jobs a user has saved but not applied for yet. Idempotent.
-- This file only adds the enum value: a new value cannot be used in the transaction that adds it,
-- so the columns and indexes that go with it are in the next migration.

alter type public.application_status add value if not exists 'saved' before 'applied';
