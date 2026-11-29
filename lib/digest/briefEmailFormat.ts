import type { BriefItem } from "@/lib/brief/items";
import { briefPalette } from "@/components/brief/briefTheme";
import { mailtoShareHref } from "@/lib/brief/shareAttribution";
import type { NewsItem } from "@/lib/news/types";
import { newsSourceLabel } from "@/lib/news/labels";
import { getMeaningfulNewsSummary } from "@/lib/news/summaryClean";
import type { BriefAnnouncement } from "@/lib/digest/announcements";
import { formatJournalTitle } from "@/lib/brief/formatJournal";
import { dedupeNewsStories } from "@/lib/news/dedupe";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Peel sentence punctuation off a matched address so it stays outside the link. */
function splitTrailingPunctuation(raw: string): { url: string; trail: string } {
  let url = raw;
  let trail = "";
  while (url.length > 0 && /[.,;:!?]$/.test(url)) {
    trail = url.slice(-1) + trail;
    url = url.slice(0, -1);
  }
  while (
    url.endsWith(")") &&
    (url.match(/\(/g)?.length ?? 0) < (url.match(/\)/g)?.length ?? 0)
  ) {
    trail = ")" + trail;
    url = url.slice(0, -1);
  }
  return { url, trail };
}

/**
 * Escape announcement text, then turn http(s), mailto, and www addresses
 * into clickable links. Other markup stays text.
 */
export function linkifyAnnouncementText(text: string, linkColor: string): string {
  const pattern = /(?:https?:\/\/|mailto:|www\.)[^\s<>"']+/gi;
  let html = "";
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    html += escapeHtml(text.slice(cursor, index));
    const { url, trail } = splitTrailingPunctuation(match[0]);
    const href = /^www\./i.test(url) ? `https://${url}` : url;
    if (!/^(https?:\/\/|mailto:)/i.test(href) || url.length < 8) {
      html += escapeHtml(match[0]);
    } else {
      html += `<a class="sb-link" href="${escapeHtml(href)}" style="color:${linkColor};text-decoration:underline">${escapeHtml(url)}</a>${escapeHtml(trail)}`;
    }
    cursor = index + match[0].length;
  }
  html += escapeHtml(text.slice(cursor));
  return html;
}

