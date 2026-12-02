const fs = require("fs");
const path = require("path");
const {
  parseBlogCategoriesDocument,
  resolveVisibleBlogCategories,
  loadCanonicalCategoryNames,
} = require("./blog-categories.js");

function assert(condition, name) {
  if (!condition) {
    throw new Error(`FAIL ${name}`);
  }

  console.log(`PASS ${name}`);
}

const CANONICAL = {
  schemaVersion: 1,
  categories: [
    { id: 1, name: "日々のこと" },
    { id: 3, name: "お仕事" },
    { id: 2, name: "イラスト" },
  ],
};

function namesFrom(document) {
  return parseBlogCategoriesDocument(document);
}

function filterPosts(posts, filter) {
  if (filter === "all") {
    return posts;
  }

  return posts.filter((post) => post.category === filter);
}

async function runOtsumamiBlogCategoryCases() {
  const parsed = namesFrom(CANONICAL);
  assert(parsed !== null && parsed.join("/") === "日々のこと/お仕事/イラスト", "K parse keeps JSON array order");
  assert(!("order" in CANONICAL.categories[0]), "document categories do not require order");

  const allUsed = ["日々のこと", "お仕事", "イラスト"];
  assert(
    resolveVisibleBlogCategories(parsed, allUsed).join("/") === "日々のこと/お仕事/イラスト",
    "A all used categories follow JSON order",
  );

  assert(
    resolveVisibleBlogCategories(parsed, ["日々のこと", "イラスト", "日々のこと"]).join("/") ===
      "日々のこと/イラスト",
    "B unused お仕事 is hidden",
  );

  assert(
    resolveVisibleBlogCategories(parsed, ["旧カテゴリー", "イラスト", "日々のこと"]).join("/") ===
      "日々のこと/イラスト/旧カテゴリー",
    "C unknown category is appended in first-seen order",
  );

  assert(
    resolveVisibleBlogCategories(null, ["旧カテゴリー", "イラスト", "日々のこと"]).join("/") ===
      "旧カテゴリー/イラスト/日々のこと",
    "D 404 fallback uses posts-index first-seen order",
  );

  assert(parseBlogCategoriesDocument({ schemaVersion: 2, categories: [] }) === null, "E invalid schema is rejected");
  assert(parseBlogCategoriesDocument({ schemaVersion: 1, categories: "nope" }) === null, "E invalid categories is rejected");
  assert(
    resolveVisibleBlogCategories(parseBlogCategoriesDocument("{not json"), ["イラスト"]).join("/") === "イラスト",
    "E invalid document falls back to first-seen",
  );

  assert(resolveVisibleBlogCategories(parsed, []).join("/") === "", "F no published posts means no category tabs");
  assert(resolveVisibleBlogCategories(parsed, ["", ""]).join("/") === "", "I empty category does not create 未分類");

  const posts = [
    { title: "a", category: "日々のこと" },
    { title: "b", category: "イラスト" },
    { title: "c", category: "日々のこと" },
  ];
  assert(filterPosts(posts, "イラスト").map((post) => post.title).join("/") === "b", "G filter shows matching posts");
  assert(filterPosts(posts, "all").length === 3, "H すべて shows every post");

  const reordered = namesFrom({
    schemaVersion: 1,
    categories: [
      { id: 2, name: "イラスト" },
      { id: 1, name: "日々のこと" },
      { id: 3, name: "お仕事" },
    ],
  });
  assert(
    resolveVisibleBlogCategories(reordered, ["日々のこと", "お仕事", "イラスト"]).join("/") ===
      "イラスト/日々のこと/お仕事",
    "K reordered JSON changes the public nav order",
  );

  const fetches = [];
  const missing = await loadCanonicalCategoryNames(async (url, init) => {
    fetches.push({ url: String(url), cache: init && init.cache });
    return { ok: false, status: 404, json: async () => ({}) };
  }, "https://otsumaminikki.com/blog.html");
  assert(missing === null, "D loader treats 404 as missing canonical list");
  assert(fetches[0].cache === "no-cache", "loader uses cache: no-cache");
  assert(fetches[0].url.includes("data/blog-categories.json"), "loader reads blog-categories.json");

  const loaded = await loadCanonicalCategoryNames(async () => {
    return { ok: true, status: 200, json: async () => CANONICAL };
  }, "https://otsumaminikki.com/blog.html");
  assert(loaded && loaded.join("/") === "日々のこと/お仕事/イラスト", "loader returns canonical names");

  const blogListJs = fs.readFileSync(path.join(__dirname, "blog-list.js"), "utf8");
  const indexHtml = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const blogHtml = fs.readFileSync(path.join(__dirname, "..", "blog.html"), "utf8");
  const styleCss = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  assert(!blogListJs.includes("-arrow"), "blog cards do not render a side arrow");
  assert(blogListJs.includes("link.href = post.href"), "blog cards stay linked to the detail page");
  assert(blogListJs.includes("attachPostThumb(link, post.imageSrc, options.classPrefix)"), "blog cards reuse imageSrc for list thumbnails");
  assert(!blogListJs.includes("eyecatch"), "blog cards do not use the old eyecatch markup");
  assert(!styleCss.includes("blog-entry-arrow") && !styleCss.includes("home-blog-entry-arrow"), "blog card arrow CSS is removed");
  assert(!styleCss.includes("blog-entry-eyecatch") && !styleCss.includes("home-blog-entry-eyecatch"), "blog list eyecatch CSS is removed");
  assert(styleCss.includes(".blog-entry-image {\n  display: block;\n  width: 100%;\n  height: 100%;\n  object-fit: contain;") && styleCss.includes(".home-blog-entry-image {\n  display: block;\n  width: 100%;\n  height: 100%;\n  object-fit: contain;"), "blog list thumbs keep the whole image with contain");
  assert(styleCss.includes(".blog-post-body img") && styleCss.includes(".blog-post-figure"), "blog detail body images keep their CSS");
  assert(styleCss.includes(".blog-post-body h2") && styleCss.includes("border-bottom: 1px solid rgba(200, 135, 74, 0.45)"), "blog detail h2 has a light orange underline");
  assert(styleCss.includes(".blog-post-body blockquote") && styleCss.includes("border-left: 3px solid var(--accent)"), "blog detail quotes have a left accent line");
  assert(
    /\/\* ブログ詳細（CMS生成）：元画像の縦横比を維持し、本文幅を超えない \*\/\s*\.blog-post-thumb,\s*\.blog-post-thumb\[hidden\] \{\s*display: none !important;/.test(styleCss),
    "blog detail header eyecatch is hidden by CSS",
  );
  assert(styleCss.includes(".work-detail__body h2 {\n  margin: 0 0 1rem;\n  font-family: \"Zen Maru Gothic\", sans-serif;\n  font-size: 0.95rem;"), "work detail heading CSS stays separate");
  const postsIndex = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "posts", "posts-index.json"), "utf8"));
  assert(Array.isArray(postsIndex) && postsIndex.length === 0, "live posts index stays empty");
  assert(indexHtml.includes('href="blog.html"'), "home more link stays blog.html");
  assert(indexHtml.includes(">もっと見る</a>"), "home more-link text stays");
  assert(!indexHtml.includes("もっと見る →"), "home more-link has no decorative arrow");
  assert(blogHtml.includes("blog-list.js?v=4") && indexHtml.includes("blog-list.js?v=4"), "blog-list cache query is updated");
  assert(indexHtml.includes("style.css?v=58"), "home CSS cache stays v58");
  assert(blogHtml.includes("style.css?v=58"), "blog CSS cache stays v58");

  console.log("otsumami blog category cases: all passed");
}

runOtsumamiBlogCategoryCases().catch((error) => {
  console.error(error);
  process.exit(1);
});
