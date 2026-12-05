const fs = require("fs");
const path = require("path");
const {
  LIKE_SITE_ID,
  LIKE_SUBJECT_KIND,
  PUBLIC_LIKES_ENDPOINT,
  BOUNCE_MS,
  CROSSFADE_MS,
  isLikeVisitorKey,
  isWorkspaceContentId,
  createVisitorKey,
  parsePublicGetResponse,
  parsePublicPostResponse,
} = require("./otsumami-likes.js");

function assert(condition, name) {
  if (!condition) {
    throw new Error("FAIL " + name);
  }

  console.log("PASS " + name);
}

function runOtsumamiLikesCases() {
  const likesJs = fs.readFileSync(path.join(__dirname, "otsumami-likes.js"), "utf8");
  const likesCss = fs.readFileSync(path.join(__dirname, "..", "css", "otsumami-likes.css"), "utf8");
  const gitignore = fs.readFileSync(path.join(__dirname, "..", ".gitignore"), "utf8");
  const indexHtml = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const blogHtml = fs.readFileSync(path.join(__dirname, "..", "blog.html"), "utf8");
  const instagramHtml = fs.readFileSync(path.join(__dirname, "..", "instagram.html"), "utf8");
  const worksHtml = fs.readFileSync(path.join(__dirname, "..", "works.html"), "utf8");
  const beforePng = fs.existsSync(path.join(__dirname, "..", "images", "like", "like-before.png"));
  const afterPng = fs.existsSync(path.join(__dirname, "..", "images", "like", "like-after.png"));

  const subjectId = "post-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const visitor = createVisitorKey();

  assert(LIKE_SITE_ID === "otsumami-nikki", "siteId is otsumami-nikki");
  assert(LIKE_SUBJECT_KIND === "post", "subjectKind is post");
  assert(BOUNCE_MS === 150, "press bounce is 150ms");
  assert(CROSSFADE_MS === 480, "crossfade lasts 480ms");
  assert(!likesJs.includes("HEART_HOLD_MS") && !likesJs.includes("THANK_YOU_DELAY_MS"), "fixed hold before thank-you is removed");
  assert(isLikeVisitorKey(visitor), "generated visitor key is UUID v4");
  assert(isLikeVisitorKey("11111111-1111-4111-8111-111111111111"), "sample UUID v4 is accepted");
  assert(!isLikeVisitorKey("not-a-uuid"), "invalid visitor keys are rejected");
  assert(isWorkspaceContentId(subjectId), "workspace content_id is accepted");
  assert(!isWorkspaceContentId("blog/slug"), "slug paths are not content ids");
  assert(!likesJs.includes("publicId") && !likesJs.includes("post.slug"), "client does not persist catalog ids");

  const getOk = parsePublicGetResponse(
    {
      ok: true,
      siteId: "otsumami-nikki",
      subjectKind: "post",
      likes: [{ subjectId: subjectId, likeCount: 4, liked: true }],
    },
    subjectId,
  );
  assert(getOk.ok === true && getOk.likeCount === 4 && getOk.liked === true, "GET row is parsed");

  const getEmpty = parsePublicGetResponse(
    { ok: true, siteId: "otsumami-nikki", subjectKind: "post", likes: [] },
    subjectId,
  );
  assert(getEmpty.ok === false && getEmpty.missing === true, "empty GET likes is not shown as 0");

  const getZero = parsePublicGetResponse(
    {
      ok: true,
      likes: [{ subjectId: subjectId, likeCount: 0, liked: false }],
    },
    subjectId,
  );
  assert(getZero.ok === true && getZero.likeCount === 0, "an explicit 0 count remains 0");

  const getFail = parsePublicGetResponse({ ok: false, error: "read_failed" }, subjectId);
  assert(getFail.ok === false, "failed GET is not a zero count");

  const postOk = parsePublicPostResponse(
    {
      ok: true,
      siteId: "otsumami-nikki",
      subjectKind: "post",
      subjectId: subjectId,
      likeCount: 5,
      alreadyLiked: false,
    },
    subjectId,
  );
  assert(postOk.ok === true && postOk.alreadyLiked === false && postOk.likeCount === 5, "POST success is parsed");

  const postReplay = parsePublicPostResponse(
    {
      ok: true,
      subjectId: subjectId,
      likeCount: 5,
      alreadyLiked: true,
    },
    subjectId,
  );
  assert(postReplay.ok === true && postReplay.alreadyLiked === true, "POST replay is already liked");

  assert(likesCss.includes("width: 120px") && likesCss.includes("height: 120px"), "like frame is 120px");
  assert(!likesCss.includes("otsumami-like__count"), "count styles are removed");
  assert(!likesJs.includes("data-like-count"), "count markup is not rendered");
  assert(likesJs.includes("rememberCount"), "like counts are still stored after fetch and save");
  const voteFn = likesJs.slice(likesJs.indexOf("async function vote()"), likesJs.indexOf("button.addEventListener"));
  assert(voteFn.includes("playBounce") && voteFn.includes("requestLikes"), "press bounce and save start together");
  assert(voteFn.includes("showThanked(true)") && !voteFn.includes("holdPromise"), "thank-you starts on save success without a hold");
  assert(likesCss.includes("otsumami-like-heart-out") && likesCss.includes("otsumami-like-thanks-in"), "heart out and thank-you in overlap");
  assert(likesCss.includes("is-morphing"), "crossfade uses a shared morphing state");
  assert(likesCss.includes("otsumami-like-bounce 150ms"), "bounce duration is in CSS");
  assert(likesCss.includes("(hover: hover)") && likesCss.includes("(pointer: fine)"), "hover scale is mouse-only");
  assert(likesCss.includes("prefers-reduced-motion: reduce"), "reduced motion is honored");
  assert(likesJs.includes('X-Like-Visitor'), "GET/POST send the visitor header");
  assert(likesJs.includes("localStorage") && likesJs.includes("otsumami_like_visitor"), "visitor id uses storage and cookie");
  assert(likesJs.includes("data-like-mock") && likesJs.includes("isLocalPreviewHost"), "mock traffic is localhost-only");
  assert(likesJs.includes("pending") && likesJs.includes("button.disabled"), "in-flight votes disable the button");
  assert(
    PUBLIC_LIKES_ENDPOINT ===
      "https://static-site-cms-publish-worker.ashitanoyoake-cms.workers.dev/public/likes",
    "public likes use the existing Worker host",
  );
  assert(likesJs.includes("root.hidden = false"), "JS reveals the hidden like mount");
  assert(likesCss.includes(".otsumami-like:not(.is-ready) .otsumami-like__frame"), "art stays invisible until ready");
  assert(likesJs.includes("waitForDecodedImage") && likesJs.includes("image.decode"), "ready waits for image decode");
  const loadFn = likesJs.slice(likesJs.indexOf("async function loadCount()"), likesJs.indexOf("async function vote()"));
  assert(
    loadFn.includes("showThanked(false)") &&
      loadFn.indexOf("showThanked(false)") < loadFn.indexOf("revealIllustration(true)"),
    "reload applies thanked state before revealing art",
  );
  assert(!loadFn.includes("showThanked(true)"), "reload does not play the press morph");
  assert(!likesCss.includes("otsumami-like-pop 550ms"), "65-C5 crossfade is kept instead of a discrete pop");
  assert(gitignore.includes(".local-preview/"), "local preview pages are gitignored");
  assert(beforePng && afterPng, "like illustrations are present");
  assert(!indexHtml.includes("otsumami-likes.js"), "home does not load likes");
  assert(!blogHtml.includes("otsumami-likes.js"), "blog list does not load likes");
  assert(!instagramHtml.includes("otsumami-likes.js"), "絵日記 does not load likes");
  assert(!worksHtml.includes("otsumami-likes.js"), "お仕事 does not load likes");
  assert(!indexHtml.includes("otsumami-likes.css"), "home does not load likes CSS");
  assert(!blogHtml.includes("data-otsumami-like"), "blog list has no like widget");

  console.log("otsumami likes cases: all passed");
}

runOtsumamiLikesCases();
