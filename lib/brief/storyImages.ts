import "server-only";
import type { ArticleSetting } from "@/lib/classifySetting";
import type { BriefItem } from "@/lib/brief/items";
import {
  IMAGE_MATCH_THRESHOLD,
  IMAGE_MATCH_THRESHOLD_THEMATIC,
  type StoryImageMatch,
} from "@/lib/brief/storyImageTypes";
import {
  STORY_IMAGE_CATALOG,
  type CatalogEntry,
} from "@/lib/brief/storyImageCatalog";
import { STORY_IMAGE_POLICY } from "@/lib/brief/storyImagePolicy";
import { expandStoryCorpus } from "@/lib/brief/storyImageSynonyms";
import {
  allowsChildImage,
  allowsMedicationStillLife,
  allowsNeonatalImage,
  isChildSubjectImage,
  homeRespiratoryMismatch,
  inpatientBedMismatch,
  isCriticalCareStory,
  isHospitalPlaceImage,
  isNeonatalSubjectImage,
  isOutpatientParenteralStory,
  narrowSubjectMismatch,
  animalSubjectMismatch,
  portraitMismatchForCountry,
  storyNamesCountry,
} from "@/lib/brief/storyImagePrompt";
import { getSupabaseServerClient } from "@/lib/supabaseServer";
import {
  isRecyclableStoryImage,
  loadStoredStoryImages,
  storedStoryImageToCatalog,
  type StoredStoryImage,
} from "@/lib/brief/storyImageLibrary";

export type { StoryImageMatch };
export { IMAGE_MATCH_THRESHOLD, IMAGE_MATCH_THRESHOLD_THEMATIC };

/** Never assign these — repeatedly mis-matched or user-rejected stock. */
const BLOCKED_IMAGE_URL_PARTS = [
  "photo-1532094349884", // fluorescent eukaryotic cells (not bacteria)
  "photo-1530026405186", // mislabeled culture/cells stock
  "photo-1576086213369", // clinical lab aisle — over-matched
  "photo-1622253692010", // clinician in scrubs — used on too many physician headlines
  "photos/8460157", // labeled urine testing, file is a male portrait
  "photo-1516549655169", // labeled emergency department, file is an operating room
  "photo-1579684385127", // labeled critical care monitors, file is an operating room
  "photos/263402", // labeled acute respiratory care, file is an emergency-room sign
  "photos/7089020", // team huddle — over-matched generic
  "Agar_plates_with_bacterial_colonies", // file returns 404, so the story looks blank
  "Penicillin_culture.jpg", // file returns 404
  "One_Health_Triad.png", // file returns 404
  "photo-1581595220892", // urgent hospital care — file returns 404
  "photo-1550572017", // blister pack — file returns 404
  "photo-1584308666744", // pile of unlabeled pills — rejected
  "photo-1587854692152", // pile of unlabeled bottles — rejected
  "photo-1471864190281", // scattered capsules still life — rejected
  "/brief-images/medications-antibiotics", // scattered pills and blister packs — rejected
  "photo-1529107386315", // city network lights — not stewardship/global health
  "photo-1631217868264", // clinicians discussion — user-rejected
  "/brief-images/heart-endocarditis",
  "/brief-images/brain-meningitis-cns",
] as const;

const BLOCKED_IMAGE_IDS = new Set([
  "light-microscope-art",
  "petri-culture",
  "lab-microscope",
  "pexels-team-huddle",
  "local-heart-endocarditis",
  "local-brain-meningitis-cns",
  "mri-diagnostics",
  "globe-network",
  "hospital-staff",
  "white-coat",
  "pexels-urine-dipstick",
  "emergency-care",
  "icu-monitor",
  "pexels-oxygen-mask",
  "wikimedia-agar-plates",
  "wikimedia-penicillin",
  "wikimedia-one-health",
  "sepsis-urgent",
  "blister-pack",
  "pills-capsule",
  "pills-scattered-art",
  "medicine-bottles",
  "local-medications-antibiotics",
  "local-dental-infection-model",
]);

function isBlockedCatalogEntry(entry: CatalogEntry): boolean {
  if (BLOCKED_IMAGE_IDS.has(entry.id)) return true;
  return BLOCKED_IMAGE_URL_PARTS.some((part) => entry.url.includes(part));
}

