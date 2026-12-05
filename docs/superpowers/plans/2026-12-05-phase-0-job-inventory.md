# Phase 0: Better Job Inventory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A verified, much larger company board list whose jobs arrive with descriptions, plus counts of live jobs by source, country and title family.

**Architecture:** Keep the Python ingest and its Greenhouse, Lever and Ashby adapters. Make the adapters report failure separately from "no jobs", add a verifier on top of them, and make the runner safe at a few hundred boards. Counting lives in one TypeScript module used by both the admin page and a local script.

**Tech Stack:** Python 3.12 (`requests`, SQLAlchemy, stdlib `unittest`), Next.js App Router, `node:test` via `tsx`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-05-resume-studio-job-match-design.md`, section 5.7 items 1 and 2, section 6 phase 0. Rules: `docs/WORKGRAPH_ENGINEERING_RULES.md`.

## Global Constraints

- No new dependency. No scraping; only public ATS APIs and official APIs. Never LinkedIn, Naukri or Indeed.
- Show the user the proposed company list and the counts **before** committing `companies.json` or changing any GitHub variable. Never change a GitHub variable or secret without a yes in chat.
- Workflow limit stays `timeout-minutes: 30`.
- Do not change `scoreJobRow`, `rankJobRows`, `TITLE_FAMILIES` or any public shape in `lib/job-match.ts` (phase 1). Additive export only.
- No change to Adzuna volume until the user decides the licence question (Task 7).
- Logs hold slugs, counts and status codes. No personal data. User-Agent stays `WorkGraphJobAggregator/1.0`.
- Branch `feat/phase-0-job-inventory`. Do not stage `next-env.d.ts`, `tsconfig.tsbuildinfo` or `.superdesign/`.
- Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A board request fails during a run with `INGEST_PRUNE_MISSING` on: that source's jobs are not deleted. (Task 2)
2. The verifier meets a timeout, 403, 429 or 5xx: the slug is `unknown` and is never removed. (Task 3)
3. A slug is live but belongs to a different company: the report shows company name and sample titles so a person can reject it. (Task 3)
4. "Indianapolis, Indiana" is not counted as India. (Task 5)
5. The count query fails or is cut short: the admin page says so and does not show zeros as fact. (Task 6)

---

### Task 1: Descriptions arrive as plain text

Observed 5 December 2026: Greenhouse `/boards/{t}/jobs` returns no `content` unless `?content=true`, so every Greenhouse job is stored with an empty description. With the flag, `content` is HTML-entity-escaped. Lever descriptions are stored as raw HTML.

**Files:**
- Modify: `job_aggregator/app/ingest/greenhouse.py`, `job_aggregator/app/ingest/lever.py`, `job_aggregator/app/utils.py`, `.github/workflows/verify-build.yml`
- Create: `job_aggregator/tests/__init__.py`, `job_aggregator/tests/test_adapters.py`

**Interfaces:**
- Produces: `app.utils.MAX_DESCRIPTION_CHARS = 12_000`; `app.utils.clean_description(raw: str) -> str` (unescape entities, strip HTML with `strip_html_to_text`, cut to the cap).

- [ ] **Step 1: Set up Python** (from the repo root; `.venv/` is already ignored)

```powershell
python -m venv job_aggregator\.venv; job_aggregator\.venv\Scripts\pip install -r job_aggregator\requirements-ingest.txt
```

- [ ] **Step 2: Write the failing tests**, patching `http_get_json` in each adapter module:

```python
def test_greenhouse_requests_content_and_returns_plain_text(self):
    # fake returns {"name": "Acme"} for the board URL and one job whose content is
    # "&lt;p&gt;Own the &amp;amp; pipeline&lt;/p&gt;" for the jobs URL
    self.assertEqual(jobs_call_params, {"content": "true"})
    self.assertEqual(rows[0]["description"], "Own the & pipeline")

def test_lever_description_has_no_html(self):
    self.assertNotIn("<", rows[0]["description"])

def test_description_is_capped(self):
    self.assertEqual(len(clean_description("a" * 20_000)), 12_000)
