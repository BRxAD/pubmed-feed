---
name: stewardship-brief-conventions
description: >-
  Product conventions for The Stewardship Brief / pubmed-feed (Next.js + Supabase):
  plain-language mental model, how to talk to the user, Brief/feed/ingest
  rules, egress, embeddings lifecycle, story images, admin setting overrides,
  summary/headline voice (ID/AMS experts, cautious claims), Postgres indexes/RLS,
  PubMed + OpenAlex (CID/OFID/ASHE/ICHE/CMI), and hard change-control. Use when working on Brief, homepage,
  /feed, ingest, cron, summaries, headlines, ranking, priority ML, embeddings,
  story images, settings, Supabase, or related API routes.
---

# Stewardship Brief — product conventions

Apply these when changing Brief, feed, ingest, ranking, summaries/headlines, or Supabase access.
This file is the source of truth — overwrite older convention notes that conflict.

## How to talk to the user (hard)

- Keep replies **brief** and **clear to a novice**.
- Prefer short plain sentences; avoid jargon, or define it in one everyday phrase.
- Lead with the answer; skip long background unless asked.
- When something needs the user to act (e.g. run SQL), say exactly what and where.
- **Warn before any change that would add substantial Supabase egress or data use** (bulk abstracts, embedding JSON, full-corpus walks, large JSON settings reads). Propose a slim alternative; do not ship the heavy path unless the user explicitly accepts the cost.

## Plain-language mental model (read this first)

Think of the product like a newspaper desk:

1. **Ingest (the night shift)** — New PubMed papers arrive. We write a short summary + headline, compute relevance (`rank_score`), save **care-setting labels** (`auto_settings`), **topic capsules** (`auto_topics`), **WHO regions** (`auto_who_regions`), and give a **priority grade 1–10** (`ml_priority`) using the smart model **including embeddings**. Saved **once** on the summary row. Stamp `fetched_at` on **first insert only**; refreshes must keep the original stamp. The date on a story is the paper's publication date (online date, otherwise the journal date), never the day it was ingested.
2. **Your rating (editor override)** — Human `admin_priority` always wins over the machine grade. Human `admin_setting` always wins over auto setting (both are one label only). Brief/Top 10 use **effective** priority, so an admin 4 hides an ML 5/6.
3. **Homepage / Brief** — Show strong stories (effective priority ≥ **5**) from the last **28** days by **article date**. Order: newest **24-hour ingest period** first (`fetched_at`); inside a period, highest effective priority, then relevance. The lead is the top-ranked story ingested in the last 24 hours. Do **not** re-run embeddings per visitor. Read saved grades + saved settings. Story photos are assigned on the **All** pool so they stay the same across setting tabs. Sticky lead pins the day’s #1 against *lower*-priority churn in that same period only.
4. **Top 10 by priority** — Last **365** days, but only **scan** saved priority ≥ **6**. Rank: highest effective priority, human-rated before ML-only on ties. No re-embedding. Cached as one **All** pool; setting, topic, and region filters apply in memory. The sidebar label is **relevance** (flame = cited, target = relevance).
5. **Top 10 most cited** — Same **365** days, every article with at least one OpenAlex citation. Rank: citations ÷ months since publication (a paper under one month counts as one month). Raw count is shown. Nightly job, batches of 100, stores one integer. Not on page load. Same in-memory setting, topic, and region filters. Region uses the saved label when present; if it was never saved, the title already loaded is enough. Do not fetch affiliations or abstracts for this.
6. **Retrain** — Rebuilds the grading rubric from your ratings + embeddings on a **weekly** schedule (not every rating). Improves **future** ingest only — does **not** rewrite old `ml_priority` unless you ask. After the ridge score, an **editorial overlay** caps **single-center** papers in weaker journals at **4** (sample size ignored) and adds **+1** for multi-center / national work in high-impact venues. Manual force: `npm run retrain:priority` or cron `?force=1`.

### Words we use

| Word | Simple meaning |
|------|----------------|
| **Embedding** | Numeric “meaning fingerprint” of title+abstract. Useful once; **huge** to re-download. |
| **First rating** | One-time machine grade at ingest → `ml_priority`. |
| **auto_settings** | Care-setting labels saved at ingest so page loads need not re-read keywords/MeSH to classify. |
| **Handcrafted features** | Simpler signals without embeddings. OK for **old** rows lacking `ml_priority`. |
| **Slim** | Fetch small fields first (title, dates, scores, `auto_settings`) — not long text or keyword/MeSH arrays. |
| **Hydrate** | After picking winners, fetch long text / keywords / MeSH **only for those**. |
| **Egress** | Bytes leaving Supabase (free plan has a monthly cap). |
| **Train ≠ serve** | Better model (train) is incomplete until ingest **saves** a grade (serve). |
| **Effective priority** | `admin_priority` if set, else `ml_priority`, else legacy handcrafted. |

### Brief load in three steps (required)

1. **Slim pass** — Candidates without abstract / `summary_text` / keywords / MeSH bodies; include `auto_settings`.
2. **Gate** — Keep **effective** priority ≥ 5. Legacy null `ml_priority`: handcrafted OK. Admin override can exclude an ML ≥ 5 paper.
3. **Hydrate survivors** — Bodies (+ keywords/MeSH for images) only for homepage/digest winners. Top 10 skips body hydrate (may still page-hydrate keywords for soft setting match).

### What we will not do

- Re-download embedding JSON on Brief/feed visits.
- Revive `/dashboard` analytics (retired for egress) without an explicit ask.
- Bulk-select keywords/MeSH (or abstracts) for the whole corpus on page load when `auto_settings` / slim+hydrate will do.
- Bust Top 10 or the feed slim index on every admin rating (Brief homepage only).
- Backfill re-grade all old articles unless asked.
- Regenerate existing summaries/headlines unless asked (new prompts apply **going forward**).
- Change Brief ≥5 / Top 10 ≥6 / date windows without asking.
- Commit/push unless the user asks.
- Backfill OpenAlex more than 28 days unless asked.
- Make a **visual abstract** at ingest, on page load, for a crawler, or for anyone not signed in (a signed-in click only), or raise its caps without asking. The digest email may show one already-saved picture, and only under the lead story's bottom line. Do not generate a picture for the email.

---

## Applied in Supabase (confirmed)

