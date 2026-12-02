/**
 * お仕事実績一覧（ユーザー向け表示名は「お仕事」）
 * 当面は Instagram の PR 分類投稿を表示する。
 * CMS の works-index.json 読み取り・カード生成は残し、将来の併設に備える。
 */
(function () {
  const pageRoot = document.querySelector("[data-works-list-root]");
  const homeRoot = document.querySelector("[data-home-works-root]");

  if (!pageRoot && !homeRoot) {
    return;
  }

  const EMPTY_MESSAGE = "現在公開中のお仕事はありません。";
  const LOADING_MESSAGE = "読み込み中...";
  const HOME_LIMIT = 3;
  const INSTAGRAM_URL = "data/instagram.json";
  const CLASSIFICATIONS_URL = "data/instagram-classifications.json";
  const NEW_BADGE_SRC = new URL("images/ui/new-badge.png", window.location.href).href;

  /**
   * @param {HTMLElement} messageEl
   * @param {HTMLElement | null} listEl
   * @param {string} text
   */
  function showMessage(messageEl, listEl, text) {
    if (listEl) {
      listEl.innerHTML = "";
      listEl.hidden = true;
    }

    messageEl.textContent = text;
    messageEl.hidden = false;
  }

  /**
   * @param {HTMLElement} messageEl
   * @param {HTMLElement} listEl
   */
  function showList(messageEl, listEl) {
    messageEl.hidden = true;
    messageEl.textContent = "";
    listEl.hidden = false;
  }

  /**
   * @param {HTMLElement} figure
   * @param {string | null} imageSrc
   * @param {string} imageClass
   */
  function fillWorkThumb(figure, imageSrc, imageClass) {
    /**
     * @returns {void}
     */
    function showPlaceholder() {
      figure.classList.add("is-empty");
      figure.replaceChildren();
      const placeholder = document.createElement("span");
      placeholder.className = "works-thumb-placeholder";
      placeholder.textContent = "画像なし";
      figure.appendChild(placeholder);
    }

    if (!imageSrc) {
      showPlaceholder();
      return;
    }

    const img = document.createElement("img");
    img.className = imageClass;
    img.src = imageSrc;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", showPlaceholder, { once: true });
    figure.appendChild(img);
  }

  /**
   * CMS お仕事カード。将来の併設用に残す。
   * @param {NonNullable<ReturnType<typeof window.CmsLists.parseWorksIndex>>[number]} work
   * @returns {HTMLElement}
   */
  function createWorkArticle(work) {
    const article = document.createElement("article");
    article.className = "works-entry";

    if (work.slug) {
      article.dataset.slug = work.slug;
    }

    const link = document.createElement("a");
    link.className = "works-entry-link";
    link.href = work.href;

    const figure = document.createElement("figure");
    figure.className = "works-entry-thumb";
    fillWorkThumb(figure, work.imageSrc, "works-entry-image");
    link.appendChild(figure);

    const title = document.createElement("h2");
    title.className = "works-entry-title";
    title.textContent = work.title;
    link.appendChild(title);

    article.appendChild(link);
    return article;
  }

  /**
   * CMS ホームカード。将来の併設用に残す。
   * @param {NonNullable<ReturnType<typeof window.CmsLists.parseWorksIndex>>[number]} work
   * @returns {HTMLElement}
   */
  function createHomeWorkItem(work) {
    const link = document.createElement("a");
    link.className = "home-works-item";
    link.href = work.href;

    const figure = document.createElement("figure");
    figure.className = "home-works-thumb";
    fillWorkThumb(figure, work.imageSrc, "home-works-image");
    link.appendChild(figure);

    const title = document.createElement("h3");
    title.className = "home-works-title";
    title.textContent = work.title;
    link.appendChild(title);

    return link;
  }

  /**
   * @param {{ media_type?: string, media_url?: string, thumbnail_url?: string | null, local_media_path?: string | null } | null | undefined} item
   * @returns {string}
   */
  function resolveMediaUrl(item) {
    if (!item) {
      return "";
    }
    if (typeof item.local_media_path === "string" && item.local_media_path) {
      return item.local_media_path;
    }
    if (item.media_type === "VIDEO") {
      return item.thumbnail_url || item.media_url || "";
    }
    return item.media_url || item.thumbnail_url || "";
  }

  /**
   * @param {string} timestamp
   * @returns {string}
   */
  function formatDateForAlt(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) {
      return "お仕事投稿";
    }
    return `お仕事投稿（${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日）`;
  }

  /**
   * @param {{ media_type?: string, children?: unknown[] }} post
   * @returns {boolean}
   */
  function isCarouselPost(post) {
    if (post && post.media_type === "CAROUSEL_ALBUM") {
      return true;
    }
    return Array.isArray(post && post.children) && post.children.length > 1;
  }

  /**
   * @param {Record<string, unknown>} post
   * @param {{ showNewBadge?: boolean, showCarouselBadge?: boolean }} options
   * @returns {HTMLAnchorElement}
   */
  function createPrGalleryItem(post, options) {
    const link = document.createElement("a");
    link.className = "instagram-gallery-item";
    link.href = post.id != null && String(post.id)
      ? `works.html?post=${encodeURIComponent(String(post.id))}`
      : "works.html";

    const dateLabel = formatDateForAlt(typeof post.timestamp === "string" ? post.timestamp : "");
    const labelParts = [dateLabel];
    if (options.showNewBadge) {
      labelParts.push("最新");
    }
    link.setAttribute("aria-label", `${labelParts.join("、")}を見る`);

    const thumb = document.createElement("span");
    thumb.className = "instagram-gallery-thumb";

    const img = document.createElement("img");
    img.src = resolveMediaUrl(post);
    img.alt = dateLabel;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.width = 400;
    img.height = 400;
    thumb.appendChild(img);
    link.appendChild(thumb);

    if (options.showNewBadge) {
      const newBadge = document.createElement("img");
      newBadge.className = "instagram-new-badge";
      newBadge.src = NEW_BADGE_SRC;
      newBadge.alt = "";
      newBadge.setAttribute("aria-hidden", "true");
      link.appendChild(newBadge);
    }

    if (options.showCarouselBadge && isCarouselPost(post)) {
      const badge = document.createElement("span");
      badge.className = "instagram-carousel-badge";
      badge.setAttribute("aria-hidden", "true");
      link.appendChild(badge);
    }

    return link;
  }

  /**
   * @param {string} relativePath
   * @returns {Promise<unknown>}
   */
  async function fetchJson(relativePath) {
    const url = new URL(relativePath, window.location.href).href;
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    return response.json();
  }

  /**
   * @returns {Promise<{ classifications: ReturnType<typeof window.InstagramClassifications.parseClassifications>, validPosts: unknown[] }>}
   */
  async function loadInstagramContext() {
    const Classifications = window.InstagramClassifications;
    if (!Classifications) {
      return { classifications: null, validPosts: [] };
    }

    const [instagramData, classificationsRaw] = await Promise.all([
      fetchJson(INSTAGRAM_URL),
      fetchJson(CLASSIFICATIONS_URL),
    ]);

    const classifications = Classifications.parseClassifications(classificationsRaw);
    const posts = instagramData && Array.isArray(instagramData.posts) ? instagramData.posts : [];
    const validPosts = posts.filter((post) => post && post.permalink && resolveMediaUrl(post));
    return { classifications, validPosts };
  }

  /**
   * @returns {Promise<unknown[]>}
   */
  async function loadPrPosts() {
    const Classifications = window.InstagramClassifications;
    const { classifications, validPosts } = await loadInstagramContext();
    if (!Classifications) {
      return [];
    }
    return Classifications.selectPrPosts(validPosts, classifications);
  }

  /**
   * CMS ホーム用の最新N件。将来の併設用に残す。
   * @param {unknown[]} works
   * @returns {unknown[]}
   */
  function selectCmsHomeWorks(works) {
    if (window.CmsLists && window.CmsLists.selectHomeWorks) {
      return window.CmsLists.selectHomeWorks(works, HOME_LIMIT);
    }
    return Array.isArray(works) ? works.slice(0, HOME_LIMIT) : [];
  }

  /**
   * CMS 一覧。将来の併設用に残す。
   */
  async function renderCmsWorks(listEl, messageEl) {
    if (!window.CmsLists) {
      showMessage(messageEl, listEl, EMPTY_MESSAGE);
      return;
    }

    const fetched = await window.CmsLists.fetchWorksIndex("works-list");
    if (!fetched.ok) {
      showMessage(messageEl, listEl, EMPTY_MESSAGE);
      return;
    }

    const works = window.CmsLists.parseWorksIndex(fetched.data);
    if (!works || works.length === 0) {
      showMessage(messageEl, listEl, EMPTY_MESSAGE);
      return;
    }

    listEl.innerHTML = "";
    works.forEach((work) => {
      listEl.appendChild(createWorkArticle(work));
    });
    showList(messageEl, listEl);
  }

  async function initPage() {
    if (!pageRoot) {
      return;
    }

    if (pageRoot.hasAttribute("data-instagram-gallery") || pageRoot.querySelector("[data-instagram-gallery]")) {
      return;
    }

    const listEl = pageRoot.querySelector(".instagram-gallery") || pageRoot.querySelector(".works-entries");
    const messageEl = pageRoot.querySelector(".works-list-message");

    if (!(listEl instanceof HTMLElement) || !(messageEl instanceof HTMLElement)) {
      return;
    }

    showMessage(messageEl, listEl, LOADING_MESSAGE);

    try {
      const prPosts = await loadPrPosts();
      if (prPosts.length === 0) {
        showMessage(messageEl, listEl, EMPTY_MESSAGE);
        return;
      }

      listEl.innerHTML = "";
      prPosts.forEach((post) => {
        listEl.appendChild(createPrGalleryItem(/** @type {Record<string, unknown>} */ (post), {
          showNewBadge: false,
          showCarouselBadge: true,
        }));
      });
      showList(messageEl, listEl);
    } catch {
      showMessage(messageEl, listEl, EMPTY_MESSAGE);
    }
  }

  async function initHome() {
    if (!homeRoot) {
      return;
    }

    const listEl = homeRoot.querySelector(".instagram-gallery");
    const messageEl = homeRoot.querySelector(".home-list-message");

    if (!(messageEl instanceof HTMLElement)) {
      return;
    }

    showMessage(messageEl, listEl instanceof HTMLElement ? listEl : null, LOADING_MESSAGE);

    try {
      const Classifications = window.InstagramClassifications;
      const { classifications, validPosts } = await loadInstagramContext();
      const homePosts = Classifications && Classifications.selectHomePrPosts
        ? Classifications.selectHomePrPosts(validPosts, classifications, HOME_LIMIT)
        : [];

      if (homePosts.length === 0) {
        showMessage(messageEl, listEl instanceof HTMLElement ? listEl : null, EMPTY_MESSAGE);
        return;
      }

      if (!(listEl instanceof HTMLElement)) {
        showMessage(messageEl, null, EMPTY_MESSAGE);
        return;
      }

      listEl.innerHTML = "";
      homePosts.forEach((post, index) => {
        listEl.appendChild(createPrGalleryItem(/** @type {Record<string, unknown>} */ (post), {
          showNewBadge: index === 0,
          showCarouselBadge: false,
        }));
      });
      showList(messageEl, listEl);
    } catch {
      showMessage(messageEl, listEl instanceof HTMLElement ? listEl : null, EMPTY_MESSAGE);
    }
  }

  initPage();
  initHome();
})();