```

- [ ] **Step 3: Run, expect FAIL.** In `job_aggregator`: `.venv\Scripts\python -m unittest discover -s tests -t . -v`
- [ ] **Step 4: Implement.** Call `html.unescape` once before stripping and once after (Greenhouse is double-encoded). Use `clean_description` in Greenhouse, Lever and Ashby. Keep Lever's team-prefixed title as it is.
- [ ] **Step 5: Run, expect PASS.**
- [ ] **Step 6: Add a CI job** `ingest-tests` to `verify-build.yml`: `actions/setup-python@v5` (3.12), install `requirements-ingest.txt`, run the same unittest command with `working-directory: job_aggregator`.
- [ ] **Step 7: Commit** `fix(ingest): fetch Greenhouse descriptions and store plain text`

### Task 2: A failed board is distinguishable from an empty one

**Files:**
- Create: `job_aggregator/app/ingest/board_http.py`, `job_aggregator/tests/test_board_failures.py`
- Modify: `app/ingest/greenhouse.py`, `lever.py`, `ashby.py`, `runner.py` (all under `job_aggregator/`)

**Interfaces:**
- Produces: `class BoardGone(Exception)`, `class BoardUnavailable(Exception)`, `fetch_board_json(url: str, params: dict | None = None) -> Any`.
  404 and 410 raise `BoardGone` at once, no retry. Timeout, connection error, 429 and 5xx retry (`HTTP_MAX_RETRIES`, exponential backoff) then raise `BoardUnavailable`. Other status or non-JSON raises `BoardUnavailable` at once.
- The three `fetch_*_jobs(slug)` keep their return type, raise those two errors, and raise `BoardUnavailable` on a wrong payload shape.
- `collect_normalized_jobs` also returns `boards["failed_sources"]: list[str]` (sorted source names) and `boards["failed_boards"]: int`.
- `prune_jobs_missing_from_fetch(session, apply_urls, *, min_fetched, skip_sources: frozenset[str] = frozenset()) -> int`

- [ ] **Step 1: Write the failing tests** (in-memory SQLite for prune):

```python
def test_404_raises_gone_without_retry(self):          # assertEqual(get.call_count, 1)
def test_429_retries_then_raises_unavailable(self):    # assertEqual(get.call_count, HTTP_MAX_RETRIES)
def test_one_failed_board_does_not_stop_the_run(self): # other boards' rows returned; failed_boards == 1
def test_prune_skips_source_with_a_failed_board(self): # lever row survives, stale greenhouse row removed
```

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** The runner catches any exception per board, logs source, slug and exception class, and passes `failed_sources` to prune. `http_get_json` stays as it is for the other feeds.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `fix(ingest): keep jobs when a board request fails`

### Task 3: Board verifier

**Files:**
- Create: `job_aggregator/app/ingest/verify_boards.py`, `job_aggregator/tests/test_verify_boards.py`
- Modify: `job_aggregator/app/main.py` (subcommand `verify-boards`), `job_aggregator/README.md`

**Interfaces:**
- Consumes: Task 2 errors and adapters.
- Produces:
  - `BoardResult(ats: str, slug: str, status: str, company: str, job_count: int, sample_titles: list[str], description_chars: int)`; `status` is `live`, `empty`, `dead` or `unknown`.
  - `verify_boards(boards: dict[str, list[str]], *, workers: int = 8) -> tuple[list[BoardResult], list[dict]]` (results, all normalized rows)
  - `prune_dead(boards, results) -> dict[str, list[str]]`
  - CLI: `python -m app.main verify-boards [--input companies.json] [--report PATH.md] [--rows-out PATH.jsonl] [--write]`. Default writes nothing to the input. `--write` removes only `dead` slugs. Rows file holds `source, external_id, title, location, posted_at`.
  - Slugs must match `^[A-Za-z0-9._-]+$`; others are `dead` and never requested. Case is preserved; duplicates are dropped.

- [ ] **Step 1: Write the failing tests**

```python
def test_gone_is_dead(self)
def test_unavailable_is_unknown_and_survives_prune(self)
def test_zero_jobs_is_empty_and_survives_prune(self)
def test_bad_slug_is_never_requested(self)       # "../admin" -> dead, fetch not called
def test_report_names_company_and_sample_titles(self)  # at most 3 titles per board
def test_without_write_the_input_file_is_unchanged(self)
```

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** with `concurrent.futures.ThreadPoolExecutor`. Report: totals by status and by ATS, total jobs, total description megabytes, then one line per board.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Live check of today's list.** `python -m app.main verify-boards --report ../docs/inventory/baseline.md`. Expected: `lever/netflix` is `dead` (404 on 5 December 2026).
- [ ] **Step 6: Commit** `feat(ingest): verify board slugs against public ATS APIs`

### Task 4: The run fits in 30 minutes at a few hundred boards

The Postgres path runs one or two queries per row (rule 17), and boards are fetched one at a time.

**Files:**
- Modify: `job_aggregator/app/ingest/runner.py`
- Create: `job_aggregator/tests/test_persist.py`

**Interfaces:**
- `persist_normalized_jobs(session, normalized_jobs) -> dict[str, int]` keeps its signature and counters.
- `collect_normalized_jobs` fetches boards with `INGEST_WORKERS` threads (default 8), rows in `companies.json` order.

- [ ] **Step 1: Write the characterisation tests and run them against the current code, expect PASS:** inserted, updated and unchanged counts; an `external_id` collision with another URL is skipped; the same `apply_url` twice in one batch inserts one row.
- [ ] **Step 2: Add the failing test** `test_lookups_are_batched`: persist 1,200 new rows, count `SELECT` statements with a SQLAlchemy `before_cursor_execute` listener, assert `<= 6`.
- [ ] **Step 3: Run, expect only the new test to FAIL.**
- [ ] **Step 4: Implement.** Preload existing rows by `apply_url` and by `external_id` in chunks of 500, and keep both maps updated as rows are added.
- [ ] **Step 5: Run, expect all PASS.** Log elapsed fetch and persist seconds in the run totals.
- [ ] **Step 6: Commit** `perf(ingest): fetch boards concurrently and batch lookups`

### Task 5: One counting module

**Files:**
- Create: `lib/inventory/counts.ts`, `lib/inventory/__tests__/counts.test.ts`, `scripts/count-inventory.ts`
- Modify: `lib/job-match.ts` (add `titleFamilyOf`), `package.json` (add `lib/inventory/__tests__/*.test.ts` to `test`)

**Interfaces:**
- `titleFamilyOf(title: string): string | null` wraps the existing `bestTitleFamily`.
- `type InventoryRow = { source: string; external_id: string; title: string; location: string; posted_at: string | null }`
- `countryOf(row: InventoryRow): "IN" | "US" | "GB" | "CA" | "DE" | "AU" | "SG" | "remote" | "unknown"`. Adzuna `external_id` `adzuna:{cc}:` wins; otherwise word-boundary matches on country and major city names.
- `familyOf(title: string): string`: `titleFamilyOf`, else `"finance"` (finance, financial, accountant, accounting, controller, treasury, fp&a, audit), else `"other"`. The finance fallback is for counting only and does not affect ranking.
- `summarizeInventory(rows: InventoryRow[], now?: number): InventorySummary` with `{ total, live, stale, bySource, byCountry, byFamily, familyByCountry }`. Breakdowns count live rows only; stale is `isJobStale`.

- [ ] **Step 1: Write the failing tests**

```ts
assert.equal(countryOf(row({ location: "Bengaluru, Karnataka" })), "IN");
assert.equal(countryOf(row({ location: "Indianapolis, Indiana" })), "US");
assert.equal(countryOf(row({ external_id: "adzuna:in:9", location: "" })), "IN");
assert.equal(countryOf(row({ location: "" })), "unknown");
assert.equal(familyOf("Talent Acquisition Partner"), "recruiting");
assert.equal(familyOf("Senior Accountant"), "finance");
assert.equal(familyOf("Warehouse Associate"), "other");
// 1 fresh + 1 forty-day-old row => total 2, live 1, stale 1, byFamily counts only the fresh one
```

- [ ] **Step 2: Run, expect FAIL:** `node --import tsx --test lib/inventory/__tests__/*.test.ts`
- [ ] **Step 3: Implement.** The script reads the verifier's JSONL path from argv and prints the summary as markdown tables.
- [ ] **Step 4: Run, expect PASS,** and `node --import tsx --test lib/__tests__/job-match.test.ts` still passes.
- [ ] **Step 5: Commit** `feat(inventory): count live jobs by source, country and family`

### Task 6: Admin counts page

**Files:**
- Create: `lib/inventory/load.ts`, `lib/inventory/__tests__/load.test.ts`, `app/admin/inventory/page.tsx`

**Interfaces:**
- Consumes: `summarizeInventory`, `resolveAdminMetricsAccess`, `createSupabaseAdminClient`.
- `loadInventoryRows(client, options?: { pageSize?: number; maxRows?: number }): Promise<{ status: "ok" | "partial" | "unavailable"; rows: InventoryRow[] }>`. Defaults 1000 and 200,000. Keyset pages by `id`, `is_community = false`, selects only `id` and the `InventoryRow` columns (never `description`).

- [ ] **Step 1: Write the failing tests** with a fake client: two pages are joined; `maxRows` hit gives `partial`; null client or query error gives `unavailable`; the select string has no `description`; a non-admin email resolves to `not_found`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Page mirrors `app/admin/metrics/page.tsx`: `notFound()` for non-admins before any query, `force-dynamic`, noindex, no nav link, existing `Table` components and tokens. `unavailable` shows "Counts unavailable"; `partial` shows the number of rows counted.
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`, `npm run lint`. Expected: no new failures.
- [ ] **Step 5: Commit** `feat(admin): live job inventory counts`

### Task 7: Candidate list, then stop for approval

**Files:**
- Create: `job_aggregator/boards.candidates.json` (same shape as `companies.json`), `docs/inventory/2026-12-proposal.md`
- Modify after approval only: `job_aggregator/companies.json`

- [ ] **Step 1: Collect candidates.** Target at least 300 live boards. Source each slug from the company's own careers page or its public ATS board link, weighted to companies hiring in India and to recruiting, sales and finance as well as engineering.
- [ ] **Step 2: Verify.** `python -m app.main verify-boards --input boards.candidates.json --report ../docs/inventory/2026-12-proposal.md --rows-out ../docs/inventory/rows.jsonl`
- [ ] **Step 3: Count.** `npx tsx scripts/count-inventory.ts docs/inventory/rows.jsonl`; add the tables to the proposal. Do not commit `rows.jsonl`.
- [ ] **Step 4: Add the Adzuna section.** Calls per day = countries × queries × pages × 4. Give proposed `ADZUNA_COUNTRIES` and `ADZUNA_SEARCH_QUERIES` values, marked blocked until: (a) the user confirms a licence covering a paid product and the account's rate limits, and (b) the required linked "Adzuna" attribution (116 × 23 px) is planned. Terms: `https://developer.adzuna.com/docs/terms_of_service`.
- [ ] **Step 5: STOP.** Show the list, the counts, description megabytes against the database plan, and the Adzuna section. Report the real number of live boards even if under 300. Wait for a yes.
- [ ] **Step 6: After a yes,** copy the approved `live` and `empty` slugs into `companies.json`, run all tests, commit `feat(ingest): verified company board list`.
- [ ] **Step 7: After merge, only when asked,** run the workflow by hand, record its duration (must be under 30 minutes) and compare `/admin/inventory` with the proposal.

---

## Not covered by this plan

- "Test users see relevant live roles on page one" also depends on phase 1 ranking and preferences. This plan reports the inventory by family and country; it does not prove page-one relevance.
- The feed ranks only the newest 5,000 jobs (`PROFILE_RANK_CANDIDATE_CAP`) and loads their descriptions on each request. A larger catalogue with descriptions makes that slower and can push relevant older jobs out. Measure before approving the full list; the fix belongs to phase 1.
- Greenhouse `posted_at` prefers `updated_at`, so freshness can look newer than it is. Unchanged.
- The ingest workflow passes no `USAJOBS_*` variables, so USAJobs is skipped there. Unchanged.
