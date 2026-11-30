const { parseWorksIndex, normalizeWorkEntry, compareWorksNewestFirst } = require("./cms-lists-common.js");

function assert(condition, name) {
  if (!condition) {
    throw new Error(`FAIL ${name}`);
  }

  console.log(`PASS ${name}`);
}

function runCmsListsCommonCases() {
  const published = normalizeWorkEntry({
    title: "公開",
    slug: "public-work",
    status: "published",
    publishDate: "2026-01-02",
    featuredImage: "images/works/public.png",
  });
  assert(published && published.href === "/works/public-work.html", "published work is kept");
  assert(published.imageSrc === "images/works/public.png", "featuredImage becomes imageSrc");
  assert(published.publishDate === "2026-01-02", "publishDate is kept for sorting");

  assert(normalizeWorkEntry({ title: "下書き", slug: "draft-work", status: "draft" }) === null, "drafts are hidden");
  assert(normalizeWorkEntry({ title: "ゴミ箱", slug: "trash-work", status: "trash" }) === null, "trashed works are hidden");
  assert(
    normalizeWorkEntry({ title: "非公開フラグ", slug: "flagged", published: false }) === null,
    "published:false is hidden",
  );
  assert(normalizeWorkEntry({ title: "画像なし", slug: "no-image" }).imageSrc === null, "missing image stays null");

  const sorted = parseWorksIndex([
    { title: "古い", slug: "old", publishDate: "2025-01-01" },
    { title: "新しい", slug: "new", publishDate: "2026-05-01" },
    { title: "同じ日B", slug: "same-b", publishDate: "2026-02-01" },
    { title: "同じ日A", slug: "same-a", publishDate: "2026-02-01" },
    { title: "下書き", slug: "hidden", status: "draft", publishDate: "2026-12-01" },
  ]);

  assert(sorted.map((work) => work.slug).join("/") === "new/same-a/same-b/old", "newest first, slug tie-break");
  assert(sorted.every((work) => work.slug !== "hidden"), "drafts are excluded from the sorted list");

  const order = compareWorksNewestFirst({ publishDate: "2026-01-02", slug: "a" }, { publishDate: "2026-01-01", slug: "b" });
  assert(order < 0, "newer date sorts first");

  console.log("otsumami cms lists common cases: all passed");
}

runCmsListsCommonCases();
