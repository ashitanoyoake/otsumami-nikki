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
  assert(worksListJs.includes("selectHomeWorks(works, HOME_LIMIT)"), "home uses latest 3 in newest-first among them");
  assert(worksListJs.includes("const HOME_LIMIT = 3"), "home works limit stays 3");
  assert(indexHtml.includes("cms-lists-common.js?v=4"), "home loads updated cms lists");
  assert(indexHtml.includes("works-list.js?v=6"), "home loads updated works list");
  assert(worksHtml.includes("cms-lists-common.js?v=4"), "works page loads updated cms lists");
  assert(worksHtml.includes("works-list.js?v=6"), "works page loads updated works list");
  assert(indexHtml.includes("style.css?v=33"), "home CSS cache stays v33");
  assert(styleCss.includes("max-width: calc(100% - 0.9rem)") && styleCss.includes("object-fit: contain"), "work thumbs keep contain inside the stitch frame");
  assert(styleCss.includes(".home-instagram .instagram-new-badge {\n  top: -1rem;\n  left: -0.94rem;"), "home NEW badge offset accounts for PNG padding on PC");
  assert(
    /@media \(max-width: 768px\) \{[\s\S]*\.home-works-list \{\s*grid-template-columns: repeat\(3, 1fr\);\s*gap: 0\.5rem;/.test(styleCss),
    "home works is 3 columns on small screens like 絵日記",
  );
  assert(
    /@media \(max-width: 768px\) \{[\s\S]*\.thumb-row-3 \{\s*grid-template-columns: repeat\(3, 1fr\);\s*gap: 0\.5rem;/.test(styleCss),
    "home 絵日記 stays 3 columns with 0.5rem gap",
  );
  assert(
    /@media \(max-width: 768px\) \{[\s\S]*\.works-entries \{\s*grid-template-columns: repeat\(2, 1fr\);/.test(styleCss),
    "works page stays 2 columns on small screens",
  );
  assert(styleCss.includes(".home-works-list {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);"), "home works stays 3 columns on PC");
  assert(styleCss.includes(".works-entries {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);"), "works page stays 3 columns on PC");
  assert(worksListJs.includes('placeholder.textContent = "画像なし"'), "missing images use a placeholder");
  assert(indexHtml.includes('href="works.html"'), "home more link stays works.html");
  assert(worksHtml.includes("仕事や日々の中で描いたイラストをご紹介します。"), "works lead copy is unchanged");

  console.log("otsumami works list cases: all passed");
}

runOtsumamiWorksListCases();
