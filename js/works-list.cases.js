const fs = require("fs");
const path = require("path");

function assert(condition, name) {
  if (!condition) {
    throw new Error(`FAIL ${name}`);
  }

  console.log(`PASS ${name}`);
}

function runOtsumamiWorksListCases() {
  const emptyMessage = "現在公開中のお仕事はありません。";
  const worksListJs = fs.readFileSync(path.join(__dirname, "works-list.js"), "utf8");
  const worksHtml = fs.readFileSync(path.join(__dirname, "..", "works.html"), "utf8");
  const indexHtml = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const styleCss = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");

  assert(emptyMessage === "現在公開中のお仕事はありません。", "P empty message stays the same");
  assert(worksListJs.includes(emptyMessage), "P empty message in works-list.js matches お仕事");
  assert(!worksListJs.includes("renderCategoryNav"), "category nav is not rendered");
  assert(!worksListJs.includes("works-category-link"), "category buttons are not created");
  assert(!worksListJs.includes("home-works-category"), "home cards do not show category");
  assert(!worksListJs.includes("works-entry-category"), "list cards do not show category");
  assert(!worksHtml.includes("works-categories"), "works.html has no category nav");
  assert(!worksHtml.includes("works-categories.js"), "works.html does not load category script");
  assert(worksListJs.includes("selectHomeWorks(works, HOME_LIMIT)"), "CMS home helper still uses latest 3 newest-first");
  assert(worksListJs.includes("const HOME_LIMIT = 3"), "home works limit stays 3");
  assert(worksListJs.includes("selectPrPosts"), "works list reads PR posts from classifications");
  assert(worksListJs.includes("selectHomePrPosts"), "home works uses the shared PR home helper");
  assert(worksListJs.includes("works.html?post="), "home PR cards open the works page like 絵日記");
  assert(!worksListJs.includes('link.target = "_blank"'), "home PR cards do not jump to Instagram directly");
  assert(worksListJs.includes('showNewBadge: index === 0'), "home PR NEW badge is independent first item");
  assert(worksListJs.includes("createWorkArticle"), "CMS work cards remain available");
  assert(indexHtml.includes("cms-lists-common.js?v=5"), "home loads updated cms lists");
  assert(indexHtml.includes("works-list.js?v=8"), "home loads updated works list");
  assert(indexHtml.includes("instagram-classifications.js?v=7"), "home loads classification helper for PR works");
  assert(worksHtml.includes("cms-lists-common.js?v=5"), "works page loads updated cms lists");
  assert(worksHtml.includes("works-list.js?v=8"), "works page loads updated works list");
  assert(worksHtml.includes("instagram-gallery.js?v=13"), "works page reuses the 絵日記 gallery viewer");
  assert(worksHtml.includes('data-instagram-source="pr"'), "works page asks the gallery for PR posts only");
  assert(worksHtml.includes("instagram-modal"), "works page has the 絵日記 modal");
  assert(worksHtml.includes("instagram-classifications.js?v=7"), "works page loads classification helper");
  assert(worksHtml.includes("gallery-instagram"), "works page uses 絵日記 gallery layout");
  assert(indexHtml.includes('class="thumb-row thumb-row-3 instagram-gallery"'), "home works uses 絵日記 3-column thumbs");
  assert(indexHtml.includes("style.css?v=58"), "home CSS cache stays v58");
  assert(styleCss.includes("max-width: calc(100% - 0.9rem)") && styleCss.includes("object-fit: contain"), "CMS work thumbs keep contain inside the stitch frame");
  assert(styleCss.includes(".home-instagram .instagram-new-badge,\n.home-works .instagram-new-badge {\n  top: -1rem;\n  left: -0.94rem;"), "home works NEW badge matches 絵日記");
  assert(
    /@media \(max-width: 768px\) \{[\s\S]*\.thumb-row-3 \{\s*grid-template-columns: repeat\(3, 1fr\);\s*gap: 0\.5rem;/.test(styleCss),
    "home works is 3 columns on small screens like 絵日記",
  );
  assert(
    /@media \(max-width: 768px\) \{[\s\S]*\.thumb-row-3 \{\s*grid-template-columns: repeat\(3, 1fr\);\s*gap: 0\.5rem;/.test(styleCss),
    "home 絵日記 stays 3 columns with 0.5rem gap",
  );
  assert(
    /@media \(max-width: 768px\) \{[\s\S]*\.page-main .gallery-instagram \{\s*grid-template-columns: repeat\(2, 1fr\);/.test(styleCss),
    "works page PR gallery is 2 columns on small screens",
  );
  assert(
    /@media \(max-width: 768px\) \{[\s\S]*\.works-entries \{\s*grid-template-columns: repeat\(2, 1fr\);/.test(styleCss),
    "CMS works grid stays 2 columns on small screens",
  );
  assert(styleCss.includes(".thumb-row-3 {\n  grid-template-columns: repeat(3, 1fr);\n}"), "home works stays 3 columns on PC");
  assert(styleCss.includes(".gallery-instagram {\n  grid-template-columns: repeat(3, 1fr);"), "works page PR gallery is 3 columns on PC");
  assert(styleCss.includes(".works-entries {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);"), "CMS works grid stays 3 columns on PC");
  assert(worksListJs.includes('placeholder.textContent = "画像なし"'), "missing images use a placeholder");
  assert(indexHtml.includes('href="works.html"'), "home more link stays works.html");
  assert(
    worksHtml.includes("PR漫画やイラストなど、お仕事で制作した作品をまとめています。"),
    "works dedicated lead copy is updated",
  );
  assert(
    !indexHtml.includes("PR漫画やイラストなど、お仕事で制作した作品をまとめています。"),
    "home works section does not add the dedicated lead copy",
  );
  assert(!worksHtml.includes("仕事や日々の中で描いたイラストをご紹介します。"), "old works lead copy is removed");

  console.log("otsumami works list cases: all passed");
}

runOtsumamiWorksListCases();