| Script | Status |
|--------|--------|
| `scripts/add_ml_priority.sql` | **Applied** |
| `scripts/add_auto_settings.sql` | **Applied** (GIN on `auto_settings`) |
| `scripts/add_auto_topics.sql` | **Run in Supabase** (topic capsules: Urinary / Respiratory / SSTI / Bone & Joint / C. difficile / Antifungal / Pediatrics / Diagnostic Stewardship / Allergy / Surgical Prophylaxis / AI) |
| `scripts/add_auto_who_regions.sql` | **Run in Supabase** (WHO regions on summaries for Brief / later filters) |
| `scripts/optimize_postgres_hot_paths.sql` | **Applied** (indexes + RLS on core tables; ASCII-only comments) |
| `scripts/fix_topic_query_animals_not_humans.sql` | **Applied** (main topic animal filter) |
| `scripts/update_topic_query_ams_quality_filter.sql` | **Applied** (Title-only journal arm; CID/ICHE/ASHE all-pubs; OFID/JCM need AMS or named drug; no OFID/JCM all-pubs; vet/case-series NOTs; Spectrum only with stewardship) |
| `scripts/add_news_items.sql` | **Run in Supabase** (In the news RSS approve queue) |
| `scripts/add_news_items_image_url.sql` | **Run in Supabase** if table already exists (adds `image_url`) |
| `scripts/add_survey_prompts.sql` | **Run in Supabase** (anonymous homepage survey · hashed IP · max 2 prompts) |
| `scripts/add_articles_doi.sql` | **Applied** (doi / openalex_id / landing_url + rekey_article_pmid) |
| `scripts/add_auth_users_created_at.sql` | **Applied** (`auth_users.created_at` for /feed account counts) |
| `scripts/expand_admin_setting_check.sql` | **Applied** (admin_setting allows dentistry, one-health, global-health) |
| `scripts/add_visual_abstracts.sql` | **Applied 2026-10-08** as migration `add_visual_abstracts` (visual abstract (beta): `visual_abstracts` table with RLS on, public `visual-abstracts` bucket, 2 MB, PNG only; see `docs/VISUAL_ABSTRACT.md`) |

New environments: run these in the Supabase SQL Editor. SQL comments must stay **ASCII-only** (no fancy dashes) — Supabase editor can choke on unicode.

## Ask before changing (hard)

Do **not** change without explicit user approval:

- Brief min priority (`BRIEF_MIN_PRIORITY` = **5**)
- Top 10 scan floor (`TOP_PRIORITY_MIN_PRIORITY` = **6**)
- Brief window (**28** days) or Top 10 window (**365** days)
- Ingest / digest cron or timezone assumptions
- Priority model version / feature schema (**v8** ridge + PCA-16 + study-scope flags)
- Public branding / marketing copy
- Schema migrations / destructive SQL / RLS that **opens** public access

Also: **do not commit or push** unless the user asks.

## Canonical constants

| Concept | Value | Source |
|--------|--------|--------|
| Brief eligibility | **effective** priority ≥ **5** | `lib/brief/priority.ts` |
| Brief article window | **28** days (article/release date) | `BRIEF_ARTICLE_WINDOW_DAYS` |
| Top 10 window | **365** days | `TOP_PRIORITY_ARTICLE_WINDOW_DAYS` |
| Top 10 scan floor | stored priority ≥ **6** | `TOP_PRIORITY_MIN_PRIORITY` |
| Priority model | **v8** ridge + PCA-16 + study-scope flags | `lib/brief/priorityModel.ts` |
| Timezone | **America/New_York** | UI, lead story |
| Ingest slots (Eastern) | **06:00 / 17:00** → UTC **10 / 21** (**Vercel Cron only**) | `vercel.json` |
| Brief email | **09:30** EDT / **08:30** EST → UTC **13:30**; auto-hold if &lt; **2** new stories. Do not call it a morning email (readers are not all in that timezone). | `vercel.json`, `BRIEF_EMAIL_MIN_ITEMS` |
| Ingest summarize cap | default **40** (`DIGEST_MAX_SUMMARIES`) | `lib/digest/config.ts` |
| Priority model retrain | every **7 days** (daily cron check 18:00 ET); not per rating | `lib/brief/retrainSchedule.ts`, `/api/cron/retrain-priority` |
| Brief homepage cache | ~**1 h** ready payload (All + lead + images); bust on ingest + admin rating/setting; key `brief-homepage-ready-v41` | `lib/brief/homepageCache.ts` |
| Top 10 cache | ~**3 days** TTL; **no** ingest/rating bust; All-pool once | `lib/brief/topPriority.ts` |
| Top 10 cited cache | ~**3 days** TTL; **no** ingest/rating bust; All-pool once | `lib/brief/topCited.ts` |
| Feed slim / keyword index | ~**3 h**; bust on **ingest only** | `lib/feedCache.ts` |
| Feed default sort | **Ingested**: newest `fetched_at`, then ML grade (not admin), then PMID — rating must not reshuffle | `lib/feed.ts` |
| Trending keywords | ~**6 h**; bust with feed slim tag (ingest) | `lib/feed.ts` |

**Effective priority:** `admin_priority` → else `ml_priority` → else handcrafted live predict (legacy only).

**Effective setting:** `admin_setting` (exclusive single label) → else stored `auto_settings` → else live `classifyArticleSettings` (legacy rows only).

**Effective topics:** stored `auto_topics` when column present (multi-label; empty = none) → else live `classifyArticleTopics` from title + keywords + MeSH (+ abstract when hydrated). Orthogonal to care-setting. Going forward at ingest; no backfill unless asked. SQL: `scripts/add_auto_topics.sql`.

**Effective WHO regions:** stored `auto_who_regions` when column present (multi-label; empty = none) → else live `classifyArticleWhoRegions` from title + keywords + MeSH + affiliations (+ abstract when hydrated). Going forward at ingest; no backfill unless asked. SQL: `scripts/add_auto_who_regions.sql`. Display: More detail, below Results and above Original title. Brief/email filter UI later.

## Summaries & headlines (hard)

Source: `lib/summarize.ts`, `lib/brief/generateHeadline.ts`. Applies to **new** ingest/generation only unless the user asks to regenerate old rows.

