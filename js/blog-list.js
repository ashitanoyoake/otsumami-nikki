/**
 * ブログ一覧
 * data/posts/posts-index.json を読み込んで表示する。
 */
(function () {
  const pageRoot = document.querySelector("[data-blog-list-root]");
  const homeRoot = document.querySelector("[data-home-blog-root]");

  if ((!pageRoot && !homeRoot) || !window.CmsLists) {
    return;
  }

  const EMPTY_MESSAGE = "現在公開中の記事はありません。";
  const LOADING_MESSAGE = "読み込み中...";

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

  const PREVIEW_INDEX_URL = "data/posts/.local-preview/posts-index.json";
  const PREVIEW_DIR = "data/posts/.local-preview";
  const HOME_LIMIT = 3;
  const BLOG_PAGE_SIZE =
    (window.InstagramClassifications && window.InstagramClassifications.BLOG_PAGE_SIZE) || 10;
  const ALL_CATEGORY_FILTER =
    (window.InstagramClassifications && window.InstagramClassifications.ALL_CATEGORY_FILTER) || "all";
  const VIEW_STORAGE_KEY = "otsumami-blog-list-view";

  /**
   * ローカル確認用フィクスチャ。本番ホストでは使わない。
   * @returns {boolean}
   */
  function isLocalPreviewHost() {
    const host = window.location.hostname;
    return host === "127.0.0.1" || host === "localhost";
  }

  /**
   * @param {string} label
   * @returns {Promise<{ ok: true, data: unknown, missing: boolean } | { ok: false }>}
   */
  /**
   * @returns {string | null}
   */
  function localFixtureCount() {
    if (!isLocalPreviewHost()) {
      return null;
    }
    const raw = new URLSearchParams(window.location.search).get("fixture");
    return raw && /^\d+$/.test(raw) ? raw : null;
  }

  /**
   * @param {string} search
   * @returns {string}
   */
  function withLocalFixture(search) {
    const fixture = localFixtureCount();
    if (!fixture) {
      return search;
    }
    const params = new URLSearchParams(String(search || "").replace(/^\?/, ""));
    params.set("fixture", fixture);
    const query = params.toString();
    return query ? `?${query}` : "";
  }

  async function fetchPostsForDisplay(label) {
    if (isLocalPreviewHost()) {
      try {
        const fixture = localFixtureCount();
        const relativePath = fixture
          ? `${PREVIEW_DIR}/posts-index-${fixture}.json`
          : PREVIEW_INDEX_URL;
        const url = new URL(relativePath, window.location.href).href;
        const response = await fetch(url, { cache: "no-cache" });

        if (response.ok) {
          const data = await response.json();

          if (Array.isArray(data)) {
            return { ok: true, data, missing: false };
          }
        }
      } catch (error) {
        console.warn("[blog-list] local preview index is unavailable", error);
      }
    }

    return window.CmsLists.fetchPostsIndex(label);
  }

  /**
   * 画像がある記事だけ枠を付ける。読み込み失敗時は枠ごと外す。
   * @param {HTMLAnchorElement} link
   * @param {string | null} imageSrc
   * @param {"blog-entry" | "home-blog-entry"} classPrefix
   */
  function attachPostThumb(link, imageSrc, classPrefix) {
    if (!imageSrc) {
      return;
    }

    const figure = document.createElement("figure");
    figure.className = `${classPrefix}-thumb`;

    const img = document.createElement("img");
    img.className = `${classPrefix}-image`;
    img.src = imageSrc;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener(
      "error",
      () => {
        figure.remove();
      },
      { once: true },
    );

    figure.appendChild(img);
    link.insertBefore(figure, link.firstChild);
  }

  /**
   * @param {NonNullable<ReturnType<typeof window.CmsLists.parsePostsIndex>>[number]} post
   * @param {{ titleTag: "h2" | "h3", classPrefix: "blog-entry" | "home-blog-entry" }} options
   * @returns {HTMLElement}
   */
  function createPostArticle(post, options) {
    const article = document.createElement("article");
    article.className = options.classPrefix;

    if (post.slug) {
      article.dataset.slug = post.slug;
    }

    if (post.category) {
      article.dataset.category = post.category;
    }

    const link = document.createElement("a");
    link.className = `${options.classPrefix}-link`;
    link.href = post.href;

    attachPostThumb(link, post.imageSrc, options.classPrefix);

    const info = document.createElement("div");
    info.className = `${options.classPrefix}-info`;

    const meta = document.createElement("div");
    meta.className = `${options.classPrefix}-meta`;

    const time = document.createElement("time");
    time.className = `${options.classPrefix}-date`;
    time.dateTime = post.publishDate;
    time.textContent = post.dateLabel;
    meta.appendChild(time);

    if (post.category) {
      const category = document.createElement("span");
      category.className = `${options.classPrefix}-category`;
      category.textContent = post.category;
      meta.appendChild(category);
    }

    info.appendChild(meta);

    const title = document.createElement(options.titleTag);
    title.className = `${options.classPrefix}-title`;
    title.textContent = post.title;
    info.appendChild(title);

    if (post.excerpt) {
      const excerpt = document.createElement("p");
      excerpt.className = `${options.classPrefix}-summary`;
      excerpt.textContent = post.excerpt;
      info.appendChild(excerpt);
    }

    link.appendChild(info);
    article.appendChild(link);
    return article;
  }

  /**
   * @param {HTMLElement} listEl
   * @param {NonNullable<ReturnType<typeof window.CmsLists.parsePostsIndex>>} posts
   * @param {{ titleTag: "h2" | "h3", classPrefix: "blog-entry" | "home-blog-entry" }} options
   */
  /**
   * @param {{ category: string, page: number, slug?: string }} state
   */
  function saveViewState(state) {
    try {
      sessionStorage.setItem(
        VIEW_STORAGE_KEY,
        JSON.stringify({
          category: state.category,
          page: state.page,
          slug: state.slug || "",
          scrollY: window.scrollY || document.documentElement.scrollTop || 0,
        }),
      );
    } catch {
      // sessionStorage が使えない場合は URL の category/page だけで復帰する。
    }
  }

  /**
   * @returns {{ category?: string, page?: number, slug?: string, scrollY?: number } | null}
   */
  function readSavedViewState() {
    try {
      const raw = sessionStorage.getItem(VIEW_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const saved = JSON.parse(raw);
      return saved && typeof saved === "object" ? saved : null;
    } catch {
      return null;
    }
  }

  /**
   * @param {HTMLElement} listEl
   * @param {NonNullable<ReturnType<typeof window.CmsLists.parsePostsIndex>>} posts
   * @param {{ titleTag: "h2" | "h3", classPrefix: "blog-entry" | "home-blog-entry" }} options
   * @param {{ category: string, page: number }} view
   */
  function renderPosts(listEl, posts, options, view) {
    listEl.innerHTML = "";

    posts.forEach((post) => {
      const article = createPostArticle(post, options);
      const link = article.querySelector("a");
      if (link instanceof HTMLAnchorElement && view) {
        link.addEventListener("click", () => {
          saveViewState({
            category: view.category,
            page: view.page,
            slug: post.slug,
          });
        });
      }
      listEl.appendChild(article);
    });
  }

  /**
   * @param {HTMLElement} categoryListEl
   * @param {string[]} categories
   * @param {string} currentFilter
   * @param {(filter: string) => void} onFilter
   */
  function renderCategoryNav(categoryListEl, categories, currentFilter, onFilter) {
    categoryListEl.innerHTML = "";

    /**
     * @param {string} filter
     * @param {string} label
     */
    function appendLink(filter, label) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "blog-category-link";
      if (filter === currentFilter) {
        button.classList.add("is-current");
      }
      button.dataset.filter = filter;
      button.textContent = label;
      item.appendChild(button);
      categoryListEl.appendChild(item);
    }

    appendLink(ALL_CATEGORY_FILTER, "すべて");
    categories.forEach((category) => {
      appendLink(category, category);
    });

    categoryListEl.querySelectorAll(".blog-category-link").forEach((button) => {
      button.addEventListener("click", () => {
        const filter = button.getAttribute("data-filter") || ALL_CATEGORY_FILTER;
        onFilter(filter);
      });
    });
  }

  /**
   * @param {NonNullable<ReturnType<typeof window.CmsLists.parsePostsIndex>>} posts
   * @param {string[] | null} canonicalNames
   * @returns {string[]}
   */
  function visibleCategories(posts, canonicalNames) {
    const usedNames = posts.map((post) => post.category);

    if (window.BlogCategories) {
      return window.BlogCategories.resolveVisibleBlogCategories(canonicalNames, usedNames);
    }

    return usedNames.filter((name, index) => name && usedNames.indexOf(name) === index);
  }

  async function initPage() {
    if (!pageRoot) {
      return;
    }

    const listEl = pageRoot.querySelector(".blog-entries");
    const messageEl = pageRoot.querySelector(".blog-list-message");
    const categoryListEl = document.querySelector(".blog-category-list");
    const paginationNavEl = pageRoot.querySelector(".instagram-pagination");
    const paginationListEl = pageRoot.querySelector(".instagram-pagination-list");
    const Classifications = window.InstagramClassifications;

    if (!(listEl instanceof HTMLElement) || !(messageEl instanceof HTMLElement)) {
      return;
    }

    /** @type {NonNullable<ReturnType<typeof window.CmsLists.parsePostsIndex>>} */
    let allPosts = [];
    /** @type {string[]} */
    let categoryNames = [];
    let currentCategoryFilter = ALL_CATEGORY_FILTER;
    let currentPage = 1;

    /**
     * @param {string[]} validCategoryIds
     */
    function readUrlState(validCategoryIds) {
      if (!Classifications) {
        return { category: ALL_CATEGORY_FILTER, page: 1, post: null };
      }
      return Classifications.parseArchiveSearch(window.location.search, { validCategoryIds });
    }

    /**
     * @param {{ replace?: boolean }} [options]
     */
    function syncUrl(options) {
      if (!Classifications) {
        return;
      }
      const search = withLocalFixture(
        Classifications.buildArchiveSearch({
          category: currentCategoryFilter,
          page: currentPage,
          post: null,
        }),
      );
      const nextUrl = `${window.location.pathname}${search}`;
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl === currentUrl) {
        return;
      }
      if (options && options.replace) {
        history.replaceState({ blogArchive: true }, "", nextUrl);
        return;
      }
      history.pushState({ blogArchive: true }, "", nextUrl);
    }

    /**
     * @param {string} filter
     */
    function postsForFilter(filter) {
      if (filter === ALL_CATEGORY_FILTER) {
        return allPosts;
      }
      return allPosts.filter((post) => post.category === filter);
    }

    /**
     * @param {{ skipUrl?: boolean, replaceUrl?: boolean, scroll?: boolean, restoreScroll?: number | null }} [options]
     */
    function renderVisiblePosts(options) {
      const filtered = postsForFilter(currentCategoryFilter);
      currentPage = Classifications
        ? Classifications.clampPage(currentPage, filtered.length, BLOG_PAGE_SIZE)
        : 1;
      const pagePosts = Classifications
        ? Classifications.slicePage(filtered, currentPage, BLOG_PAGE_SIZE)
        : filtered.slice(0, BLOG_PAGE_SIZE);

      if (Classifications && Classifications.renderArchivePagination) {
        Classifications.renderArchivePagination(
          paginationNavEl,
          paginationListEl,
          currentPage,
          filtered.length,
          BLOG_PAGE_SIZE,
        );
      } else if (paginationNavEl instanceof HTMLElement) {
        paginationNavEl.hidden = true;
      }

      if (categoryListEl instanceof HTMLElement) {
        categoryListEl.querySelectorAll(".blog-category-link").forEach((item) => {
          item.classList.toggle(
            "is-current",
            item instanceof HTMLElement && item.dataset.filter === currentCategoryFilter,
          );
        });
      }

      if (filtered.length === 0) {
        showMessage(messageEl, listEl, EMPTY_MESSAGE);
      } else {
        renderPosts(listEl, pagePosts, { titleTag: "h2", classPrefix: "blog-entry" }, {
          category: currentCategoryFilter,
          page: currentPage,
        });
        showList(messageEl, listEl);
      }

      if (!(options && options.skipUrl)) {
        syncUrl({ replace: Boolean(options && options.replaceUrl) });
      }

      if (typeof (options && options.restoreScroll) === "number") {
        window.scrollTo(0, options.restoreScroll);
        return;
      }

      if (options && options.scroll && Classifications && Classifications.scrollArchiveListing) {
        const target = pageRoot.querySelector(".blog-categories") || pageRoot;
        Classifications.scrollArchiveListing(target instanceof HTMLElement ? target : pageRoot);
      }
    }

    /**
     * @param {{ replaceUrl?: boolean, restoreScroll?: number | null }} [options]
     */
    function applyUrlState(options) {
      const urlState = readUrlState(categoryNames);
      currentCategoryFilter = urlState.category;
      currentPage = urlState.page;
      renderVisiblePosts({
        skipUrl: !(options && options.replaceUrl),
        replaceUrl: Boolean(options && options.replaceUrl),
        restoreScroll: options && typeof options.restoreScroll === "number" ? options.restoreScroll : null,
      });
    }

    showMessage(messageEl, listEl, LOADING_MESSAGE);

    const [fetched, canonicalNames] = await Promise.all([
      fetchPostsForDisplay("blog-list"),
      window.BlogCategories
        ? window.BlogCategories.loadCanonicalCategoryNames(fetch, window.location.href)
        : Promise.resolve(null),
    ]);

    if (!fetched.ok) {
      showMessage(messageEl, listEl, EMPTY_MESSAGE);
      return;
    }

    const posts = window.CmsLists.parsePostsIndex(fetched.data);

    if (!posts) {
      showMessage(messageEl, listEl, EMPTY_MESSAGE);
      return;
    }

    allPosts = posts;
    categoryNames = visibleCategories(posts, canonicalNames);

    if (categoryListEl instanceof HTMLElement) {
      renderCategoryNav(categoryListEl, categoryNames, currentCategoryFilter, (filter) => {
        if (filter === currentCategoryFilter) {
          return;
        }
        currentCategoryFilter = filter;
        currentPage = 1;
        renderVisiblePosts({ scroll: true });
      });
    }

    if (paginationNavEl instanceof HTMLElement) {
      paginationNavEl.addEventListener("click", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) {
          return;
        }
        const button = target.closest("[data-page]");
        if (!(button instanceof HTMLButtonElement) || button.disabled || !button.dataset.page) {
          return;
        }
        const nextPage = Number.parseInt(button.dataset.page, 10);
        if (!Number.isFinite(nextPage) || nextPage === currentPage) {
          return;
        }
        currentPage = nextPage;
        renderVisiblePosts({ scroll: true });
      });
    }

    window.addEventListener("popstate", () => {
      applyUrlState();
    });

    const saved = readSavedViewState();
    const navigation = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    const isBack = Boolean(navigation && navigation.type === "back_forward");
    const params = new URLSearchParams(window.location.search);
    const urlHasView = params.has("category") || params.has("page");

    if (!urlHasView && saved) {
      if (saved.category && (saved.category === ALL_CATEGORY_FILTER || categoryNames.includes(saved.category))) {
        currentCategoryFilter = saved.category;
      }
      if (typeof saved.page === "number") {
        currentPage = saved.page;
      }
    } else {
      const urlState = readUrlState(categoryNames);
      currentCategoryFilter = urlState.category;
      currentPage = urlState.page;
    }

    let restoreScroll = null;
    if (isBack && saved && typeof saved.scrollY === "number") {
      history.scrollRestoration = "manual";
      restoreScroll = saved.scrollY;
    }

    renderVisiblePosts({ skipUrl: true, restoreScroll });
    syncUrl({ replace: true });
  }

  async function initHome() {
    if (!homeRoot) {
      return;
    }

    const messageEl = homeRoot.querySelector(".home-list-message");

    if (!(messageEl instanceof HTMLElement)) {
      return;
    }

    showMessage(messageEl, null, LOADING_MESSAGE);

    const fetched = await fetchPostsForDisplay("home-blog");

    if (!fetched.ok) {
      showMessage(messageEl, null, EMPTY_MESSAGE);
      return;
    }

    const posts = window.CmsLists.parsePostsIndex(fetched.data);

    if (!posts || posts.length === 0) {
      showMessage(messageEl, null, EMPTY_MESSAGE);
      return;
    }

    messageEl.hidden = true;
    messageEl.textContent = "";

    posts.slice(0, HOME_LIMIT).forEach((post) => {
      homeRoot.appendChild(
        createPostArticle(post, { titleTag: "h3", classPrefix: "home-blog-entry" }),
      );
    });
  }

  initPage();
  initHome();
})();
