import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BriefItem } from "@/lib/brief/items";
import { buildBriefDigestEmail } from "./briefEmailFormat";

function story(partial: {
  pmid: string;
  headline: string;
  bottomLine: string;
  journal?: string;
}): BriefItem {
  return {
    pmid: partial.pmid,
    headline: partial.headline,
    bottomLine: partial.bottomLine,
    journal: partial.journal ?? "Clinical Infectious Diseases",
    date: "2026-11-20",
    pubmedUrl: `https://pubmed.ncbi.nlm.nih.gov/${partial.pmid}/`,
  } as BriefItem;
}

const lead = story({
  pmid: "111",
  headline: "Shorter therapy matched longer courses",
  bottomLine: "In this randomized trial, seven days of therapy had similar cure rates to fourteen days.",
});

const follow = story({
  pmid: "222",
  headline: "Second headline about prophylaxis",
  bottomLine: "In this cohort, prophylaxis use was lower after the new order set.",
});

describe("brief email layout", () => {
  it("places one saved visual abstract under the lead bottom line", () => {
    const image = "https://files.example/visual-abstracts/111.png";
    const built = buildBriefDigestEmail({
      items: [lead, follow],
      briefUrl: "https://www.stewardshipbrief.com",
      dateLabel: "Sunday, November 29, 2026",
      leadVisualAbstractUrl: image,
    });

    const bottomAt = built.html.indexOf(lead.bottomLine!);
    const imageAt = built.html.indexOf(image);
    const secondAt = built.html.indexOf(follow.headline);
    assert.ok(bottomAt > 0);
    assert.ok(imageAt > bottomAt);
    assert.ok(secondAt > imageAt);
    assert.equal(built.html.split(image).length - 1, 1);
    assert.match(built.html, /alt="Visual abstract"/);
    assert.match(built.text, /Visual abstract: https:\/\/files\.example\/visual-abstracts\/111\.png/);
    assert.equal(built.text.split("Visual abstract:").length - 1, 1);
  });

  it("omits the picture when the lead has none, and rejects a non-https address", () => {
    const missing = buildBriefDigestEmail({
      items: [lead],
      briefUrl: "https://www.stewardshipbrief.com",
      dateLabel: "Sunday, November 29, 2026",
    });
    assert.equal(missing.html.includes("Visual abstract"), false);

    const unsafe = buildBriefDigestEmail({
      items: [lead],
      briefUrl: "https://www.stewardshipbrief.com",
      dateLabel: "Sunday, November 29, 2026",
      leadVisualAbstractUrl: "http://files.example/plain.png",
    });
    assert.equal(unsafe.html.includes("plain.png"), false);
    assert.equal(unsafe.html.includes("<img"), false);
  });

  it("designs both light paper and dark plum", () => {
    const built = buildBriefDigestEmail({
      items: [lead],
      briefUrl: "https://www.stewardshipbrief.com",
      dateLabel: "Sunday, November 29, 2026",
      logoUrl: "https://www.stewardshipbrief.com/stewardship-brief-logo.png",
      logoLightUrl: "https://www.stewardshipbrief.com/stewardship-brief-logo-light.png",
    });

    assert.match(built.html, /name="color-scheme" content="light dark"/);
    assert.match(built.html, /@media \(prefers-color-scheme: dark\)/);
    assert.match(built.html, /background:#F6F4EF/);
    assert.match(built.html, /#1C0B19 !important/);
    assert.match(built.html, /#F6F4EF !important/);
    assert.equal(/<html[^>]*sb-force-dark/.test(built.html), false);
    assert.equal(/<html[^>]*sb-force-light/.test(built.html), false);

    const dark = buildBriefDigestEmail({
      items: [lead],
      briefUrl: "https://www.stewardshipbrief.com",
      dateLabel: "Sunday, November 29, 2026",
      forceColorScheme: "dark",
    });
    assert.match(dark.html, /class="sb-force-dark"/);
    assert.match(dark.html, /bgcolor="#1C0B19"/);
    assert.match(dark.html, /color:#F6F4EF/);
    assert.equal(dark.html.includes("background:#F6F4EF"), false);
    assert.equal(dark.html.includes("Bottom line"), false);
    assert.equal(dark.html.includes("sb-accent"), false);
    assert.match(dark.html, />Shorter therapy matched longer courses</);
  });
});