- **Audience:** ID / AMS experts — they already know stewardship basics; do not over-explain foundations.
- **Angle:** Frame METHODS / RESULTS / BOTTOM LINE / headlines around antimicrobial stewardship (prescribing, resistance, diagnostics stewardship, implementation, practice-changing outcomes) — not a generic biomedical restatement.
- **BOTTOM LINE:** New summaries only, still **gpt-4o-mini**, inside the existing summary call. The headline is written first and handed to that call, so there is no extra pass. The line must stand alone under the headline: open with the real study design and who was studied, then one takeaway from the authors' results or conclusion that the headline did not already say. Do not repeat the headline, and do not add a stewardship plea the abstract did not make. Same causality rules: “associated with lower antibiotic use” for non-RCT; “reduced” only for RCT evidence. If AMS relevance is not obvious, name the stewardship hook that is actually in the abstract. Do not rewrite old bottom lines unless asked.
- **No invented result:** If the abstract names outcomes but states no direction or size, headline the scope. Do not write comparable, similar, or no-difference findings.
- **Do not over-promise:** If sensitivity / adjusted / propensity / stratified analyses weaken or erase the primary effect, do **not** lead with the fragile point estimate. Headline the durable takeaway (signal of benefit, no excess harm, comparable outcomes, feasibility). RESULTS should note the tension; BOTTOM LINE follows the authors’ durable conclusion.
- **Scope of the result:** The headline is about the people the result is about. Do not use "despite" to bolt on a different fact. If co-infection or another condition was uncommon, do not write as if the finding is about those patients. Bad: "no mortality benefit despite co-infections" when co-infection was 8% and most patients got antibiotics. Good: "High antibiotic use in COVID-19 patients was not associated with improved outcomes." "No benefit" is a causal claim; on a non-RCT say "was not associated with." A no-benefit result must name the comparison. Bad: "Empirical tuberculosis treatment showed no survival benefit in infants with HIV pneumonia." Good: "Empirical TB treatment showed no survival benefit versus guided care in infants with HIV pneumonia." Without the comparator, readers hear that the treatment does not work. Name the real control (guided care, placebo, standard therapy), not a vague "usual care" when usual care still uses that treatment for some patients. New headlines only, plus a headline the editor asks to correct.
- **Causality:** Causal verbs **only** for **RCTs**, or **systematic reviews / meta-analyses clearly limited to RCT evidence**. Mixed SR/MA (observational + RCT) stay non-causal. Observational / cohort / cross-sectional / interrupted time series / pre-post / quasi-experimental / target-trial emulation → associations or patterns only (“associated with”, “tied to”, “use was lower”). “Reduced” / “increased” fail the check only as verbs (“use reduced rates”, “rates were reduced”, “reduced by 10%”). The same words as modifiers (“reduced doses”, “increased rates”) do not. When unsure, default non-causal. Enforced on **headlines and on RESULTS / BOTTOM LINE** (shared check in `lib/brief/causality.ts`); METHODS may describe an intervention’s aim. New ingest only unless asked to rewrite old rows.
- **Good caution example:** “Oral therapy shows signal of benefit and no harm for Gram-negative BSI” — not “cut mortality 61%” when sensitivity analyses nullify that signal.
- **Named restricted analyses:** In RESULTS, never write “a subset of N trials.” Name what defined the group using the abstract’s label plus N (e.g. “73 published peer-reviewed RCTs”, “per-protocol”, “excluding unpublished trials”). If the abstract does not name the restriction, omit that analysis. New ingest only unless asked to rewrite old rows.
- **Named outcome:** Headlines must name the key subject and what was measured. Bare “rates” / “outcomes” is invalid — write “cure rates”, “mortality”, “antibiotic days”, etc. Bad: “Acute pyelonephritis showed higher rates than other cUTIs…”. Good: “…higher cure rates…”. New ingest only unless asked to rewrite old rows.
- **No clinician headcounts:** Do not put a number of physicians, nurses, or other health workers in the headline. That N is not the finding (bad: “engages 35 emergency physicians”). New ingest only unless asked to rewrite old rows.
- **This paper, not citations:** Headlines (and RESULTS / BOTTOM LINE) must describe what **this** article contributes. Never lead with a result the paper is citing from other studies. Narrative / clinical reviews and overviews without original data: headline this paper's scope or synthesis — not a cited trial or diagnostic accuracy claim (bad: “Point-of-care ultrasound helped distinguish cellulitis from abscess…” for a review that only discusses that literature). Systematic reviews / meta-analyses **may** headline this review's own pooled result. New ingest only unless asked to rewrite old rows.
- **Acronyms:** Only use acronyms common in ID / AMS (CAP, SSTI, UTI, MRSA, MSSA, CRP, PCT, RCT, ICU, BSI, ASP for stewardship programs, etc.). Never introduce paper-coined shorthand (e.g. sIM). Write uncommon concepts in plain English. Enforced on **new** generation via prompts + headline allowlist validation (`lib/brief/idAcronyms.ts`); do not mass-rewrite old rows unless asked.
- **Full drug names:** Never shorten a combination antibiotic to one component. piperacillin/tazobactam is not piperacillin; amoxicillin/clavulanate is not amoxicillin. If the headline is long, cut other words. A result about piperacillin concentrations may still say piperacillin levels. Enforced on **new** headlines (`lib/brief/drugNames.ts`). Do not mass-rewrite old rows unless asked. A headline the editor asks to correct may be fixed.
- **Full drug names:** Never shorten a combination antibiotic to one component. piperacillin/tazobactam is not piperacillin; amoxicillin/clavulanate is not amoxicillin. If the headline is long, cut other words. A result about piperacillin concentrations may still say piperacillin levels. Enforced on **new** headlines (`lib/brief/drugNames.ts`). Do not mass-rewrite old rows unless asked. A headline the editor asks to correct may be fixed.

## Embeddings & ML priority (hard)

| When | Embeddings? |
|------|-------------|
| **Ingest first rating** | **Yes** — `scoreFirstMlPriorities` → `summaries.ml_priority` |
| **Page load** | **No** — read `ml_priority` |
| **Retrain** | **Yes** — fit model only; scheduled every **7 days**, not per rating |

Helpers: `lib/brief/firstRating.ts`. No backfill unless asked. Retrain does not re-score old rows.

**Editorial overlay** (`lib/brief/priorityEditorial.ts`), applied after ridge at ingest: **single-center** (any sample size) + not Q1/high-JIF → drop 2 points and **cap at 4** (off the Brief), except guidelines / systematic reviews / meta-analyses. Multi-center, national, or international + Q1/high-JIF → **+1**. Your `admin_priority` still wins.

**Second rater** (`/feed2`, table `second_rater_items`): a separate person scores a fixed set of about 1,000 papers you already rated, mostly your 4s and 5s, plus a smaller check set from other scores. The page hides your score and the model score. Password is `adminamy` only (`verifyFeed2Password`). It does not unlock `/feed` or settings, and the admin secret does not unlock `/feed2`. Those ratings must not be written to `admin_priority`, must not enter `relevance_feedback`, and must not train the model unless you ask.

**Explicit handcrafted backfill (when asked):** `npm run backfill:ml-priority` → `scripts/backfill-ml-priority-handcrafted.ts`. Fills null `ml_priority` only where `admin_priority` is also null, last N months (default 12). Uses model + handcrafted features with **embeddings off**; never reads/writes `emb:*` cache. Prefer `--dry-run` first. Warn: pulls abstracts for eligible rows.

**Explicit auto_settings backfill (when asked):** `npm run backfill:auto-settings` → `scripts/backfill-auto-settings.ts`. Fills null `auto_settings` from title + keywords + MeSH (**no abstracts**). Add `--rewrite-multi` to collapse legacy 2+ label arrays to the single primary. Requires `scripts/add_auto_settings.sql`. Prefer `--dry-run` first.