type StoryImageFields = Pick<
  BriefItem,
  | "pmid"
  | "headline"
  | "title"
  | "bottomLine"
  | "keywords"
  | "setting"
  | "settings"
  | "methods"
  | "results"
  | "studyLabel"
  | "meshTerms"
  | "abstractSnippet"
>;

type UsageTracker = {
  ids: Set<string>;
  urls: Set<string>;
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Phrase / token match with word boundaries for single tokens.
 * Prevents "cns" / "ct" / "ai" matching inside unrelated words, and
 * "heart"/"brain" matching as substrings.
 */
function corpusHas(corpus: string, raw: string): boolean {
  const needle = raw.toLowerCase().trim();
  if (!needle) return false;
  if (needle === "cap") {
    return /(^|[^a-z0-9-])caps?([^a-z0-9-]|$)/i.test(corpus);
  }
  if (needle.includes(" ") || needle.includes("-") || needle.includes(".")) {
    return corpus.includes(needle);
  }
  // "carbapenem" also matches "carbapenems".
  const re = new RegExp(
    `(^|[^a-z0-9])${escapeRegExp(needle)}s?([^a-z0-9]|$)`,
    "i"
  );
  return re.test(corpus);
}

/**
 * Words that appear on almost every stewardship paper. They must not
 * decide the photo, or a dental picture is reused for a resistance review.
 */
const NON_SCORING_TAGS = new Set([
  "humans",
  "human",
  "female",
  "male",
  "adult",
  "adults",
  "aged",
  "middle aged",
  "anti-bacterial agents",
  "anti bacterial agents",
  "antibacterial agents",
  "drug resistance bacterial",
  "drug resistance microbial",
  "drug resistance",
  "bacteria",
  "bacterial",
  "antibiotic use",
  "antimicrobial use",
  "long-term",
  "short-term",
  "higher",
  "lower",
  "cohort",
  "risk factors",
  "adolescent",
  "antibiotic",
  "antibiotics",
  "antimicrobial",
  "antimicrobials",
  "prescribing",
  "prescription",
  "prescriptions",
  "guidelines",
  "guideline",
  "adherence",
  "stewardship",
  "hospital",
  "community",
  "outpatient",
  "infection",
  "infections",
  "clinical",
  "treatment",
  "therapy",
  "patient",
  "patients",
  "study",
  "review",
  "intervention",
  "interventions",
  "diagnosis",
  "diagnostic",
  "resistant",
  "resistance",
  "audit",
  "outcome",
  "outcomes",
  "medication",
  "medications",
  "oral",
  "duration",
  "pathogen",
  "pathogens",
  "barriers",
  "barrier",
  "educational",
  "education",
  "qualitative",
  "insights",
  "reveal",
  "reveals",
]);

function isNonScoringTag(tag: string): boolean {
  const t = tag.toLowerCase().trim();
  if (NON_SCORING_TAGS.has(t)) return true;
  return /^(retrospective|prospective|cross-sectional|cohort|randomized|observational)\b/.test(t) &&
    /\bstud(y|ies)\b/.test(t);
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s%-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function storyCorpus(item: StoryImageFields): string {
  const raw = normalize(
    [
      item.headline,
      item.title,
      item.bottomLine ?? "",
      item.methods ?? "",
      item.results ?? "",
      item.studyLabel ?? "",
      item.abstractSnippet ?? "",
      ...(item.keywords ?? []),
      ...(item.meshTerms ?? []),
      item.setting ?? "",
      ...(item.settings ?? []),
    ].join(" ")
  );
  return expandStoryCorpus(raw);
}

/**
 * The subject a reader sees beside the photo. Methods and keywords can name
 * a side topic (a urine culture mentioned in a list) and must not choose it.
 */
function storyFocus(item: StoryImageFields): string {
  return expandStoryCorpus(normalize([item.headline, item.title].filter(Boolean).join(" ")));
}

/** Drop a stock photo when its subject would be easy to call wrong. */
function subjectConflict(corpus: string, focus: string, entry: CatalogEntry): boolean {
  const about = `${entry.id} ${entry.label} ${entry.tags.join(" ")}`.toLowerCase();
  if (/\bpregnan/.test(corpus) && !/\bpregnan/.test(about)) return true;
  if (narrowSubjectMismatch(focus, entry)) return true;
  if (isNeonatalSubjectImage(entry) && !allowsNeonatalImage(focus)) return true;
  if (allowsNeonatalImage(focus) && !isNeonatalSubjectImage(entry)) return true;
  if (isChildSubjectImage(entry) && !allowsChildImage(focus)) return true;
  if (!allowsMedicationStillLife(focus, entry)) return true;
  if (portraitMismatchForCountry(focus, entry)) return true;
  if (inpatientBedMismatch(focus, entry)) return true;
  if (homeRespiratoryMismatch(focus, entry)) return true;
  if (animalSubjectMismatch(focus, entry)) return true;
  return false;
}

function hasRequiredGate(corpus: string, entry: CatalogEntry): boolean {
  if (!entry.requireAny?.length) return true;
  return entry.requireAny.some((req) => corpusHas(corpus, req));
}

type ScoreMode = "strict" | "thematic";

function labelEchoesFocus(focus: string, entry: CatalogEntry): boolean {
  const label = entry.label.toLowerCase();
  return focus.split(" ").some((word) => {
    if (word.length < 8 || isNonScoringTag(word)) return false;
    return corpusHas(label, word);
  });
}

function focusHasSpecificGate(focus: string, entry: CatalogEntry): boolean {
  return (entry.requireAny ?? []).some((req) => {
    const t = req.toLowerCase().trim();
    if (!t || isNonScoringTag(t)) return false;
    if (!t.includes(" ") && t.length < 8) return false;
    return corpusHas(focus, t);
  });
}

function scoreEntry(
  corpus: string,
  focus: string,
  settings: ArticleSetting[],
  entry: CatalogEntry,
  mode: ScoreMode
): number {
  if (entry.generic) return 0;
  if (!hasRequiredGate(corpus, entry)) return 0;
  if (subjectConflict(corpus, focus, entry)) return 0;
  if (
    settings.includes("community") &&
    !settings.includes("hospital") &&
    isHospitalPlaceImage(entry)
  ) {
    return 0;
  }

  let matchedWeight = 0;
  let matchedCount = 0;
  let strongHits = 0;

  for (const tag of entry.tags) {
    const t = tag.toLowerCase();
    if (isNonScoringTag(t) || !corpusHas(corpus, t)) continue;
    if (entry.source === "generated" && !corpusHas(focus, t)) continue;
    const words = t.split(/\s+/).length;
    const tagWeight = words >= 2 || t.length >= 8 ? 1.85 : t.length >= 6 ? 1.15 : 0.8;
    matchedWeight += tagWeight;
    matchedCount += 1;
    if (words >= 2 || t.length >= 8) strongHits += 1;
  }

  if (mode === "strict") {
    if (matchedCount < 2 && strongHits < 1) return 0;
    if (matchedWeight < 1.7) return 0;
  } else {
    // Thematic still needs a real topical hit — setting alone is not enough.
    if (matchedCount < 1) return 0;
    if (matchedWeight < 1.25) return 0;
    if (strongHits < 1 && matchedCount < 2) return 0;
  }

  let score = Math.min(1, matchedWeight / 4.0);

  const settingHit =
    entry.settings?.some((s) => settings.includes(s)) ?? false;
  if (settingHit && matchedCount >= 2) {
    score = Math.min(1, score + (mode === "strict" ? 0.08 : 0.06));
  }

  if (entry.source === "wikimedia") score = Math.min(1, score + 0.02);
  // Prefer curated local topic photos when tags already match.
  if (entry.source === "local") score = Math.min(1, score + 0.04);
  if (
    entry.id === "local-mdr-gramneg-culture" &&
    /\bgram-?negative\b|\bcarbapenem/.test(focus)
  ) {
    score = Math.min(1, score + 0.4);
  }
  if (
    (entry.id === "local-lungs-pneumonia-lrti" || entry.id === "local-pneumonia-chest-lung") &&
    /(?<![a-z0-9-])\b(pneumon|cap|lrti|lungs?)\b/.test(focus)
  ) {
    score = Math.min(1, score + 0.4);
  }
  if (entry.id === "local-neonatal-nicu-newborn" && allowsNeonatalImage(focus)) {
    score = Math.min(1, score + 0.4);
  }
  if (
    entry.id === "local-blood-culture-laboratory" &&
    /\bbacteremi|\bblood culture\b|\bbloodstream\b/.test(focus)
  ) {
    score = Math.min(1, score + 0.3);
  }
  if (focusHasSpecificGate(focus, entry)) {
    score = Math.min(1, score + 0.35);
  }
  if (labelEchoesFocus(focus, entry)) {
    score = Math.min(1, score + 0.15);
  }
  if (
    entry.id === "dental-care" &&
    /\bdental\b|\bdentist\b|\bdentistry\b/.test(corpus)
  ) {
    score = Math.min(1, score + 0.35);
  }
  if (
    entry.id === "clinic-stethoscope" &&
    /\bdental\b|\bdentist\b|\bdentistry\b/.test(corpus)
  ) {
    return 0;
  }
  if (
    entry.id === "local-opat-home-infusion" &&
    isOutpatientParenteralStory(focus)
  ) {
    score = Math.min(1, score + 0.4);
  }
  if (entry.id === "local-intravenous-bag" && isCriticalCareStory(focus)) {
    score = Math.min(1, score + 0.45);
  }
  if (
    (entry.id === "local-lungs-pneumonia-lrti" ||
      entry.id === "local-pneumonia-chest-lung") &&
    isCriticalCareStory(focus) &&
    !/\bpneumonia\b|\blungs?\b/i.test(focus)
  ) {
    return 0;
  }
  if (
    entry.id === "iv-drip" &&
    !/\bintravenous\b|\binfusion\b|\bcatheter\b|\bcentral line\b/.test(corpus)
  ) {
    score = Math.max(0, score - 0.25);
  }

  return score;
}

/**
 * Keep catalog score order (no day/random shuffle) so the same article
 * keeps the same image across loads. `seed` retained for call-site stability.
 */
function diversifyTop(
  ranked: Array<{ entry: CatalogEntry; confidence: number }>,
  _seed: string
): Array<{ entry: CatalogEntry; confidence: number }> {
  return ranked;
}

function isUnused(entry: { id: string; url: string }, used: UsageTracker): boolean {
  return !used.ids.has(entry.id) && !used.urls.has(entry.url);
}

function markUsed(entry: { id: string; url: string }, used: UsageTracker): void {
  used.ids.add(entry.id);
  used.urls.add(entry.url);
}

function specificRank(entry: CatalogEntry): number {
  if (entry.id === "local-blood-culture-laboratory") return 3;
  if (entry.id === "local-neonatal-nicu-newborn") return 3;
  if (
    entry.id === "local-ai-ehr-technology" ||
    entry.id === "local-ehr-technology" ||
    entry.id === "local-checklist-assessment"
  ) {
    return 0;
  }
  return 1;
}

function rankCandidates(
  item: StoryImageFields,
  used: UsageTracker,
  mode: ScoreMode,
  threshold: number,
  extra: CatalogEntry[] = []
): Array<{ entry: CatalogEntry; confidence: number }> {
  const corpus = storyCorpus(item);
  const focus = storyFocus(item);
  const ranked: Array<{ entry: CatalogEntry; confidence: number }> = [];

  for (const entry of [...extra, ...STORY_IMAGE_CATALOG]) {
    if (!isUnused(entry, used)) continue;
    if (isBlockedCatalogEntry(entry)) continue;
    const settings =
      item.settings?.length > 0
        ? item.settings
        : item.setting
          ? [item.setting]
          : [];
    const confidence = scoreEntry(corpus, focus, settings, entry, mode);
    if (confidence > threshold) {
      ranked.push({ entry, confidence });
    }
  }

  ranked.sort(
    (a, b) =>
      b.confidence - a.confidence || specificRank(b.entry) - specificRank(a.entry)
  );
  return diversifyTop(ranked, item.pmid + item.headline + mode);
}

/** Best strict-catalog score, including recycled generated photos. 0 when nothing hits. */
export function bestStrictImageConfidence(
  rec: StoryImageFields,
  extra: CatalogEntry[] = []
): number {
  return bestStrictImagePlan(rec, extra).score;
}

/**
 * Whether ingest should mint a new photo even if the library score is high:
 * generic stock, or a clinician portrait that gets reused on too many stories.
 */
const REUSE_STOCK_IDS = new Set(["white-coat"]);

export function bestStrictImagePlan(
  rec: StoryImageFields,
  extra: CatalogEntry[] = []
): { score: number; preferGenerate: boolean; id: string | null } {
  const corpus = storyCorpus(rec);
  const focus = storyFocus(rec);
  const settings =
    rec.settings?.length > 0
      ? rec.settings
      : rec.setting
        ? [rec.setting]
        : [];
  let best = 0;
  let bestId: string | null = null;
  let preferGenerate = false;
  for (const entry of [...extra, ...STORY_IMAGE_CATALOG]) {
    if (isBlockedCatalogEntry(entry)) continue;
    const confidence = scoreEntry(corpus, focus, settings, entry, "strict");
    if (confidence > best) {
      best = confidence;
      bestId = entry.id;
      preferGenerate =
        Boolean(entry.generic) || REUSE_STOCK_IDS.has(entry.id);
    }
  }
  return { score: best, preferGenerate, id: bestId };
}

/**
 * Last-resort photos are a clinician at work. An unlabeled medicine bottle
 * is not used to fill a blank.
 */
const SAFE_GENERIC_IDS = new Set([
  "local-ehr-technology",
  "local-interprofessional-team",
]);

function genericFallbackCandidates(
  item: StoryImageFields,
  used: UsageTracker
): Array<{ entry: CatalogEntry; confidence: number }> {
  const corpus = storyCorpus(item);
  const stewardshipCue =
    corpusHas(corpus, "antibiotic") ||
    corpusHas(corpus, "stewardship") ||
    corpusHas(corpus, "antimicrobial") ||
    corpusHas(corpus, "prescribing") ||
    Boolean(item.setting) || (item.settings?.length ?? 0) > 0;

  if (!stewardshipCue) return [];
  // Those fillers are people at work. A study set in a named country
  // should not get a guessed face when nothing else fits.
  if (storyNamesCountry(storyFocus(item))) return [];

  const out: Array<{ entry: CatalogEntry; confidence: number }> = [];
  for (const entry of STORY_IMAGE_CATALOG) {
    if (!SAFE_GENERIC_IDS.has(entry.id)) continue;
    if (!isUnused(entry, used)) continue;
    if (isBlockedCatalogEntry(entry)) continue;
    out.push({
      entry,
      confidence: IMAGE_MATCH_THRESHOLD_THEMATIC,
    });
  }
  return diversifyTop(out, item.pmid + "generic");
}

const urlHealthCache = new Map<string, boolean>();

/** Curated catalog hosts — skip remote HEAD/GET (client onError demotes). */
function isTrustedCatalogHost(url: string): boolean {
  if (url.startsWith("/")) return true;
  try {
    const host = new URL(url).hostname;
    return (
      host === "images.unsplash.com" ||
      host === "images.pexels.com" ||
      host === "upload.wikimedia.org" ||
      host.endsWith(".wikimedia.org") ||
      host.endsWith(".supabase.co")
    );
  } catch {
    return false;
  }
}

export async function isImageUrlReachable(url: string): Promise<boolean> {
  const cached = urlHealthCache.get(url);
  if (cached != null) return cached;

  // Local + curated CDN assets — no server-side probe (saves Fluid CPU).
  if (isTrustedCatalogHost(url)) {
    urlHealthCache.set(url, true);
    return true;
  }

  try {
    const head = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(4000),
    });
    if (head.ok) {
      urlHealthCache.set(url, true);
      return true;
    }
    if (head.status === 405 || head.status === 403) {
      const get = await fetch(url, {
        method: "GET",
        headers: { Range: "bytes=0-0" },
        redirect: "follow",
        signal: AbortSignal.timeout(4000),
      });
      const ok = get.ok || get.status === 206;
      urlHealthCache.set(url, ok);
      return ok;
    }
    urlHealthCache.set(url, false);
    return false;
  } catch {
    urlHealthCache.set(url, false);
    return false;
  }
}

