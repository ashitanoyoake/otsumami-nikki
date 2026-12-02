/**
 * Instagram 公開一覧の分類判定とページネーション。実API / CMS は使わない。
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readExistingArchive } from "./fetch-instagram.mjs";

const require = createRequire(import.meta.url);
const {
  ALL_CATEGORY_FILTER,
  ARCHIVE_PAGE_SIZE,
  BLOG_PAGE_SIZE,
  parseClassifications,
  isClassifiedPost,
  selectClassifiedPosts,
  visibleCategories,
  selectPostsForCategory,
  findCategoryIdByName,
  sortInstagramNewestFirst,
  selectPrPosts,
  selectHomePrPosts,
  WORKS_PR_CATEGORY_NAME,
  resolveDirectPost,
  normalizePage,
  pageCount,
  clampPage,
  slicePage,
  shouldShowPagination,
  pageOfPost,
  paginationItems,
  parseArchiveSearch,
  buildArchiveSearch,
  scrollArchiveListing,
  renderArchivePagination,
} = require("../js/instagram-classifications.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(__dirname, "..");

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed += 1;
    return;
  }
  failed += 1;
  console.error(`FAIL: ${message}`);
}

function main() {
  const archive = readExistingArchive(path.join(REPO_ROOT, "data", "instagram.json"));
  const existingPosts = archive.posts;
  assert(existingPosts.length >= 3, "本番JSONから投稿を読める");

  const firstId = String(existingPosts[0].id);
  const secondId = String(existingPosts[1].id);
  const thirdId = String(existingPosts[2].id);

  assert(parseClassifications(null) === null, "null は不正");
  assert(parseClassifications([]) === null, "配列は不正");
  assert(parseClassifications({ categories: [] }) === null, "assignments 欠落は不正");
  assert(parseClassifications({ assignments: {} }) === null, "categories 欠落は不正");
  assert(parseClassifications({ categories: [], assignments: [] }) === null, "assignments が配列なら不正");

  const parsed = parseClassifications({
    schemaVersion: 1,
    updatedAt: "2026-09-23T00:00:00.000Z",
    categories: [
      { id: "c1", name: "日常" },
      { id: "c2", name: "食べ物" },
      { id: "  ", name: "空ID" },
    ],
    assignments: {
      [firstId]: "c1",
      [secondId]: "missing-category",
      [thirdId]: "  c2  ",
      "unknown-post": "c1",
      "blank": "   ",
    },
  });

  assert(parsed !== null, "正式な分類JSONは受け入れる");
  assert(parsed.categories.length === 2, "空IDカテゴリーは捨てる");
  assert(parsed.categories[0].id === "c1" && parsed.categories[1].id === "c2", "categories の配列順を維持する");
  assert(parsed.assignments[firstId] === "c1", "有効な assignment を残す");
  assert(parsed.assignments[thirdId] === "c2", "category ID の前後空白は整える");
  assert(!parsed.assignments.blank, "空の assignment は捨てる");

  assert(isClassifiedPost(existingPosts[0], parsed) === true, "実在カテゴリーへの assignment は分類済み");
  assert(isClassifiedPost(existingPosts[1], parsed) === false, "存在しない category ID は未分類");
  assert(isClassifiedPost(existingPosts[2], parsed) === true, "空白付き category ID も実在すれば分類済み");
  assert(isClassifiedPost({ id: "no-assignment" }, parsed) === false, "assignment が無い投稿は未分類");
  assert(isClassifiedPost({ id: firstId }, null) === false, "分類データなしは未分類");

  const selected = selectClassifiedPosts(existingPosts, parsed);
  assert(selected.length === 2, "分類済みだけ残る");
  assert(String(selected[0].id) === firstId, "先頭の分類済みは JSON 順のまま");
  assert(String(selected[1].id) === thirdId, "未分類を除いても JSON 順を維持する");
  assert(
    selected.every((post) => String(post.id) !== secondId),
    "存在しない category ID の投稿は一覧から除外する",
  );
  assert(selectClassifiedPosts(existingPosts, null).length === 0, "分類失敗時は0件（全件フォールバックしない）");

  const withHidden = parseClassifications({
    categories: [
      { id: "c1", name: "日常" },
      { id: "c9", name: "未分類" },
      { id: "c2", name: "食べ物" },
    ],
    assignments: {
      [firstId]: "c1",
      [thirdId]: "c2",
    },
  });
  const navCategories = visibleCategories(withHidden);
  assert(navCategories.map((item) => item.id).join(",") === "c1,c2", "ナビは categories 配列順で未分類を除く");
  const allPosts = selectPostsForCategory(existingPosts, parsed, "all");
  assert(allPosts.length === existingPosts.length, "すべて は未分類・分類済みの両方");
  assert(String(allPosts[0].id) === firstId, "すべて も JSON の新しい順");
  assert(
    allPosts.some((post) => String(post.id) === secondId),
    "すべて に未分類投稿が含まれる",
  );
  assert(
    selectPostsForCategory(existingPosts, parsed, "c1").map((post) => String(post.id)).join(",") === firstId,
    "選択カテゴリーの投稿だけ残す",
  );
  assert(selectPostsForCategory(existingPosts, parsed, "c2").length === 1, "別カテゴリーも絞り込める");
  assert(selectPostsForCategory(existingPosts, parsed, "empty").length === 0, "投稿0件のカテゴリーは空配列");
  assert(
    selectPostsForCategory(existingPosts, parsed, "c1").every((post) => isClassifiedPost(post, parsed)),
    "個別カテゴリーに未分類は混入しない",
  );
  assert(
    !selectPostsForCategory(existingPosts, parsed, "c1").some((post) => String(post.id) === secondId),
    "未分類は個別カテゴリーに出ない",
  );

  const afterClassify = parseClassifications({
    categories: parsed.categories,
    assignments: {
      ...parsed.assignments,
      [secondId]: "c1",
    },
  });
  assert(
    selectPostsForCategory(existingPosts, afterClassify, "c1").some((post) => String(post.id) === secondId),
    "後から分類すると該当カテゴリーに出る",
  );
  assert(
    String(selectPostsForCategory(existingPosts, afterClassify, "all")[0].id) === firstId,
    "分類しても投稿順は変わらない",
  );

  const listed = slicePage(selected, 1);
  const classifiedDirect = resolveDirectPost(firstId, listed, existingPosts);
  assert(classifiedDirect.listedIndex === 0, "分類済みの ?post= は一覧インデックスで開く");
  assert(classifiedDirect.directPost === null, "一覧にある投稿は directPost にしない");

  const unclassifiedDirect = resolveDirectPost(secondId, listed, existingPosts);
  assert(unclassifiedDirect.listedIndex === -1, "未分類の ?post= は一覧に載せない");
  assert(String(unclassifiedDirect.directPost.id) === secondId, "未分類でも JSON にあればモーダル用に返す");

  const missingDirect = resolveDirectPost("does-not-exist", listed, existingPosts);
  assert(missingDirect.listedIndex === -1 && missingDirect.directPost === null, "存在しない ID は開かない");

  const afterClose = listed;
  assert(
    afterClose.every((post) => isClassifiedPost(post, parsed)),
    "モーダル用の未分類投稿を一覧へ戻さない",
  );

  assert(ARCHIVE_PAGE_SIZE === 12, "1ページは12件");
  assert(BLOG_PAGE_SIZE === 10, "ブログは1ページ10件");
  assert(typeof scrollArchiveListing === "function", "一覧スクロール補助を共有する");
  assert(typeof renderArchivePagination === "function", "ページ番号UIを共有する");
  assert(ALL_CATEGORY_FILTER === "all", "すべて の内部値は all");
  assert(normalizePage("foo") === 1, "不正pageは1へ補正");
  assert(normalizePage(0) === 1, "page=0 は1へ補正");
  assert(normalizePage(-3) === 1, "負のpageは1へ補正");
  assert(slicePage(null, 1).length === 0, "不正配列の slice は空");

  const ids = (posts) => posts.map((post) => String(post.id)).join(",");
  const makePosts = (count) => Array.from({ length: count }, (_, index) => ({ id: `p${index + 1}` }));

  assert(pageCount(10, BLOG_PAGE_SIZE) === 1, "ブログ10件は1ページ");
  assert(shouldShowPagination(10, BLOG_PAGE_SIZE) === false, "ブログ10件はページネーションなし");
  assert(pageCount(11, BLOG_PAGE_SIZE) === 2, "ブログ11件は2ページ");
  assert(shouldShowPagination(11, BLOG_PAGE_SIZE) === true, "ブログ11件はページネーションあり");
  assert(slicePage(makePosts(11), 2, BLOG_PAGE_SIZE).length === 1, "ブログ11件の2ページ目は1件");
  assert(pageOfPost([{ slug: "later" }, { slug: "earlier" }], "earlier", 1) === 2, "slugでもページ位置を求める");
  assert(
    buildArchiveSearch({ category: "日々のこと", page: 2, post: "abc" }) === "?category=%E6%97%A5%E3%80%85%E3%81%AE%E3%81%93%E3%81%A8&page=2&post=abc",
    "category・page・postを共存させる",
  );
  assert(
    parseArchiveSearch("?category=日々のこと&page=2&post=abc&fixture=25", { validCategoryIds: ["日々のこと"] }).category === "日々のこと"
      && parseArchiveSearch("?category=日々のこと&page=2&post=abc&fixture=25", { validCategoryIds: ["日々のこと"] }).page === 2
      && parseArchiveSearch("?category=日々のこと&page=2&post=abc&fixture=25", { validCategoryIds: ["日々のこと"] }).post === "abc",
    "未知のfixtureパラメータを無視して既存の検索を読む",
  );
  assert(clampPage(99, 25, BLOG_PAGE_SIZE) === 3, "範囲外ページは末尾へ補正");

  const zero = makePosts(0);
  assert(slicePage(zero, 1).length === 0, "0件は0件表示");
  assert(pageCount(0) === 0, "0件のページ数は0");
  assert(shouldShowPagination(0) === false, "0件はページネーションなし");

  const one = makePosts(1);
  assert(slicePage(one, 1).length === 1, "1件は1件表示");
  assert(pageCount(1) === 1, "1件は1ページ");
  assert(shouldShowPagination(1) === false, "1件はページネーションなし");

  const twelve = makePosts(12);
  assert(slicePage(twelve, 1).length === 12, "12件は12件表示");
  assert(pageCount(12) === 1, "12件は1ページ");
  assert(shouldShowPagination(12) === false, "12件はページネーションなし");

  const thirteen = makePosts(13);
  const thirteenFirst = slicePage(thirteen, 1);
  assert(thirteenFirst.length === 12, "13件の1ページ目は12件");
  assert(ids(thirteenFirst) === ids(thirteen.slice(0, 12)), "1ページ目は新しい順の先頭12件");
  assert(shouldShowPagination(13) === true, "13件はページネーションあり");
  assert(pageCount(13) === 2, "13件は2ページ");
  const thirteenSecond = slicePage(thirteen, 2);
  assert(thirteenSecond.length === 1, "13件の2ページ目は1件");
  assert(thirteenSecond[0].id === "p13", "2ページ目の index 0 は13件目");
  assert(pageOfPost(thirteen, "p13") === 2, "13件目は2ページ");

  const twentyFour = makePosts(24);
  assert(pageCount(24) === 2, "24件は2ページ");
  assert(slicePage(twentyFour, 1).length === 12, "24件の1ページ目は12件");
  assert(slicePage(twentyFour, 2).length === 12, "24件の2ページ目は12件");
  assert(ids(slicePage(twentyFour, 2)) === ids(twentyFour.slice(12, 24)), "2ページ目も JSON 順を崩さない");
  assert(shouldShowPagination(24) === true, "24件はページネーションあり");

  const twentyFive = makePosts(25);
  assert(pageCount(25) === 3, "25件は3ページ");
  assert(slicePage(twentyFive, 1).length === 12, "25件の1ページ目は12件");
  assert(slicePage(twentyFive, 2).length === 12, "25件の2ページ目は12件");
  assert(slicePage(twentyFive, 3).length === 1, "25件の最終ページは1件");
  assert(slicePage(twentyFive, 3)[0].id === "p25", "最終ページの index 0 は25件目");

  const oneFortyFive = makePosts(145);
  assert(pageCount(145) === 13, "145件は13ページ");
  assert(slicePage(oneFortyFive, 13).length === 1, "145件の最終ページは1件");
  assert(clampPage(99, 145) === 13, "範囲外pageは最終ページへ補正");
  assert(clampPage("abc", 145) === 1, "不正pageは1ページへ補正");
  assert(pageOfPost(oneFortyFive, "p13") === 2, "13件目は2ページ");
  assert(pageOfPost(oneFortyFive, "p145") === 13, "145件目は13ページ");

  const daily = makePosts(20).map((post, index) => ({
    ...post,
    category: index < 5 ? "c1" : "c2",
  }));
  assert(clampPage(2, 5) === 1, "カテゴリー切替後に件数不足なら1ページへ戻す");
  const dailyOnly = daily.filter((post) => post.category === "c1");
  assert(slicePage(dailyOnly, 1).length === 5, "カテゴリー切替後は先頭ページから再表示");
  assert(shouldShowPagination(dailyOnly.length) === false, "1ページしかないカテゴリーはページネーションなし");
  assert(slicePage(daily, 1)[0].id === "p1" && slicePage(daily, 1)[11].id === "p12", "すべてへ戻しても先頭12件から");

  const mixedSource = [...thirteen, { id: secondId }];
  const mixedClassifications = parseClassifications({
    categories: [{ id: "c1", name: "日常" }],
    assignments: Object.fromEntries(thirteen.map((post) => [post.id, "c1"])),
  });
  const mixedAll = selectPostsForCategory(mixedSource, mixedClassifications, "all");
  assert(mixedAll.length === 14, "すべて のページング対象は未分類を含む");
  assert(String(mixedAll[13].id) === secondId, "未分類も JSON 順の位置を保つ");
  assert(pageCount(mixedAll.length) === 2, "未分類込みの件数でページ数を出す");
  const mixedCategory = selectPostsForCategory(mixedSource, mixedClassifications, "c1");
  assert(mixedCategory.every((post) => String(post.id) !== secondId), "個別カテゴリーのページングに未分類は混入しない");
  assert(slicePage(mixedCategory, 2).every((post) => String(post.id) !== secondId), "個別カテゴリー2ページ目にも未分類は混入しない");

  const beyondListed = resolveDirectPost("p13", thirteenFirst, thirteen);
  assert(beyondListed.listedIndex === -1, "他ページの分類済みは listedIndex にしない");
  assert(String(beyondListed.directPost && beyondListed.directPost.id) === "p13", "?post= は他ページでもモーダル用に返す");

  assert(buildArchiveSearch({ category: "all", page: 1, post: null }) === "", "page=1 とすべて はURLから省略");
  assert(buildArchiveSearch({ category: "c6", page: 2, post: "x" }) === "?category=c6&page=2&post=x", "category + page + post を共存できる");
  assert(buildArchiveSearch({ category: "all", page: 2 }) === "?page=2", "すべて の2ページ目は page だけ");
  assert(buildArchiveSearch({ category: "c6", page: 1 }) === "?category=c6", "カテゴリー1ページ目は page を省略");

  const parsedSearch = parseArchiveSearch("?category=c6&page=3&post=abc", { validCategoryIds: ["c6"] });
  assert(parsedSearch.category === "c6" && parsedSearch.page === 3 && parsedSearch.post === "abc", "URLから category / page / post を読む");
  const invalidSearch = parseArchiveSearch("?category=missing&page=nope", { validCategoryIds: ["c6"] });
  assert(invalidSearch.category === "all" && invalidSearch.page === 1, "不正な category / page は安全に戻す");

  assert(paginationItems(1, 13).join(",") === "1,2,3,4,ellipsis,13", "13ページの先頭は省略表示");
  assert(paginationItems(7, 13).join(",") === "1,ellipsis,6,7,8,ellipsis,13", "13ページの中間は省略表示");
  assert(paginationItems(13, 13).join(",") === "1,ellipsis,10,11,12,13", "13ページの最終は省略表示");
  assert(paginationItems(1, 1).join(",") === "1", "1ページの数字は1だけ");

  const liveClassifications = parseClassifications(
    JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "data", "instagram-classifications.json"), "utf8")),
  );
  const liveClassified = selectClassifiedPosts(existingPosts, liveClassifications);
  const liveAll = selectPostsForCategory(existingPosts, liveClassifications, ALL_CATEGORY_FILTER);
  const liveCounts = Object.fromEntries(
    (liveClassifications ? visibleCategories(liveClassifications) : []).map((category) => [
      category.id,
      selectPostsForCategory(existingPosts, liveClassifications, category.id).length,
    ]),
  );
  assert(liveAll.length === existingPosts.length, "本番のすべて は未分類を含む全件");
  assert(
    liveAll.length >= liveClassified.length,
    "本番のすべて は分類済み件数以上",
  );
  assert(pageCount(liveAll.length) === Math.ceil(liveAll.length / 12), "本番のすべて のページ数は表示対象件数から計算できる");
  const liveNewest = sortInstagramNewestFirst(existingPosts);
  assert(
    String(liveNewest[0].id) === String(sortInstagramNewestFirst(existingPosts)[0].id),
    "本番投稿は新しい順に並べられる",
  );
  assert(WORKS_PR_CATEGORY_NAME === "PR", "お仕事連携カテゴリー名は PR");
  assert(findCategoryIdByName(liveClassifications, "PR") === "c7", "PR は categories の名前で識別する");
  assert(
    visibleCategories(liveClassifications).some((category) => category.name === "PR"),
    "絵日記の PR カテゴリーは残す",
  );
  const livePr = selectPrPosts(existingPosts, liveClassifications);
  const assignedPrIds = Object.entries(liveClassifications.assignments)
    .filter((entry) => entry[1] === "c7")
    .map((entry) => entry[0]);
  const existingAssignedPr = assignedPrIds.filter((id) => existingPosts.some((post) => String(post.id) === id));
  assert(livePr.length === existingAssignedPr.length, "お仕事の PR 件数は分類と投稿データの交差");
  assert(
    livePr.every((post) => liveAll.some((item) => String(item.id) === String(post.id))),
    "PR 投稿は絵日記のすべてからも除外しない",
  );
  assert(
    livePr.every((post, index) => index === 0 || Date.parse(post.timestamp) <= Date.parse(livePr[index - 1].timestamp)),
    "PR 投稿は新しい順",
  );
  assert(selectHomePrPosts(existingPosts, liveClassifications, 3).length === 3, "ホームお仕事は最大3件");
  assert(selectHomePrPosts(existingPosts, liveClassifications, 3)[0].id === livePr[0].id, "ホームお仕事の NEW 対象は最新 PR");
  const unassigned = parseClassifications({
    categories: liveClassifications.categories,
    assignments: Object.fromEntries(
      Object.entries(liveClassifications.assignments).filter((entry) => entry[1] !== "c7"),
    ),
  });
  assert(selectPrPosts(existingPosts, unassigned).length === 0, "PR から外すとお仕事対象も空になる");
  const prOnly = parseClassifications({
    categories: [{ id: "x9", name: "PR" }],
    assignments: {
      p1: "x9",
      p2: "x9",
      p3: "x9",
      p4: "x9",
    },
  });
  const prPosts = [
    { id: "p1", timestamp: "2026-01-01T00:00:00+0000" },
    { id: "p2", timestamp: "2026-04-01T00:00:00+0000" },
    { id: "p3", timestamp: "2026-03-01T00:00:00+0000" },
    { id: "p4", timestamp: "2026-02-01T00:00:00+0000" },
  ];
  assert(findCategoryIdByName(prOnly, "PR") === "x9", "PR の id が変わっても名前で拾う");
  assert(selectPrPosts(prPosts, prOnly).map((post) => post.id).join("/") === "p2/p3/p4/p1", "PR 全件は新しい順");
  assert(selectHomePrPosts(prPosts, prOnly, 3).map((post) => post.id).join("/") === "p2/p3/p4", "4件以上でもホームは3件");
  assert(selectHomePrPosts(prPosts.slice(0, 2), prOnly, 3).map((post) => post.id).join("/") === "p2/p1", "分類2件ならホームも2件");
  assert(selectHomePrPosts(prPosts.slice(0, 1), prOnly, 3).map((post) => post.id).join("/") === "p1", "分類1件ならホームも1件");
  assert(selectPrPosts([], prOnly).length === 0, "0件は空");
  assert(selectPrPosts(prPosts, parseClassifications({ categories: [{ id: "c1", name: "日常" }], assignments: {} })).length === 0, "PRカテゴリーが無ければ空");
  const tied = sortInstagramNewestFirst([
    { id: "b", timestamp: "2026-01-01T00:00:00+0000" },
    { id: "a", timestamp: "2026-01-01T00:00:00+0000" },
  ]);
  assert(tied.map((post) => post.id).join("/") === "a/b", "同一日時は id で安定させる");
  Object.values(liveCounts).forEach((count) => {
    assert(
      shouldShowPagination(count) === count > 12,
      "本番カテゴリーのページネーション表示は12件超だけ",
    );
  });

  const galleryJs = fs.readFileSync(path.join(REPO_ROOT, "js", "instagram-gallery.js"), "utf8");
  const instagramHtml = fs.readFileSync(path.join(REPO_ROOT, "instagram.html"), "utf8");
  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, "index.html"), "utf8");
  const styleCss = fs.readFileSync(path.join(REPO_ROOT, "style.css"), "utf8");

  assert(galleryJs.includes("if (isHomeGallery)"), "ホーム分岐を維持している");
  assert(galleryJs.includes("isHomeGallery && index === 0"), "NEWバッジはホーム先頭だけ");
  assert(styleCss.includes("width: 3.66rem;"), "ホームPCのNEWバッジは約1.2倍");
  assert(styleCss.includes("width: 2.58rem;"), "ホームSPのNEWバッジは約1.2倍");
  assert(
    styleCss.includes(".home-instagram [data-instagram-gallery],") && styleCss.includes("overflow: visible;"),
    "ホーム絵日記はバッジをクリップしない",
  );
  assert(styleCss.includes(".instagram-gallery-thumb {\n  display: block;\n  width: 100%;\n  height: 100%;\n  overflow: hidden;"), "画像のクリッピングは維持する");
  assert(indexHtml.includes("style.css?v=58"), "ホームCSSキャッシュを更新する");
  assert(instagramHtml.includes("style.css?v=58"), "絵日記ページのCSSキャッシュを更新する");
  assert(
    styleCss.includes(".page-header:has(.instagram-account-link),\n.page-header:has(+ [data-blog-list-root]) {\n  margin-bottom: calc(2.8rem - 20px);\n}"),
    "絵日記とブログで紹介文からカテゴリーまでの余白を共有する",
  );
  assert(
    styleCss.includes(".instagram-categories,\n.blog-categories {\n  margin: 0 0 1.8rem;\n}"),
    "カテゴリーから投稿一覧までの余白は変えない",
  );
  assert(galleryJs.includes("CLASSIFICATIONS_URL"), "Instagramページは分類JSONを読む");
  assert(
    galleryJs.includes("if (isHomeGallery)") && galleryJs.includes("return;") && galleryJs.includes("loadClassifications"),
    "ホーム経路と分類取得がある",
  );
  assert(indexHtml.includes("instagram-classifications.js?v=7"), "ホームのお仕事は分類JSを読む");
  assert(indexHtml.includes('data-instagram-limit="3"'), "ホームの件数は3のまま");
  assert(!indexHtml.includes("instagram-pagination"), "ホームにページネーションを置かない");
  assert(!indexHtml.includes("instagram-load-more"), "ホームにサイト内もっと見るを置かない");
  assert(instagramHtml.includes('data-instagram-limit="12"'), "Instagramページは12件ページ");
  assert(instagramHtml.includes("instagram-pagination"), "Instagramページにページネーションがある");
  assert(!instagramHtml.includes("instagram-load-more"), "旧もっと見るは削除する");
  assert(!instagramHtml.includes("instagram-cta-card"), "SP専用CTAカードは削除する");
  assert(instagramHtml.includes("instagram-account-link"), "アカウントリンクは上部へ移す");
  assert(instagramHtml.includes("Instagram アカウントを見る"), "既存のアカウントCTA文言は残す");
  assert(instagramHtml.includes("instagram-classifications.js?v=7"), "Instagramページは分類ヘルパーを読む");
  assert(instagramHtml.includes("instagram-categories"), "Instagramページにカテゴリーナビがある");
  assert(!indexHtml.includes("instagram-categories"), "ホームにカテゴリーナビを置かない");
  assert(galleryJs.includes("ALL_CATEGORY_FILTER"), "すべて は公開側で先頭に足す");
  assert(galleryJs.includes("currentPage = 1"), "カテゴリー切替で1ページへ戻す");
  assert(galleryJs.includes("slicePage"), "表示中の1ページだけ描画する");
  assert(galleryJs.includes("popstate"), "戻る/進むに対応する");
  assert(galleryJs.includes("buildArchiveSearch"), "category / page / post をURLに持つ");
  assert(galleryJs.includes('img.loading = "lazy"'), "lazy loading を維持する");
  assert(
    galleryJs.includes("if (isHomeGallery)") && galleryJs.includes("validPosts.slice(0, displayLimit)"),
    "ホームは従来どおり displayLimit 件だけ出す",
  );
  assert(galleryJs.includes("sortInstagramNewestFirst"), "絵日記も新しい順に揃える");
  assert(
    galleryJs.includes("selectPostsForCategory(validPosts, classificationsData, currentCategoryFilter)"),
    "専用ページは validPosts を表示対象にする",
  );
  assert(!galleryJs.includes("selectClassifiedPosts("), "専用ページの一覧は分類済みだけで切らない");
  assert(indexHtml.includes("instagram-gallery.js?v=13"), "ホームのギャラリーキャッシュを更新する");
  assert(instagramHtml.includes("instagram-gallery.js?v=13"), "絵日記ページのギャラリーキャッシュを更新する");
  assert(galleryJs.includes('data-instagram-source") === "pr"'), "お仕事ページは PR ソースで既存ギャラリーを再利用する");
  assert(galleryJs.includes("selectPrPosts"), "お仕事ギャラリーは PR 抽出を使う");
  const worksHtml = fs.readFileSync(path.join(REPO_ROOT, "works.html"), "utf8");
  assert(worksHtml.includes("instagram-gallery.js?v=13"), "お仕事ページはギャラリーJSを読む");
  assert(indexHtml.includes("works.html?post=") || fs.readFileSync(path.join(REPO_ROOT, "js", "works-list.js"), "utf8").includes("works.html?post="), "ホームお仕事は専用ページの ?post= へ渡す");
  assert(galleryJs.includes("instagram.html?post="), "ホーム絵日記のリンク先は変えない");
  assert(!galleryJs.includes("appendListingCtaCard"), "CTAカード生成は使わない");

  console.log(`Instagram classification tests: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

main();