**Canonical ML score = stored `ml_priority` only** (handcrafted + embeddings at ingest). Never treat a page-load recompute without embeddings as the ML grade — that number can disagree and mislead (e.g. Brief gated on stored 5 while Admin showed live 4).

**Feed Admin UI:** show stored `ml_priority` as “ML (ingest)”. Feature breakdown may run without embeddings as a sketch only — label it clearly; do not present its total as the ML score.

## PubMed topic query (hard)

Main topic animal exclusion must be:

`(animals[MeSH] NOT humans[MeSH])`

**Never** bare `NOT animals[MeSH]`. In MeSH, Humans sits under Animals, so the bare form drops almost all MEDLINE human clinical papers. Keep case-report exclusion as before. Script: `scripts/fix_topic_query_animals_not_humans.sql`.

**Main AMS topic shape (preferred):** `"Antimicrobial Stewardship"[MeSH]` or stewardship Title/Abstract phrases alone are enough. Broader antibiotic/antimicrobial **use/exposure** terms still need a high-signal block (guidelines / SR-MA / RCT / cohort / cross-sectional / observational / national-international / stewardship program / quality improvement). Do **not** use loose `intervention*`, bare `implementation`, `guidance`, `recommendation*`, or `ASP[Title/Abstract]` in that block. Separately, bare **antibiotic/antimicrobial** in **Title only** (not Title/Abstract) match when the journal is in the priority set (ID/public-health Lancet titles, NEJM, **JAMA** only — not full JAMA Network, Nature / Nat Med / Nat Microbiol / npj Antimicrob Resist — **not** Nat Commun, CMI / CMI Communications, ICHE, CID, OFID, ASHE, **JCM**). Named drugs (vancomycin, pip-tazo, carbapenems, cefadroxil, etc.) match only with a stewardship co-term (stewardship, de-escalation, audit and feedback, IV-to-oral / oral switch / oral step-down / oral transitional / IVOST / days/duration of therapy, prescribing) — not as a bare drug search — **except** named drug **in Title** plus `versus`/`vs` / adoption / uptake / prophylaxis **in Title** plus a clinical indication word **in Title** (treatment / therapy / infection* / bloodstream / bacteremia / pneumonia / endocarditis), which catches comparative drug trials and uptake/prophylaxis papers without a stewardship phrase (e.g. SAVE). Do **not** use bare `use[Title]` on that arm. Extra arms: diagnostic stewardship / antibiogram / procalcitonin-guided (any journal); **all research articles** from CID, ICHE, ASHE only; **OFID and JCM** only with stewardship / antibiotic* / antimicrobial* / antifungal* / prescribing / named drug in Title/Abstract; major-topic `"Anti-Bacterial Agents/adverse effects"[MAJR]` or `"Anti-Bacterial Agents/therapeutic use"[MAJR]` (starred MeSH only — do **not** switch these to plain `[MeSH]` without asking); `antifungal*[Title]` in CMI / CID / OFID / Lancet Infect Dis / NEJM only (not antifungal MAJR, not CMI all-pubs). Then NOT animal-only + veterinary journals/titles + disk diffusion / disc diffusion in Title/Abstract + case reports + case series / "a case of" titles + Microbiology Spectrum unless stewardship/diagnostic stewardship + hand-hygiene/PPE/CLABSI/CAUTI titles unless antibiotic/stewardship (+ optional Comment/Editorial/Letter). Do **not** require specific ASP tactics on the main AMS/use arms. The use/exposure block also includes antibiotic prescribing, prescription(s), course(s), and prophylaxis, still behind the design/scope block. Do not add bare antibiotic treatment. Electronic prescribing matches only with antibiotic, antimicrobial, stewardship, or drug allergy. Lancet Primary Care (`Lancet Prim Care`) is on the antibiotic-in-title journal list, not all-pubs. Named influenza and COVID antivirals in **Title only** (oseltamivir, baloxavir, zanamivir, peramivir, remdesivir, nirmatrelvir, molnupiravir) match only with randomized/randomised in Title or an RCT / systematic review / meta-analysis publication type, and only in Lancet, Lancet Infect Dis, NEJM, or JAMA. Not acyclovir or valacyclovir, and not those drugs in any other journal. PubMed Books that match the query (NIHR programme reports) are stored. AI stewardship papers that match belong in the **main** feed — do not maintain a separate AI topic query, and do not use `NOT ILIKE '%artificial intelligence%'` when updating main topic rows. Apply via `scripts/update_topic_query_ams_quality_filter.sql`. Do not re-add bare `antibiotic treatment` / `antimicrobial treatment` ORs without asking. Do not add all-pubs for CMI, Lancet, or IJAA without asking.

## Surfaces

- **PubMed + OpenAlex.** Same 2× daily ingest. OpenAlex covers **CID, OFID, ASHE, ICHE, CMI, and Lancet Primary Care** journal articles only (no preprints; same letter/editorial/case-report/animal-only drops). **OFID and Lancet Primary Care** further require stewardship / antibiotic / antimicrobial / antifungal / prescribing / named drug in title or abstract (other primary-care and HIV/viral papers stay out). Other journals stay PubMed-only. Merge on DOI: one row. OpenAlex-first uses work id until a PMID exists, then rewrite PK, keep summary/headline/`fetched_at`, switch the public link to PubMed. PubMed-first: stamp `openalex_id`, do not summarize again. Also poll **Crossref published-online** for those ISSNs in the same 28-day window — Cambridge FirstView papers that OpenAlex stamps as `YYYY-01-01` are missed by OpenAlex publication-date search. Store the DOI online date, not the year stamp. A 1st-of-month issue date (JAMA Network Open and the same pattern) yields to the Crossref online day when it is later in that same month. `/feed` shows one list with tags `OpenAlex` / `OpenAlex · PubMed` / `PubMed`. No source switcher. Brief / email / Top 10: one card, no API label. GET `/api/ingest/openalex` is a health probe (`enabled: true`); POST runs ingest.
- **Brief** — curated, effective priority ≥5, **28-day article-date** window when search and filters are off. Cached ready payload (~1 h, key `v25`): All → sticky lead → images. A **setting, topic, or region** filter uses a separate slim **365-day** pool (cached ~1 h, same bust tag; no abstracts), then hydrates only the stories shown (up to 120) and keeps the normal lead + columns layout. **Search** is not date-limited, uses two columns, and shows no photos. A journal name returns only that journal, including the short name and the PubMed form with a colon and abbreviation (Antimicrobial Stewardship & Healthcare Epidemiology and "… : ASHE" are one journal). One-word queries stay a normal text search, so "Antibiotics" does not become the journal of that name. Journal results are newest first, up to 120, still priority ≥ 5. On a journal search, Top 10 relevance and Top 10 cited show that journal only, with the same 365-day window and the same ranks (priority ≥ 6 for relevance; citations per month for cited).
  - Setting + Topic: compact text menus (default All), Flickr-style attached list. Topic keeps color swatches. URL `?setting=` / `?topic=`. A topic appears in the menu only when the year-long filter pool has **5** or more stories in it (`BRIEF_TOPIC_MIN_ARTICLES`). All stays. The open topic stays listed even if it is under 5.
  - **Order:** newest 24-hour ingest period first (`fetched_at`). Inside a period: effective priority, then relevance. The lead is the top-ranked story ingested in the last 24 hours. A priority 6 outranks a 5 from the same period; an older 6 does not outrank today's period.
  - **Sticky lead (current rule):** pins the natural #1 for the Eastern calendar day against *lower*-priority churn from the **same** 24-hour ingest period. A pin from an older period gives way to the new period's top story. Natural #1 with **equal or higher** effective priority **always replaces** the pin. **Old rule (do not restore):** only *strictly higher* priority could replace — that blocked same-day equal-priority updates.
  - Setting tabs do not rewrite sticky lead.