async function firstReachableMatch(
  ranked: Array<{ entry: CatalogEntry; confidence: number }>,
  tier: StoryImageMatch["tier"],
  used: UsageTracker
): Promise<StoryImageMatch | null> {
  for (const { entry, confidence } of ranked) {
    if (!isUnused(entry, used)) continue;
    const ok = await isImageUrlReachable(entry.url);
    if (!ok) {
      console.warn(`[storyImages] broken image skipped: ${entry.id} ${entry.url}`);
      continue;
    }
    markUsed(entry, used);
    return {
      id: entry.id,
      url: entry.url,
      confidence,
      label: entry.label,
      tier,
      isGeneric: Boolean(entry.generic),
    };
  }
  return null;
}

export async function matchStoryImage(
  item: StoryImageFields,
  used: UsageTracker = { ids: new Set(), urls: new Set() },
  mode: ScoreMode = "strict",
  opts: { allowGenericFallback?: boolean; extra?: CatalogEntry[] } = {}
): Promise<StoryImageMatch | null> {
  const allowGeneric =
    opts.allowGenericFallback ??
    (mode === "thematic"
      ? STORY_IMAGE_POLICY.leadAllowGenericFallback
      : false);

  const threshold =
    mode === "strict" ? IMAGE_MATCH_THRESHOLD : IMAGE_MATCH_THRESHOLD_THEMATIC;
  const ranked = rankCandidates(item, used, mode, threshold, opts.extra ?? []);
  const matched = await firstReachableMatch(
    ranked,
    mode === "strict" ? "strict" : "thematic",
    used
  );
  if (matched) return matched;

  if (mode === "thematic" && allowGeneric) {
    // Prefer no image over an irrelevant organ/scene photo.
    return firstReachableMatch(
      genericFallbackCandidates(item, used),
      "thematic",
      used
    );
  }
  return null;
}

