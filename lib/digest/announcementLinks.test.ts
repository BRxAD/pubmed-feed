import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBriefDigestEmail } from "./briefEmailFormat";

describe("announcement links", () => {
  it("turns web addresses into clickable links and leaves other text plain", () => {
    const built = buildBriefDigestEmail({
      items: [],
      briefUrl: "https://www.stewardshipbrief.com",
      dateLabel: "Wednesday, November 25, 2026",
      announcement: {
        title: "Register at www.example.com",
        body: "Details at https://example.com/week. See <script> and a note.",
        active: true,
      },
    });

    assert.match(
      built.html,
      /<a [^>]*href="https:\/\/www\.example\.com"[^>]*>www\.example\.com<\/a>/
    );
    assert.match(
      built.html,
      /<a [^>]*href="https:\/\/example\.com\/week"[^>]*>https:\/\/example\.com\/week<\/a>\./
    );
    assert.match(built.html, /&lt;script&gt;/);
    assert.equal(built.html.includes("<script>"), false);
    assert.equal(built.html.includes("amr-aware-canada.jpg"), false);
  });
});