- **Brief digest email** — headline links to the Brief permalink; article date sits tightly **above** the headline; journal name sits in smaller type **below** the headline. The bottom line sits under the journal. If the lead story already has a visual abstract, that one picture sits under the bottom line. Under each story: **Read on Brief**, Save, **Read article** (PubMed once a PMID exists, else publisher/DOI) plus Email. Do **not** add LinkedIn, X, Facebook, or a “via stewardshipbrief.com” line in the email (that credit is for copied / outbound shares only). Copy, native Share, and Graphic takeaway do not appear in email. “Open today’s brief” / footer still point at the site. Light and dark are both designed (cream paper / plum ink, and the reverse).
- **In the news** — WHO / CIDRAP (general + ASP topic `news/48/rss`) / Google News RSS polled daily (`/api/cron/news-rss`). Items need a real **http(s)** link to be stored, approved, or shown. **Rolling 7-day window** (`NEWS_MAX_AGE_DAYS` in `lib/news/store.ts`): ingest skips older RSS items; Brief + approval lists filter to last 7 days and sort **newest → oldest** by `published_at` (fallback `created_at`). Editors approve on **`/feed`** (collapsible accordion, collapsed by default). Homepage shell matches broadsheet gutters (`brief.shell`: ~5vw sides, `max-w-[1570px]`). Masthead uses date-left / logo-center + double rule. Lead between news + tools (floats). Sidebars use a shared cream `SidebarCard` (hairline + accent top rule: steel / salmon / sky / olive) with Lead-style eyebrows — not solid steel fills. Scripts: `scripts/add_news_items.sql`, `scripts/add_news_items_image_url.sql`.
- **`/feed`** — **Secret-gated** (`CRON_SECRET` or `BRIEF_ADMIN_SECRET` via `?secret=`). PubMed browser + collapsible **In the news** approval queue (last 7 days). SQL page for ingested/published/relevance (+ setting via `auto_settings`); keyword filter uses lighter index. Admin ML badge = stored `ml_priority`. Top-right **human rated** total (SQL head count, cached ~24h) plus **accounts** total and last-7-day signups (head counts, cached ~1h).
  - **Feed sort (hard):** Default **Ingested** = newest `fetched_at`, then stored `ml_priority`, then PMID. **Published** = newest article/release date, then ML, then PMID. **Relevance** = `rank_score` (+ ML boost only — not admin). Human rating must **not** reshuffle order; **Unrated only** may drop a card after save. `/feed` is always **dark** (`.dark` shell); Brief stays cream.
- **`/dashboard`** — **retired** (redirects to `/feed`). Do not rebuild heavy analytics without an explicit ask.
- **SEO** — `/feed` + `/dashboard` **noindex**; `robots.ts` disallows tools. Brief/marketing stay indexable.
- Tab titles start with **Feed**; distinct route icons.

## Data fetching & egress (hard)

1. Never bulk-select `abstract`, `summary_text`, or embedding JSON for the whole corpus on page load.
2. Slim + hydrate (feed pages ≤ ~100; Brief survivors only).
3. Brief: slim → gate → hydrate (`lib/brief/items.ts`). Corpus/Brief slim **omit** keywords/MeSH; page-hydrate those for UI / story images.
4. Default `/feed`: SQL pagination — no full-corpus walk.
5. Prefer SQL paging for ingested / published / relevance / setting / unrated / min-priority (stored `rank_score`, dates, `auto_settings`). Keyword filter uses a lighter cached keyword index (~**3 h**). Full corpus slim index is a fallback only.
6. **Cache bust rules (do not “fix” by re-busting everything):**
   - **Ingest** busts: Brief homepage + feed slim index (trending shares that tag).
   - **Admin rating / setting** busts: Brief homepage **only**.
   - **Top 10:** TTL only (~3 days). Tag kept for rare manual bust — never on ingest/rating.
   - **Human-rated total on `/feed`:** TTL only (~24 h); SQL `count` head — no row bodies.
   - **Account signups on `/feed`:** TTL only (~1 h); two SQL `count` heads (`auth_users` total + `created_at` last 7 days) — no row bodies.
7. Top 10: cache **All** pool once (`getTopPriorityYearItems`); filter setting, topic, and region in memory.
8. Ingest cron (`/api/cron/daily-digest`): OpenAlex journals first, then PubMed, **shared** summarize cap — **no** legacy ASP emails, **no** abstract digest pulls. Brief email is `/api/cron/brief-digest` only.
9. Indexes/RLS: keep `optimize_postgres_hot_paths.sql` applied; re-run after new filter columns. Keep `scripts/add_auto_settings.sql` + `scripts/add_auto_topics.sql` + `scripts/add_auto_who_regions.sql` applied.
10. Prefer API URL (`*.supabase.co`) for supabase-js — not direct Postgres port 5432 from serverless.
11. Trending keywords: cached ~**6 h** (busts with feed slim index on ingest).
12. Select helpers live in `lib/feedSelect.ts`: `FEED_SELECT_SLIM` (no keywords/MeSH), `FEED_SELECT_KEYWORD_INDEX`.
13. **Priority model retrain:** every **7 days** via `/api/cron/retrain-priority` (daily check; skips if last train was within the week). Admin ratings save feedback only — do **not** retrain inline. Manual: `npm run retrain:priority` or `?force=1`.
14. **`/dashboard` retired** — do not reintroduce full-corpus or large date-range analytics without asking.

## Current state (done)

