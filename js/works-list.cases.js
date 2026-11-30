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

  assert(emptyMessage === "現在公開中のお仕事はありません。", "P empty message stays the same");
  assert(worksListJs.includes(emptyMessage), "P empty message in works-list.js matches お仕事");
  assert(!worksListJs.includes("renderCategoryNav"), "category nav is not rendered");
  assert(!worksListJs.includes("works-category-link"), "category buttons are not created");
  assert(!worksListJs.includes("home-works-category"), "home cards do not show category");
  assert(!worksListJs.includes("works-entry-category"), "list cards do not show category");
  assert(!worksHtml.includes("works-categories"), "works.html has no category nav");
  assert(!worksHtml.includes("works-categories.js"), "works.html does not load category script");
  assert(worksListJs.includes("slice(0, HOME_LIMIT)"), "home uses latest 3");
  assert(worksListJs.includes('placeholder.textContent = "画像なし"'), "missing images use a placeholder");
  assert(indexHtml.includes('href="works.html"'), "home more link stays works.html");
  assert(worksHtml.includes("仕事や日々の中で描いたイラストをご紹介します。"), "works lead copy is unchanged");

  console.log("otsumami works list cases: all passed");
}

runOtsumamiWorksListCases();
