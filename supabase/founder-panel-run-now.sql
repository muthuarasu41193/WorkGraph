-- WorkGraph founder panel: run-now bundle.
--
-- BEFORE YOU RUN THIS: export your data first (see docs/ops/founder-panel-runbook.md).
-- The Supabase free plan has no backups. Do not skip the export.
--
-- Safe to run twice: every statement is idempotent. It runs as one transaction, so
-- if any statement fails nothing is changed.
--
-- Each phase appends its migration below, in order. Phase 0 adds none, so this
-- file does nothing yet.

begin;

-- ===== PHASE MIGRATIONS (appended in order by each phase) =====

-- (none yet)

-- ===== FOUNDER SEEDING (added in Phase 1; edit before running) =====

-- (none yet)

commit;