/**
 * Two-tier assignment with hard uniqueness on catalog id AND url.
 * Prefer null over a weak / irrelevant match.
 *
 * Top ~photoTopCount of the ranked list may get photos (lead included).
 * Remaining stories stay text-only. Tie-break is pmid-seeded (no date) so the
 * same article keeps the same image across time and tabs.
 */
function ownGeneratedMatch(row: StoredStoryImage): StoryImageMatch {
  return {
    id: `generated-${row.pmid}`,
    url: row.url,
    confidence: 1,
    label: row.label || "generated story photo",
    tier: "strict",
  };
}

export async function assignStoryImages(
  items: BriefItem[]
): Promise<Record<string, StoryImageMatch | null>> {
  const used: UsageTracker = { ids: new Set(), urls: new Set() };
  const out: Record<string, StoryImageMatch | null> = {};
  const policy = STORY_IMAGE_POLICY;
  const photoSlots = Math.max(
    1,
    Math.min(items.length, policy.photoTopCount)
  );

  let stored: StoredStoryImage[] = [];
  try {
    stored = await loadStoredStoryImages(getSupabaseServerClient());
  } catch (err) {
    console.warn(
      "[storyImages] library unavailable:",
      err instanceof Error ? err.message : err
    );
  }
  const ownByPmid = new Map(stored.map((row) => [row.pmid, row]));
  const recycled = stored
    .filter((row) => isRecyclableStoryImage(row.createdAt))
    .map(storedStoryImageToCatalog);

  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    out[item.pmid] = null;

    if (i >= photoSlots) continue;

    const own = ownByPmid.get(item.pmid);
    if (own && isUnused({ id: `generated-${own.pmid}`, url: own.url }, used)) {
      const match = ownGeneratedMatch(own);
      markUsed(match, used);
      out[item.pmid] = match;
      continue;
    }

    const isLead = i === 0;
    out[item.pmid] = await matchStoryImage(item, used, "strict", {
      extra: recycled,
    });
    if (out[item.pmid]) continue;

    if (isLead) {
      if (policy.leadAllowThematic) {
        out[item.pmid] = await matchStoryImage(item, used, "thematic", {
          allowGenericFallback: policy.leadAllowGenericFallback,
          extra: recycled,
        });
      }
      continue;
    }

    if (!policy.secondaryStrictOnly) {
      out[item.pmid] = await matchStoryImage(item, used, "thematic", {
        allowGenericFallback: policy.secondaryAllowGeneric,
        extra: recycled,
      });
    }
  }

  // Final safety: drop any accidental URL collisions (keep first).
  const seenUrls = new Set<string>();
  for (const item of items) {
    const match = out[item.pmid];
    if (!match) continue;
    if (seenUrls.has(match.url)) {
      console.warn(
        `[storyImages] duplicate url dropped for pmid ${item.pmid}: ${match.id}`
      );
      out[item.pmid] = null;
      continue;
    }
    seenUrls.add(match.url);
  }

  return out;
}