function formatDateLabel(iso: string | null): string {
  if (!iso?.trim()) return "";
  const d = new Date(iso.includes("T") ? iso : `${iso.trim()}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function pluralCount(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** Remote images only. A non-https address is dropped. */
function safeImageUrl(url: string | null | undefined): string | null {
  const raw = url?.trim() ?? "";
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const SERIF = "Georgia,'Iowan Old Style','Palatino Linotype',Palatino,serif";
const SANS = "system-ui,-apple-system,'Segoe UI',sans-serif";

function storyActionsMarkup(
  item: BriefItem,
  steel: string,
  olive: string,
  articleUrl: string,
  saveUrl: string
): string {
  const read = escapeHtml(item.pubmedUrl);
  const email = escapeHtml(
    mailtoShareHref({
      headline: item.headline,
      bottomLine: item.bottomLine,
      pubmedUrl: item.pubmedUrl,
    })
  );
  const link = `color:${steel};text-decoration:none;font-weight:600`;
  const sep = `<span class="sb-muted" style="color:${olive}">&nbsp;&middot;&nbsp;</span>`;
  const externalLabel = /pubmed\.ncbi\.nlm\.nih\.gov/i.test(item.pubmedUrl)
    ? "View on Pubmed"
    : "Read article";

  return `
        <p style="margin:18px 0 0;font-size:14px;line-height:1.5;font-family:${SANS}">
          <a class="sb-link" href="${escapeHtml(articleUrl)}" style="${link}">Read on Brief</a>${sep}<a class="sb-link" href="${escapeHtml(saveUrl)}" style="${link}">Save</a>${sep}<a class="sb-link" href="${read}" style="${link}">${externalLabel}</a>${sep}<a class="sb-link" href="${email}" style="${link}">Email</a>
        </p>`;
}

/** Word/Outlook ignores display:none on images, so never send it a second logo. */
function logoMarkup(
  plum: string,
  logoUrl?: string,
  logoLightUrl?: string,
  onDark = false
): string {
  if (!logoUrl) {
    return `<p class="sb-ink" style="margin:0 0 8px;font-family:${SERIF};font-size:22px;font-weight:600;color:${plum};letter-spacing:-0.02em;text-align:center">The Stewardship Brief</p>`;
  }

  const lightWordmark = escapeHtml(onDark && logoLightUrl ? logoLightUrl : logoUrl);
  const outlook = `<img src="${lightWordmark}" alt="The Stewardship Brief" width="280" style="display:block;width:280px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;" />`;

  if (!logoLightUrl || onDark) {
    return `<div style="text-align:center">${outlook}</div>`;
  }

  const lightSrc = lightWordmark;
  const darkSrc = escapeHtml(logoLightUrl);

  return `
<!--[if mso]>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td align="center" style="padding:0 0 12px 0;">
${outlook}
</td></tr></table>
<![endif]-->
<!--[if !mso]><!-->
<img class="sb-logo-light" src="${lightSrc}" alt="The Stewardship Brief" width="280" style="display:block;width:280px;max-width:100%;height:auto;margin:0 auto 12px;border:0;outline:none;" />
<img class="sb-logo-dark" src="${darkSrc}" alt="The Stewardship Brief" width="280" style="display:none;width:0;height:0;max-height:0;overflow:hidden;margin:0;border:0;mso-hide:all;" />
<!--<![endif]-->`;
}

/** Dark-mode colors. Light mode stays on the inline brand colors. */
const DARK = {
  bg: "#1C0B19",
  ink: "#F6F4EF",
  muted: "#D4CFC3",
  link: "#9ED4E3",
  rule: "#6A5964",
  strong: "#F6F4EF",
  panel: "#2A1824",
  kicker: "#FFB3AC",
} as const;

function colorSchemeCss(): string {
  const pairs: [string, string][] = [
    [".sb-bg", `background-color:${DARK.bg} !important`],
    [".sb-ink, .sb-ink a", `color:${DARK.ink} !important`],
    [".sb-muted, .sb-muted a", `color:${DARK.muted} !important`],
    ["a.sb-link, .sb-link", `color:${DARK.link} !important`],
    [".sb-rule", `border-color:${DARK.rule} !important`],
    [".sb-rule-strong", `border-color:${DARK.strong} !important`],
    [".sb-panel", `background-color:${DARK.panel} !important;border-color:${DARK.rule} !important`],
    [".sb-panel-accent", `border-left-color:${DARK.link} !important`],
    [".sb-kicker", `color:${DARK.kicker} !important`],
    [
      ".sb-logo-light",
      "display:none !important;max-height:0 !important;overflow:hidden !important",
    ],
    [
      ".sb-logo-dark",
      "display:block !important;width:280px !important;max-width:100% !important;height:auto !important;max-height:none !important;overflow:visible !important;margin:0 auto 12px !important",
    ],
  ];

  const paint = (wrap: (selector: string) => string) =>
    pairs
      .map(([selector, body]) => {
        const scoped = selector
          .split(",")
          .map((part) => wrap(part.trim()))
          .join(", ");
        return `${scoped} { ${body}; }`;
      })
      .join("\n");

  return `<style>
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
${paint((selector) => `html:not(.sb-force-light) ${selector}`)}
}
${paint((selector) => `html.sb-force-dark ${selector}`)}
${paint((selector) => `[data-ogsc] ${selector}`)}
${paint((selector) => `[data-ogsb] ${selector}`)}
</style>`;
}

function visualAbstractMarkup(
  articleUrl: string,
  imageUrl: string,
  hairline: string,
  kicker: string
): string {
  const src = escapeHtml(imageUrl);
  const href = escapeHtml(articleUrl);
  return `
        <p class="sb-kicker" style="margin:20px 0 8px;font-family:${SANS};font-size:11px;line-height:1.3;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${kicker}">Visual abstract</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td class="sb-rule" style="border:1px solid ${hairline};">
              <a href="${href}" style="text-decoration:none">
                <img class="sb-photo" src="${src}" alt="Visual abstract" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0;outline:none;text-decoration:none;" />
              </a>
            </td>
          </tr>
        </table>`;
}

export function buildBriefDigestEmail(options: {
  items: BriefItem[];
  briefUrl: string;
  dateLabel: string;
  logoUrl?: string;
  /** Inverted (light) logo for dark-mode email clients. */
  logoLightUrl?: string;
  /** Per-recipient signed unsubscribe link. */
  unsubscribeUrl?: string;
  /** Optional resolver for 1-click signed save link for each article. */
  saveUrlForPmid?: (pmid: string) => string;
  /** Optional "In the News" items for this brief. */
  newsItems?: NewsItem[];
  /** Optional announcement banner for this brief. */
  announcement?: BriefAnnouncement | null;
  /**
   * Already-saved visual abstract for this email's first story.
   * Shown once, under that story's bottom line. Never generated here.
   */
  leadVisualAbstractUrl?: string | null;
  /** Preview only. Real sends follow the reader's light or dark setting. */
  forceColorScheme?: "light" | "dark";
}): { subject: string; html: string; text: string } {
  const {
    items,
    briefUrl,
    dateLabel,
    logoUrl,
    logoLightUrl,
    unsubscribeUrl,
    saveUrlForPmid,
    newsItems = [],
    announcement,
    leadVisualAbstractUrl,
    forceColorScheme,
  } = options;
  const uniqueNewsItems = dedupeNewsStories(newsItems);
  const { plum, olive, steel, paper, paperWarm, hairline } = briefPalette;
  const leadImageUrl = safeImageUrl(leadVisualAbstractUrl);
  const onDark = forceColorScheme === "dark";
  const bg = onDark ? DARK.bg : paper;
  const ink = onDark ? DARK.ink : plum;
  const muted = onDark ? DARK.muted : olive;
  const link = onDark ? DARK.link : steel;
  const rule = onDark ? DARK.rule : hairline;
  const strong = onDark ? DARK.strong : plum;
  const panel = onDark ? DARK.panel : paperWarm;
  const kicker = onDark ? DARK.kicker : steel;
  const htmlClass =
    forceColorScheme === "dark"
      ? "sb-force-dark"
      : forceColorScheme === "light"
        ? "sb-force-light"
        : "";
  const colorScheme = onDark ? "dark" : forceColorScheme === "light" ? "light" : "light dark";

  const subject =
    items.length > 0
      ? `${pluralCount(items.length, "headline", "headlines")} · ${dateLabel}`
      : dateLabel;

  // Prefer brand-domain links in the body (inbox filters penalize mostly-off-domain URLs).
  const briefBase = briefUrl.replace(/\/$/, "");
  const briefHost = briefBase.replace(/^https?:\/\//i, "");

  const textParts = [
    "THE STEWARDSHIP BRIEF",
    dateLabel,
    "",
    `Read online: ${briefUrl}`,
    "",
  ];

  if (items.length === 0) {
    textParts.push(
      "No new high-priority studies in this brief.",
      "The daily email brief is only dispatched when 2 or more articles are ready for inclusion.",
      ""
    );
  }

  const inner: string[] = [
    `<tr><td class="sb-rule-strong" align="center" style="padding:4px 8px 18px;border-bottom:3px solid ${strong}">`,
    logoMarkup(ink, logoUrl, logoLightUrl, onDark),
    `<p class="sb-muted" style="margin:4px 0 0;font-family:${SANS};font-size:13px;letter-spacing:0.04em;color:${muted}">${escapeHtml(dateLabel)}</p>`,
    `</td></tr>`,
    `<tr><td class="sb-rule-strong" style="height:5px;line-height:5px;font-size:0;border-bottom:1px solid ${strong}">&nbsp;</td></tr>`,
    `<tr><td style="padding:22px 20px 8px;font-family:${SANS};font-size:15px;line-height:1.5">`,
    `<a class="sb-link" href="${escapeHtml(briefUrl)}" style="color:${link};text-decoration:none;font-weight:600">Open today's brief on ${escapeHtml(briefHost)} &rarr;</a>`,
    `</td></tr>`,
  ];

  if (items.length === 0) {
    inner.push(
      `<tr><td class="sb-panel sb-ink" style="padding:22px 20px;font-family:${SANS};font-size:15px;line-height:1.6;color:${ink};background:${panel};border:1px solid ${rule};text-align:center">
        <p class="sb-ink" style="margin:0 0 6px;font-family:${SERIF};font-size:18px;line-height:1.35;font-weight:600;color:${ink}">A quiet stretch in the stewardship literature.</p>
        <p class="sb-muted" style="margin:0;font-size:13px;line-height:1.55;color:${muted}">The daily email brief is paused until 2 or more new articles meet inclusion criteria. Queued news and announcements will be delivered on the next active brief.</p>
      </td></tr>`
    );
  }

  items.forEach((item, index) => {
    const meta = formatDateLabel(item.date);
    const rawJournal = item.journal?.trim() ?? "";
    const journal = rawJournal ? formatJournalTitle(rawJournal) : "";
    const articleUrl = `${briefBase}/article/${item.pmid}`;
    const saveUrl = saveUrlForPmid
      ? saveUrlForPmid(item.pmid)
      : `${articleUrl}?save=1`;
    const isLead = index === 0;
    const headlineSize = isLead ? 26 : 21;
    const showImage = isLead && leadImageUrl;

    textParts.push(
      meta,
      item.headline,
      journal,
      item.bottomLine ?? "",
      ...(showImage ? [`Visual abstract: ${leadImageUrl}`] : []),
      `Read on Brief: ${articleUrl}`,
      `Save: ${saveUrl}`,
      /pubmed\.ncbi\.nlm\.nih\.gov/i.test(item.pubmedUrl)
        ? `View on Pubmed: ${item.pubmedUrl}`
        : `Read article: ${item.pubmedUrl}`,
      ""
    );

    inner.push(`
      <tr>
        <td class="sb-rule sb-ink" style="padding:${isLead ? 28 : 26}px 20px 32px;border-bottom:1px solid ${rule};font-family:${SANS}">
        ${
          meta
            ? `<p class="sb-muted" style="margin:0 0 8px;font-size:12px;line-height:1.3;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:${muted}">${escapeHtml(meta)}</p>`
            : ""
        }
        <h2 class="sb-ink" style="margin:0${journal ? "" : " 0 12px"};font-family:${SERIF};font-size:${headlineSize}px;line-height:1.28;font-weight:600">
          <a class="sb-ink" href="${escapeHtml(articleUrl)}" style="color:${ink};text-decoration:none">${escapeHtml(item.headline)}</a>
        </h2>
        ${
          journal
            ? `<p class="sb-muted" style="margin:8px 0 0;font-size:14px;line-height:1.4;font-weight:400;color:${muted}">${escapeHtml(journal)}</p>`
            : ""
        }
        ${
          item.bottomLine
            ? `<p class="sb-ink" style="margin:14px 0 0;font-family:${SANS};font-size:${isLead ? 17 : 16}px;line-height:1.65;color:${ink}">${escapeHtml(item.bottomLine)}</p>`
            : ""
        }
        ${showImage ? visualAbstractMarkup(articleUrl, leadImageUrl, rule, kicker) : ""}
        ${storyActionsMarkup(item, link, muted, articleUrl, saveUrl)}
        </td>
      </tr>
    `);
  });

  if (uniqueNewsItems.length > 0) {
    textParts.push(
      "",
      "--- IN THE NEWS ---",
      "Recent antimicrobial stewardship headlines:"
    );

    inner.push(`
      <tr>
        <td class="sb-rule-strong" style="padding:32px 20px 8px;border-top:3px solid ${strong};font-family:${SANS}">
          <p class="sb-kicker" style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${kicker}">
            In the news
          </p>
          <p class="sb-ink" style="margin:0;font-family:${SERIF};font-size:22px;line-height:1.3;font-weight:600;color:${ink}">
            Recent stewardship headlines
          </p>
        </td>
      </tr>
    `);

    for (const news of uniqueNewsItems) {
      const source = newsSourceLabel(news.sourceId);
      const dateStr = formatDateLabel(news.publishedAt ?? news.createdAt);
      const cleanSummary = getMeaningfulNewsSummary(news.title, news.summary);

      textParts.push(
        `${source}${dateStr ? ` (${dateStr})` : ""}: ${news.title}`,
        news.url,
        ...(cleanSummary ? [cleanSummary] : []),
        ""
      );

      inner.push(`
        <tr>
          <td class="sb-rule sb-ink" style="padding:16px 20px 22px;border-bottom:1px solid ${rule};font-family:${SANS}">
            <p class="sb-muted" style="margin:0 0 6px;font-size:12px;color:${muted};font-weight:600;text-transform:uppercase;letter-spacing:0.08em">
              ${escapeHtml(source)}${dateStr ? ` &middot; ${escapeHtml(dateStr)}` : ""}
            </p>
            <h3 class="sb-ink" style="margin:0 0 8px;font-family:${SERIF};font-size:18px;line-height:1.35;font-weight:600">
              <a class="sb-ink" href="${escapeHtml(news.url)}" style="color:${ink};text-decoration:none">${escapeHtml(news.title)}</a>
            </h3>
            ${cleanSummary ? `<p class="sb-ink" style="margin:0 0 10px;font-size:15px;line-height:1.6;color:${ink}">${escapeHtml(cleanSummary)}</p>` : ""}
            <p style="margin:0;font-size:14px">
              <a class="sb-link" href="${escapeHtml(news.url)}" style="color:${link};text-decoration:none;font-weight:600">Read story &rarr;</a>
            </p>
          </td>
        </tr>
      `);
    }
  }

  if (announcement && (announcement.title.trim() || announcement.body.trim())) {
    textParts.push(
      "",
      "--- ANNOUNCEMENT ---",
      announcement.title ? announcement.title : "",
      announcement.body,
      ""
    );

    inner.push(`
      <tr>
        <td style="padding:28px 20px 8px;">
          <table class="sb-panel sb-panel-accent" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${panel}" style="background:${panel};border:1px solid ${rule};border-left:4px solid ${link};">
            <tr>
              <td class="sb-ink" style="padding:18px 20px;font-family:${SANS}">
                <p class="sb-kicker" style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${kicker}">
                  Announcement
                </p>
                ${
                  announcement.title.trim()
                    ? `<h3 class="sb-ink" style="margin:0 0 8px;font-family:${SERIF};font-size:18px;line-height:1.35;font-weight:600;color:${ink}">${linkifyAnnouncementText(announcement.title.trim(), link)}</h3>`
                    : ""
                }
                <div class="sb-ink" style="font-family:${SANS};font-size:15px;line-height:1.6;color:${ink};white-space:pre-wrap">${linkifyAnnouncementText(announcement.body.trim(), link)}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    `);
  }

  inner.push(
    `<tr><td style="padding:32px 20px 0">
      <table class="sb-panel" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${panel}" style="background:${panel};border:1px solid ${rule};">
        <tr>
          <td align="center" style="padding:18px 16px;font-family:${SANS};font-size:15px;font-weight:600">
            <a class="sb-link" href="${escapeHtml(briefUrl)}" style="color:${link};text-decoration:none">View full brief on ${escapeHtml(briefHost)} &rarr;</a>
          </td>
        </tr>
      </table>
    </td></tr>`,
    `<tr><td class="sb-muted" align="center" style="padding:28px 12px 0;font-family:${SANS};font-size:12px;color:${muted};line-height:1.6">
      The Stewardship Brief<br />
      Daily antimicrobial stewardship digest<br />
      You receive this because you subscribed at ${escapeHtml(briefHost)}.
    </td></tr>`
  );

  if (unsubscribeUrl) {
    textParts.push(
      "",
      "You subscribed at " + briefHost + ".",
      `Unsubscribe: ${unsubscribeUrl}`
    );
    inner.push(
      `<tr><td class="sb-muted" align="center" style="padding:14px 12px 0;font-family:${SANS};font-size:12px;color:${muted};line-height:1.5">
        <a class="sb-muted" href="${escapeHtml(unsubscribeUrl)}" style="color:${muted};text-decoration:underline">Unsubscribe</a>
        from these emails
      </td></tr>`
    );
  }

  const html = `<!DOCTYPE html>
<html lang="en"${htmlClass ? ` class="${htmlClass}"` : ""}>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<meta name="color-scheme" content="${colorScheme}" />
<meta name="supported-color-schemes" content="${colorScheme}" />
${colorSchemeCss()}
</head>
<body class="sb-bg sb-ink" bgcolor="${bg}" style="margin:0;padding:0;background:${bg};color:${ink};">
  <table class="sb-bg" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bg}" style="background:${bg};">
    <tr>
      <td class="sb-bg" align="center" bgcolor="${bg}" style="padding:28px 16px;background:${bg};">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
          ${inner.join("")}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    subject,
    html,
    text: textParts.filter(Boolean).join("\n"),
  };
}

/** Fix legacy pluralization bug: "study" + "ies" → "studyies". */
export function pluralizeStudies(count: number): string {
  return pluralCount(count, "study", "studies");
}