- Egress cuts: no web embedding reads; Brief cache; SQL feed paging; slim corpus without keywords/MeSH; `auto_settings` at ingest; Top 10 All-pool 3-day TTL; trending longer cache; **dashboard retired**; `/feed` human-rated total (24h head count); legacy ASP email retired.
- Ingest-time `ml_priority` with embeddings **once**; ingest-time `auto_settings`.
- Feed Admin shows stored `ml_priority` (not live no-embedding recompute).
- Main topic query uses `(animals[MeSH] NOT humans[MeSH])`.
- Admin setting exclusive; Brief cache busts on setting/rating; feed slim + Top 10 do **not**.
- Story images assigned on All pool (stable across setting tabs); skip URL health probes for curated CDN hosts.
- Dog stock photo (`vet-care` / photo-1548199973) only when text says dog/dogs.
- Top 10: 365 days, scan ≥ 6, human > ML on ties; cache ~**3 days** All-pool (tabs filter in memory).
- PubMed + OpenAlex (CID / OFID / ASHE / ICHE / CMI; DOI merge; `/feed` tags only). Year-only OpenAlex dates use DOI Crossref published-online; Crossref online-date poll finds FirstView papers OpenAlex dated Jan 1. A PubMed or OpenAlex date on the 1st of the month yields to the Crossref online date when that date is a later day in the same month (JAMA Network Open issue dates).
- Legacy ASP Literature Feed emails **retired**; Brief email only via `brief-digest`.
- CI smoke: OpenAlex health GET **200** + `enabled: true` (must not run ingest); PubMed feed + homepage **200**; Actions on Node 24 (`checkout`/`setup-node` v5).
- Hot-path indexes + RLS + `auto_settings` applied in Supabase.
- Fluid CPU cuts: summarize cap **40**; ingest **2×/day** (06:00 + 17:00 ET); priority retrain **weekly**; homepage ready cache ~1 h.
- Ingest hardening (Aug 2026): article upsert **always** sends `fetched_at` (preserve first-seen; never omit → PostgREST null); `runDailyDigest` **throws** on ingest failure (HTTP 500, no false-green cron); wrap `revalidateTag` in try/catch so cache bust never fails the run.
- Production schedule: **Vercel Cron only**; GitHub Actions ingest is **manual `workflow_dispatch`** (no schedule).
- Feed sort: ingested default; ML tie-break (not admin); unrated-only may drop after rate; `/feed` dark shell.
- Brief sort: newest 24-hour ingest period, then priority, then relevance. Sticky lead yields when the pin is from an older period.
- Digest email: headline → Brief permalink; date above headline; journal below headline; bottom line under the journal; one already-saved lead visual abstract under the bottom line when one exists. Read on Brief, Save, Read article (PubMed or DOI), and Email. No via-line. Light and dark are both designed. Email cannot Copy, native-share, or Graphic takeaway.
- Headline + bottom-line prompts: ID/AMS experts, stewardship angle, RCT or RCT-only SR for causal language (enforced on headlines **and** RESULTS/BOTTOM LINE), do not over-promise vs sensitivity analyses, headline this paper not cited literature. When a paper reports antimicrobials and another topic, the headline and summary lead with the antimicrobial result. Systemic antibiotics outrank topical antibiotics.

## Still open (optional later)

- Embeddings still stored as big JSON in `app_settings` — longer-term: dedicated table or drop after scoring.
- Optional SEO: `metadataBase` / OG cleanup on public pages.
- Shrinking Top 10’s 365-day window — **ask first**.
- WHO region filter on Brief / digest email — data is saved; UI later.
- No surprise backfills, bulk recompute, or mass headline/summary regenerations without go-ahead.

## Ranking & settings

- Prefer stored `rank_score` for relevance sort when present.
- Settings are **single-label** (`lib/classifySetting.ts`): highest score at/above floor (ties → `ARTICLE_SETTING_ORDER`). Labels: Hospital, Community, Long-term care, …. ED evidence still boosts hospital + community scores, but only the winner is saved/shown. Legacy multi-value `auto_settings` arrays: use **first** element only.
- Topic capsules are **multi-label** (`lib/classifyTopic.ts`): Urinary, Respiratory (incl. ENT), Skin & Soft Tissue (no bare abscess / no osteomyelitis), Bone & Joint, Dental (dental/tooth infection, odontogenic, endodontic, dentistry — not the bare word “dental”), C. difficile, Antifungal, Pediatrics (title age-words or MeSH only; abstract “children” alone does not count; an OpenAlex concept keyword “Pediatrics” does not count), Diagnostic Stewardship, Allergy (drug-allergy subject: title, delabel/label/testing, or drug-hypersensitivity MeSH — one abstract mention of beta-lactam allergy is not enough), Surgical Prophylaxis, Artificial Intelligence. Diagnostic Stewardship, Antifungal, and AI use a higher score floor. A fungal word that appears only inside parentheses does not count (a cefiderocol paper that lists candidemia as one complication is not Antifungal). Saved as `auto_topics` at ingest going forward. No bloodstream capsule. A title about dental care is the Dentistry **setting** even when the visit was outpatient.
- WHO regions are **multi-label** (`lib/classifyWhoRegion.ts`): African Region, Region of the Americas, South-East Asia Region, European Region, Eastern Mediterranean Region, Western Pacific Region. From author affiliations + country names in title/keywords/MeSH. Saved as `auto_who_regions` at ingest going forward. Shown in More detail (below Results, above Original title). No Brief/email filter yet.
- Prefer stored `auto_settings` / `auto_topics` / `auto_who_regions` on page load; do not re-classify from keywords/MeSH when stored arrays are present.
- **Admin setting is exclusive:** when `admin_setting` is set, `getItemSettings` / Brief filters / display use **only** that label. Never soft-match an admin-tagged paper into another capsule (e.g. admin=community must not appear under Hospital).
- Brief filter bar is a reduced set — don’t silently drop classifier labels.
- **Top 10 rank:** effective priority desc → human-rated before ML-only → relevance % → journal impact. Window 365 days; scan floor ≥ 6.
- **Top 10 cited:** citations ÷ months since publication (minimum 1 month). Window 365 days. No priority floor. Count is OpenAlex `cited_by_count`, saved on `articles`, refreshed by `/api/cron/citations` (batches of 100). Show the raw count in More detail.

## Story images (hard)

