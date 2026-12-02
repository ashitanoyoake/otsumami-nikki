const fs = require("fs");
const path = require("path");
const {
  parseWorksIndex,
  parsePostsIndex,
  normalizeWorkEntry,
  compareWorksNewestFirst,
  compareWorksOldestFirst,
  selectHomeWorks,
} = require("./cms-lists-common.js");

function assert(condition, name) {
  if (!condition) {
    throw new Error(`FAIL ${name}`);
  }

  console.log(`PASS ${name}`);
}

function slugs(works) {
  return works.map((work) => work.slug).join("/");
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
    { title: "④", slug: "four", publishDate: "2026-05-01" },
    { title: "③", slug: "three", publishDate: "2026-02-01" },
    { title: "②", slug: "two", publishDate: "2026-02-01" },
    { title: "①", slug: "one", publishDate: "2026-01-01" },
    { title: "下書き", slug: "hidden", status: "draft", publishDate: "2026-12-01" },
  ]);

  assert(slugs(sorted) === "four/two/three/one", "newest first, same-day uses later index first");
  assert(sorted.every((work) => work.slug !== "hidden"), "drafts are excluded from the sorted list");
  assert(slugs(selectHomeWorks(sorted, 3)) === "four/two/three", "home takes newest 3 newest-first");

  const one = parseWorksIndex([{ title: "①", slug: "one", publishDate: "2026-01-01" }]);
  assert(slugs(selectHomeWorks(one, 3)) === "one", "1 published work is shown on home");

  const two = parseWorksIndex([
    { title: "②", slug: "two", publishDate: "2026-02-01" },
    { title: "①", slug: "one", publishDate: "2026-01-01" },
  ]);
  assert(slugs(selectHomeWorks(two, 3)) === "two/one", "2 published works are newest-first on home");

  const three = parseWorksIndex([
    { title: "③", slug: "three", publishDate: "2026-03-01" },
    { title: "②", slug: "two", publishDate: "2026-02-01" },
    { title: "①", slug: "one", publishDate: "2026-01-01" },
  ]);
  assert(slugs(selectHomeWorks(three, 3)) === "three/two/one", "3 published works are newest-first on home");

  const five = parseWorksIndex([
    { title: "⑤", slug: "five", publishDate: "2026-05-01" },
    { title: "④", slug: "four", publishDate: "2026-04-01" },
    { title: "③", slug: "three", publishDate: "2026-03-01" },
    { title: "②", slug: "two", publishDate: "2026-02-01" },
    { title: "①", slug: "one", publishDate: "2026-01-01" },
  ]);
  assert(slugs(five) === "five/four/three/two/one", "list keeps all works newest-first after a new work");
  assert(slugs(selectHomeWorks(five, 3)) === "five/four/three", "home becomes ⑤④③ after ⑤ is added");

  const updated = parseWorksIndex([
    { title: "④改", slug: "four", publishDate: "2026-05-01", updatedAt: "2026-12-31T00:00:00.000Z" },
    { title: "③", slug: "three", publishDate: "2026-02-01", updatedAt: "2026-01-01T00:00:00.000Z" },
    { title: "②", slug: "two", publishDate: "2026-02-01", updatedAt: "2099-01-01T00:00:00.000Z" },
    { title: "①", slug: "one", publishDate: "2026-01-01", updatedAt: "2099-01-01T00:00:00.000Z" },
  ]);
  assert(slugs(updated) === "four/two/three/one", "updatedAt does not change list order");
  assert(slugs(selectHomeWorks(updated, 3)) === "four/two/three", "updatedAt does not change home order");

  const missingDate = parseWorksIndex([
    { title: "日付あり", slug: "dated", publishDate: "2026-02-01" },
    { title: "欠損", slug: "missing", publishDate: "" },
    { title: "不正", slug: "bad", publishDate: "not-a-date" },
  ]);
  assert(slugs(missingDate) === "dated/bad/missing", "invalid dates sort as oldest and stay stable by source index");
  assert(slugs(selectHomeWorks(missingDate, 3)) === "dated/bad/missing", "home still shows 3 including invalid dates when that is all");

  const datedWinsHome = parseWorksIndex([
    { title: "新", slug: "new", publishDate: "2026-05-01" },
    { title: "中", slug: "mid", publishDate: "2026-04-01" },
    { title: "古", slug: "old", publishDate: "2026-03-01" },
    { title: "欠損", slug: "missing" },
  ]);
  assert(slugs(selectHomeWorks(datedWinsHome, 3)) === "new/mid/old", "home latest 3 ignore missing dates when dated works exist");

  assert(selectHomeWorks([], 3).length === 0, "0 published works stay empty");
  assert(parseWorksIndex([]).length === 0, "empty index parses to empty list");

  const order = compareWorksOldestFirst({ publishDate: "2026-01-01", slug: "a" }, { publishDate: "2026-01-02", slug: "b" });
  assert(order < 0, "older date sorts first");
  assert(compareWorksNewestFirst({ publishDate: "2026-01-02", slug: "a" }, { publishDate: "2026-01-01", slug: "b" }) < 0, "newest-first helper still exists");
  const postsNewest = parsePostsIndex([
    { title: "先", slug: "earlier", publishDate: "2026-11-30", excerpt: "b" },
    { title: "後", slug: "later", publishDate: "2026-12-01", excerpt: "a" },
    { title: "同日B", slug: "same-b", publishDate: "2026-12-01", excerpt: "c" },
  ]);
  assert(postsNewest.map((post) => post.slug).join("/") === "later/same-b/earlier", "blog list is newest-first and same-day keeps JSON order");

  const commonJs = fs.readFileSync(path.join(__dirname, "cms-lists-common.js"), "utf8");
  assert(!commonJs.includes(".updatedAt") && !commonJs.includes('["updatedAt"]'), "sort code does not read updatedAt");

  const live = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "works", "works-index.json"), "utf8"));
  const liveSorted = parseWorksIndex(live);
  assert(liveSorted.length === 0, "live works index stays empty");

  const posts = parsePostsIndex([
    { title: "後", slug: "later", publishDate: "2026-12-01", excerpt: "a" },
    { title: "先", slug: "earlier", publishDate: "2026-11-30", excerpt: "b" },
  ]);
  assert(posts.map((post) => post.slug).join("/") === "later/earlier", "blog index is newest-first");

  const withThumb = parsePostsIndex([
    {
      title: "サムネあり",
      slug: "with-thumb",
      publishDate: "2026-12-01",
      thumbnail: "images/posts/thumb.jpg",
    },
  ]);
  assert(withThumb[0].imageSrc === "images/posts/thumb.jpg", "posts-index thumbnail becomes imageSrc");

  const rejectedThumb = parsePostsIndex([
    {
      title: "外部画像",
      slug: "remote-thumb",
      publishDate: "2026-12-01",
      thumbnail: "https://example.com/thumb.jpg",
    },
  ]);
  assert(rejectedThumb[0].imageSrc === null, "remote thumbnail URLs stay unused");

  const missingThumb = parsePostsIndex([
    { title: "画像なし", slug: "no-thumb", publishDate: "2026-12-01" },
  ]);
  assert(missingThumb[0].imageSrc === null, "missing thumbnail stays null");

  console.log("otsumami cms lists common cases: all passed");
}

runCmsListsCommonCases();
