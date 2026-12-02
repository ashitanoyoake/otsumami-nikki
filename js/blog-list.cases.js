const fs = require("fs");
const path = require("path");

function assert(condition, name) {
  if (!condition) {
    throw new Error(`FAIL ${name}`);
  }

  console.log(`PASS ${name}`);
}

function runOtsumamiBlogListCases() {
  const blogListJs = fs.readFileSync(path.join(__dirname, "blog-list.js"), "utf8");
  const styleCss = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  const indexHtml = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const blogHtml = fs.readFileSync(path.join(__dirname, "..", "blog.html"), "utf8");
  const instagramHtml = fs.readFileSync(path.join(__dirname, "..", "instagram.html"), "utf8");
  const worksHtml = fs.readFileSync(path.join(__dirname, "..", "works.html"), "utf8");
  const postsIndex = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "posts", "posts-index.json"), "utf8"));

  assert(blogListJs.includes("function createPostArticle(post, options)"), "home and dedicated page share one card renderer");
  assert(blogListJs.includes("const HOME_LIMIT = 3"), "home blog limit stays 3");
  assert(blogListJs.includes("posts.slice(0, HOME_LIMIT)"), "home still takes the newest 3");
  assert(blogListJs.includes("attachPostThumb(link, post.imageSrc, options.classPrefix)"), "list thumbs come from imageSrc");
  assert(blogListJs.includes("if (!imageSrc) {\n      return;"), "posts without imageSrc do not get a thumb frame");
  assert(blogListJs.includes("figure.remove();"), "failed images drop the thumb frame");
  assert(!blogListJs.includes("画像なし"), "blog lists do not keep an empty image placeholder");
  assert(blogListJs.includes("link.href = post.href"), "cards still link to the detail page");
  assert(styleCss.includes("object-fit: contain"), "thumbnails use object-fit contain");
  assert(styleCss.includes(".blog-entry-thumb {\n  flex: 0 0 auto;\n  width: 6rem;\n  height: 6rem;"), "dedicated list thumbs are square");
  assert(styleCss.includes(".home-blog-entry-thumb {\n  flex: 0 0 auto;\n  width: 5.5rem;\n  height: 5.5rem;"), "home thumbs are square");
  assert(
    /@media \(max-width: 768px\) \{[\s\S]*\.blog-entry-thumb \{\s*width: 4\.5rem;\s*height: 4\.5rem;/.test(styleCss),
    "small screens keep a smaller square thumb so text stays readable",
  );
  assert(indexHtml.includes("blog-list.js?v=4") && blogHtml.includes("blog-list.js?v=4"), "blog-list cache is v=4");
  assert(indexHtml.includes("style.css?v=58") && blogHtml.includes("style.css?v=58"), "site CSS cache is v=58");
  assert(
    styleCss.includes(".page-header:has(.instagram-account-link),\n.page-header:has(+ [data-blog-list-root]) {\n  margin-bottom: calc(2.8rem - 20px);\n}"),
    "blog header-to-category gap shares the 絵日記 rule",
  );
  assert(
    styleCss.includes(".instagram-category-link,\n.blog-category-link {\n  display: inline-block;\n  padding: 0.18rem 0.8rem;")
      && styleCss.includes(".instagram-category-list,\n.blog-category-list {\n  display: flex;\n  flex-wrap: wrap;\n  justify-content: center;"),
    "blog category chips reuse the 絵日記 stitch buttons",
  );
  assert(!styleCss.includes(".blog-category-link.is-current {\n  border-bottom-color: var(--accent);\n}"), "blog category tabs no longer use an underline");
  assert(blogHtml.includes("instagram-classifications.js?v=7"), "blog page reuses archive pagination helpers");
  assert(blogListJs.includes("BLOG_PAGE_SIZE"), "blog archive uses a 10-item page size");
  assert(blogListJs.includes("renderArchivePagination"), "blog pagination reuses the 絵日記 renderer");
  assert(blogListJs.includes("parseArchiveSearch") && blogListJs.includes("buildArchiveSearch"), "blog URL state matches 絵日記");
  assert(blogListJs.includes("VIEW_STORAGE_KEY"), "blog restores category, page, and scroll after a detail visit");
  assert(blogListJs.includes("currentPage = 1"), "category changes return to page 1");
  assert(!instagramHtml.includes("blog-list.js"), "絵日記 page does not load blog-list");
  assert(!worksHtml.includes("blog-list.js"), "お仕事 page does not load blog-list");
  assert(Array.isArray(postsIndex) && postsIndex.length === 0, "live posts index stays empty");
  assert(blogHtml.includes("blog-category-list"), "dedicated page keeps category filters");
  assert(blogHtml.includes('aria-label="記事のページ"'), "blog page uses the shared pagination nav");

  console.log("otsumami blog list cases: all passed");
}

runOtsumamiBlogListCases();