- Assign on the full **All** candidate pool (after sticky lead), then filter by setting — same PMID → same photo on every tab, over time (pmid-seeded tie-break, no date), and in graphic takeaway (same assigned URL).
- Top ~**15** ranked stories should each have a photo (`photoTopCount` in `storyImagePolicy.ts`, lead included). Prefer a right photo over a weak stock filler — **no UI placeholder** when an image is still missing (omit the image slot). A blank in that band is filled with a clinician-at-work photo immediately, and with a generated photo on the next ingest (one photo, inside the monthly cap). A stock file labeled as an emergency department that is actually an operating room (`photo-1516549655169`) is blocked, as is the file labeled critical care monitors that is an operating-room team (`photo-1579684385127`), and the file labeled acute respiratory care that is an emergency-room sign (`photos/263402`), as are catalog files that no longer load (`Agar_plates_with_bacterial_colonies`, `photo-1581595220892`, `photo-1550572017`). Piles of unlabeled pills or bottles are blocked (`photo-1584308666744`, `photo-1587854692152`, `medications-antibiotics`). A drug name must not choose an intravenous or oral picture, and a pile of medicines is not a photo. Use the illness or the place of care, such as an ear exam, a dental visit, or a bloodstream infection. A missing file must not leave a blank in the top photo band. In the 2-col More stories band, photos follow the same 15-story cap and stop on a complete pair so a photo card never sits beside a text-only card. A missing photo in the band does **not** hide later photo-band stories.
- **Generated photos:** Brief-grade only (effective priority ≥ 5). If the best strict library match is already ≥ **0.65** *and* it is not generic/overused stock, keep that photo. Otherwise generate with `gpt-image-2` quality **medium**, landscape `1536x1024`. The prompt puts the headline, title, care setting, keywords, MeSH, and a short abstract above the instructions. Those words are context only and must not be drawn as text. The model picks one grounded setting from that article. A person appears only when human work is central. The neonatal catalog photo is used only when the paper is about neonates and does not mention adults. A dental, pregnancy, veterinary, urine, kidney, or cancer photo is used only when the story is about that subject. A farm, livestock, or pig photo is used only when the story is about animals. A human paper, including oncology, gets a hospital or clinic photo, or a plain clinical photo, never a farm. A photo of a child is used only when the story is about children. A photo of a specific illness, body site, specimen, or place is used only when that subject is in the headline or title, not only in the methods or keywords. A recycled photo has to clear that same bar. Generic stock such as a corridor, a stethoscope on a desk, or a blue abstract is not the story photo. A medicine still life is not used unless the headline is about that product. The word "narrow" in "narrow-spectrum" does not select a pill photo. Shared MeSH such as "humans" or "drug resistance, bacterial" does not choose the photo. Style is a realistic 3:2 news photo in the location's real colors, with no letters, charts, tint, or stock-photo staging. A stock photo of the wrong person is blocked (including the mislabeled male portrait `photos/8460157` and the reused scrubs portrait `white-coat` / `photo-1622253692010`). A studio portrait of one clinician (`doctor-exam`) is not used when the headline or title names a country: a study in China does not get that headshot. A generated photo for a country study shows the place, not a guessed face. Outpatient parenteral therapy (OPAT) does not get a patient in a hospital bed (`local-intravenous-bag`); those patients are not admitted. Use the home infusion photo. A home cold or flu photo (`local-cold-flu-urti`) is not used when the headline or title says critically ill, intensive care, or ICU. Those stories use the hospital-bed photo. Caps: **$4.50** in the start month, **$1.80** after (`story_image_spend:YYYY-MM` in `app_settings`). Max **1** new photo per ingest pass. Own photo wins while the story is on the Brief. After **28** days the file stays in the match library and can be reused in later months. Table `story_images` + public bucket `story-images`. Failures must not fail ingest.
- **Crop lock:** lead = `aspect-[3/2]`; Also / list photos = `aspect-[16/9]` stacked above type (full card width). Both `object-cover object-center`, layout-owned width, `rounded-sm`. Lead + photo-band headlines use `text-balance`.
- Keep uniqueness (catalog id + URL) on the All assignment.
- Stock photos that depict a specific subject must gate on that subject (e.g. dog photo → require “dog”/“dogs” only — not generic animal / One Health / veterinary).
- Do not re-assign images per setting tab.
- Skip server-side URL health probes for curated catalog hosts (Unsplash/Pexels/Wikimedia/local); client `onError` demotes broken images.
- **Graphic takeaway:** dark navy left shade (`#1C0B19`) over the story photo, white type, inverted logo — use the article’s assigned image when present. It is now the **fallback** inside the visual abstract dialog (and the only graphic for papers without a PubMed ID).

## Visual abstract (beta) (hard)

Full notes: `docs/VISUAL_ABSTRACT.md`. Replaces the Graphic takeaway button; always written **“Visual abstract (beta)”** on the button, Share menu item and dialog title.

- **Click only, signed in only.** POST `/api/brief/visual-abstract` from a signed-in click. Never at ingest, page load, or by a crawler. The digest email may include the lead story's already-saved picture under the bottom line. It does not create one. A signed-out reader gets the sign-in panel and the text graphic.
- **One look:** Stewardship Brief, Advanced, 16:9, 1600 x 900 PNG, from the Visual Abstract service (separate deployment; `VISUAL_ABSTRACT_URL` + `VISUAL_ABSTRACT_KEY`, key never in the browser). A picture already saved stays until its row is deleted. Findings saved in the older Simple shape are still drawn as that plate.
- **Cost and egress:** one row per paper in `visual_abstracts` (findings JSON ~15 KB read **by pmid only**, never in bulk); picture ~150 KB in the public `visual-abstracts` bucket. Caps: **5** new papers per person per hour, **40** per day (`VISUAL_ABSTRACT_USER_PER_HOUR`, `VISUAL_ABSTRACT_PER_DAY`); a paper gets at most **3** attempts; a paper the maker cannot draw is not retried. Repeat clicks and saved findings are free. Kill switch: `VISUAL_ABSTRACT_ENABLED=0`.
- **Hobby plan:** no cron (one run a day only), 1 hour of logs. So state moves only on a click or on the open dialog’s status check, and every failure reason is stored in the table.
- **Never a dead end:** every failure shows one plain sentence plus “Use the text graphic instead”.
- Do not regenerate existing pictures unless asked (delete the row to make one again).

## Ingest & cron

