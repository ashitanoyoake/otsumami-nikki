/**
 * お仕事実績一覧（ユーザー向け表示名は「お仕事」）
 * data/works/works-index.json を読み込んで表示する。
 */
(function () {
  const pageRoot = document.querySelector("[data-works-list-root]");
  const homeRoot = document.querySelector("[data-home-works-root]");

  if ((!pageRoot && !homeRoot) || !window.CmsLists) {
    return;
  }

  const EMPTY_MESSAGE = "現在公開中のお仕事はありません。";
  const LOADING_MESSAGE = "読み込み中...";
  const HOME_LIMIT = 3;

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

  async function initPage() {
    if (!pageRoot) {
      return;
    }

    const listEl = pageRoot.querySelector(".works-entries");
    const messageEl = pageRoot.querySelector(".works-list-message");

    if (!(listEl instanceof HTMLElement) || !(messageEl instanceof HTMLElement)) {
      return;
    }

    showMessage(messageEl, listEl, LOADING_MESSAGE);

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

  async function initHome() {
    if (!homeRoot) {
      return;
    }

    const messageEl = homeRoot.querySelector(".home-list-message");

    if (!(messageEl instanceof HTMLElement)) {
      return;
    }

    showMessage(messageEl, null, LOADING_MESSAGE);

    const fetched = await window.CmsLists.fetchWorksIndex("home-works");

    if (!fetched.ok) {
      showMessage(messageEl, null, EMPTY_MESSAGE);
      return;
    }

    const works = window.CmsLists.parseWorksIndex(fetched.data);

    if (!works || works.length === 0) {
      showMessage(messageEl, null, EMPTY_MESSAGE);
      return;
    }

    messageEl.hidden = true;
    messageEl.textContent = "";

    const homeWorks = window.CmsLists.selectHomeWorks
      ? window.CmsLists.selectHomeWorks(works, HOME_LIMIT)
      : works.slice(-HOME_LIMIT);

    homeWorks.forEach((work) => {
      homeRoot.appendChild(createHomeWorkItem(work));
    });
  }

  initPage();
  initHome();
})();