- `/api/cron/daily-digest` via **Vercel Cron only** (GitHub Actions is manual `workflow_dispatch` — **no** scheduled Actions run). Auth: `CRON_SECRET`.
- `/api/cron/brief-digest` daily 13:30 UTC (**09:30** EDT / **08:30** EST) — after 06:00 ingest so editors have time to screen and score before email. **Auto-hold** if fewer than **2** new stories are queued; email preview labels that state.
- `/api/cron/news-rss` daily 12:00 UTC — poll WHO / CIDRAP / CIDRAP ASP / Google News into `news_items` as pending (approve before homepage).
- `/api/cron/retrain-priority` daily 22:00 UTC — retrains only if ≥ **7 days** since `priority_model.trainedAt`.
- Ingest summarize default cap **40** (`DIGEST_MAX_SUMMARIES`), shared across OpenAlex then PubMed. Already-summarized DOIs do not use another slot. OpenAlex backfill cap **28** days (`OPENALEX_MAX_BACKFILL_DAYS`).
- Show times in **Eastern**.
- “Newly summarized” = summaries written in that run — not “ML ≥ 5”.
- Ingest stats (feed) = **genuinely new only**: first-seen articles + new summaries. Do not count refreshes of already-summarized PMIDs. Persist via `saveLastIngestRunStats`.
- **`fetched_at` (hard):** always include on article upsert. New rows get the run stamp; existing rows keep prior `fetched_at`. **Never omit** the field on refresh (omitting made PostgREST null → NOT NULL outage).
- **Fail loud:** `runDailyDigest` must throw when PubMed ingest fails so cron returns HTTP 500 (no silent success). OpenAlex failure is logged and does not block PubMed. If summaries were attempted and none were saved, the run throws too. Each ingest first summarizes papers from the last 7 days that already have an abstract and still have no summary, then uses any remaining cap for new papers. Model calls time out at 45 seconds so one hung request cannot use the whole run.
- **PubMed ESearch:** use **HTTP POST** (not GET) so long topic queries do not fail with HTTP 414 Request-URI Too Long.
- Cache bust after ingest: Brief homepage + feed slim; `revalidateTag` must be try/catch — never fail the ingest run.
- New summary → embed once → save `ml_priority` + `auto_settings` + `auto_topics` + `auto_who_regions` + headline under current prompt rules.
- If PubMed has no regular abstract, use the English plain-language summary (`OtherAbstract`). Papers with neither stay unsummarized (letters and comments).
- Topic `query_string` animal filter: `(animals[MeSH] NOT humans[MeSH])` — see PubMed topic query section.

## UI / UX (soft)

- Keep existing Brief/feed look; avoid generic AI aesthetics.
- One job per section; don’t turn Brief into a stats console.
- **Homepage survey:** after **15s** on Brief homepage only; anonymous; emailed to `BRIEF_SURVEY_EMAIL` or `brad.langford@gmail.com`. Max **two** prompts per hashed IP (+ localStorage): “Ask me later” allows one more visit, then never. **Paused for new visitors** (`SURVEY_PAUSE_NEW_VISITORS` in `lib/brief/surveyPause.ts`): someone never asked is skipped and not marked finished. A visitor already on “Ask me later” can still get the one follow-up. SQL: `scripts/add_survey_prompts.sql`.
- **Graphic takeaway:** quiet salmon chip (same light pink as Your Brief), not a solid loud CTA. Opens a preview popup for download/share. Share menu “Share graphic takeaway” opens that same popup (menu is portaled above story photos). Card art: dark navy left shade over the article’s assigned photo, white type, inverted logo, **via www.stewardshipbrief.com**. Copied links are HTML: PubMed URL + `via www.stewardshipbrief.com` as two clickable links (plain-text fallback uses `via https://www.stewardshipbrief.com`). Do not put that via line in the digest email.
- Digest email: headline links to the Brief permalink; article date sits tightly above the headline; journal name in smaller type below the headline; bottom line under that. The lead story's already-saved visual abstract, when one exists, sits under the bottom line (one image; do not generate one). Each story has **Read on Brief**, Save, **Read article** (PubMed or DOI) plus Email (no LinkedIn, X, or Facebook). No via-line in email. Copy, native Share, and Graphic takeaway cannot run in email. Light and dark are both designed. Avoid em dashes (use `:` or `-`). Deliverability: send from verified Resend domain (`BRIEF_FROM_EMAIL`), List-Unsubscribe + List-Id, prefer brand links in chrome (header/footer) over mostly-PubMed URLs; see `docs/DAILY_DIGEST.md` spam checklist.
- Feed: show slim last-ingest line (when / ingested / summarized / ML ≥ 5) via `loadLastIngestStats` — counts + tiny `pmid, ml_priority` slice only.
- Brief homepage: date meta sits tightly above the headline. Lead is the top-ranked story ingested in the last 24 hours.
- Feed sort: newest first (ingested=`fetched_at`, published=article date), then ML grade — not admin priority (so rating does not reshuffle). Unrated-only may remove after rate.
- Feed header: cached **human rated** total (~24h head count) and **accounts** + this week (~1h head counts) — not a live corpus walk.
- Author outreach **No corresponding email**: show 48h, then delete (`queued_at`).

## Implementation checklist

- [ ] Thresholds/windows/cron/model untouched (or approved)
- [ ] No full-corpus abstract / embedding / keywords+MeSH egress on hot paths (slim omit; page-hydrate)
- [ ] Embeddings only at ingest + scheduled/manual retrain (not per rating)
- [ ] UI “ML” = stored `ml_priority` (not page-load no-embedding score)
- [ ] Brief gate / “why missing” uses **effective** priority (admin wins over ML)
- [ ] Topic query uses animals NOT humans (not bare animals); AMS core AND quality block (no tactic lock-in)
- [ ] Admin setting exclusive (no soft-match into other capsules)
- [ ] Prefer stored `auto_settings` (ingest write; no live classify when present)
- [ ] Prefer stored `auto_who_regions` (ingest write; live classify only when missing)
- [ ] Story images: All-pool assign; top ~15; 2-col photo pairs then text-only; sticky across tabs/time/takeaway; no placeholder when null; curated hosts skip URL probe
- [ ] Brief slim → gate → hydrate; Top 10 no body hydrate
- [ ] Durable write + cheap read for new ML work
- [ ] Dual ingest: OpenAlex journals + PubMed; DOI merge; Brief unlabeled; `/feed` tags only
- [ ] Cache bust: ingest → Brief + feed slim; rating/setting → Brief only; Top 10 TTL-only
- [ ] Top 10 All-pool cache; setting, topic, and region filters in memory
- [ ] Feed sort: ingested default; ML tie-break (not admin); unrated-only drops after rate; feed shell dark
- [ ] Brief sort: newest 24h ingest period, then priority, then relevance; sticky yields to a new period
- [ ] Digest email: headline → Brief permalink; date above headline; bottom line under the journal; one already-saved lead visual abstract under the bottom line; Read on Brief + Save + Read article (PubMed or DOI) + Email; no via-line; light and dark both designed
- [ ] Summaries/headlines: ID/AMS audience, stewardship angle, causal verbs only for RCT or RCT-only SR (headlines **and** RESULTS/BOTTOM LINE), no over-promise, named outcome (not bare “rates”), no-benefit lines name the comparison, this paper not cited literature
- [ ] Article upsert always sends `fetched_at` (preserve first-seen)
- [ ] Digest cron fails loud on ingest error; revalidateTag try/catch
- [ ] Ingest schedule = Vercel Cron only (Actions manual)
- [ ] `/dashboard` stays retired (redirect only)
- [ ] Eastern times where “day” matters
- [ ] SQL called out; ASCII-only in SQL comments
- [ ] Warned user if a change would add substantial egress / data use
- [ ] User-facing reply stays brief and novice-clear
- [ ] Commit/push only if user asked
