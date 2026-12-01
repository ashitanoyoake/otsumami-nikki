/**
 * LINEスタンプ（data/line-stamps.json）をページとホームで共用する。
 */
(function () {
  const DEFAULT_URL = new URL("data/line-stamps.json", window.location.href).href;
  const HOME_LIMIT = 2;
  const pageRoot = document.querySelector("[data-line-stamps]");
  const homeRoot = document.querySelector("[data-home-line-stamps]");

  if (!pageRoot && !homeRoot) {
    return;
  }

  const EMPTY_MESSAGE = "LINEスタンプのご紹介は準備中です。";
  const ERROR_MESSAGE = "読み込みに失敗しました。";
  const LOADING_MESSAGE = "読み込み中...";

  /**
   * @param {string} value
   * @returns {string | null}
   */
  function safeHttpUrl(value) {
    if (typeof value !== "string" || !value.trim()) {
      return null;
    }
    try {
      const parsed = new URL(value.trim());
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return null;
      }
      return parsed.href;
    } catch (error) {
      return null;
    }
  }

  /**
   * @param {unknown} item
   * @returns {{
   *   id: string,
   *   name: string,
   *   description: string,
   *   image: string,
   *   url: string | null,
   *   order: number,
   *   published: boolean
   * } | null}
   */
  function normalizeItem(item) {
    if (!item || typeof item !== "object") {
      return null;
    }
    const row = /** @type {Record<string, unknown>} */ (item);
    const id = typeof row.id === "string" ? row.id.trim() : "";
    const name = typeof row.name === "string" ? row.name.trim() : "";
    const image = typeof row.image === "string" ? row.image.trim() : "";
    if (!id || !name || !image) {
      return null;
    }
    const order = Number(row.order);
    const description = typeof row.description === "string" ? row.description.trim() : "";
    return {
      id: id,
      name: name,
      description: description,
      image: image,
      url: safeHttpUrl(typeof row.url === "string" ? row.url : ""),
      order: Number.isFinite(order) ? order : 0,
      published: row.published === true
    };
  }

  /**
   * @param {unknown} data
   */
  function publishedItems(data) {
    if (!data || typeof data !== "object") {
      throw new Error("invalid line-stamps data");
    }
    const source = /** @type {Record<string, unknown>} */ (data);
    const list = Array.isArray(source.items) ? source.items : [];
    return list.map(normalizeItem).filter(Boolean).filter(function (item) {
      return item.published;
    }).sort(function (a, b) {
      return a.order - b.order;
    });
  }

  /**
   * @param {HTMLElement | null} messageEl
   * @param {HTMLElement | null} listEl
   * @param {string} text
   */
  function showMessage(messageEl, listEl, text) {
    if (listEl) {
      listEl.replaceChildren();
      listEl.hidden = true;
    }
    if (messageEl) {
      messageEl.hidden = false;
      messageEl.textContent = text;
    }
  }

  /**
   * @param {HTMLElement | null} messageEl
   * @param {HTMLElement} listEl
   */
  function showList(messageEl, listEl) {
    if (messageEl) {
      messageEl.hidden = true;
      messageEl.textContent = "";
    }
    listEl.hidden = false;
  }

  /**
   * @param {ReturnType<typeof normalizeItem>} item
   * @param {{ includeDescription: boolean, includeStoreLink: boolean, lightbox?: boolean }} options
   */
  function createCard(item, options) {
    const article = document.createElement("article");
    article.className = "stamp-card";

    const media = document.createElement("div");
    media.className = "stamp-card-media";
    const image = document.createElement("img");
    image.className = "stamp-card-image";
    image.src = item.image;
    image.alt = item.name;
    image.width = 660;
    image.height = 350;
    if (options.lightbox) {
      const zoom = document.createElement("button");
      zoom.type = "button";
      zoom.className = "stamp-card-zoom";
      zoom.setAttribute("aria-haspopup", "dialog");
      zoom.setAttribute("aria-label", item.name + "を拡大表示");
      image.alt = "";
      zoom.appendChild(image);
      media.appendChild(zoom);
    } else {
      media.appendChild(image);
    }
    article.appendChild(media);

    const name = document.createElement("h2");
    name.className = "stamp-card-name";
    name.textContent = item.name;
    article.appendChild(name);

    if (options.includeDescription && item.description) {
      const text = document.createElement("p");
      text.className = "stamp-card-text";
      text.textContent = item.description;
      article.appendChild(text);
    }

    if (options.includeStoreLink && item.url) {
      const store = document.createElement("p");
      store.className = "stamp-card-store";
      const link = document.createElement("a");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "LINE STOREで見る →";
      store.appendChild(link);
      article.appendChild(store);
    }

    const itemEl = document.createElement("li");
    itemEl.appendChild(article);
    return itemEl;
  }

  /**
   * @param {HTMLElement} listEl
   * @param {ReturnType<typeof normalizeItem>[]} items
   * @param {{ includeDescription: boolean, includeStoreLink: boolean, lightbox?: boolean }} options
   */
  function renderList(listEl, items, options) {
    listEl.replaceChildren();
    items.forEach(function (item) {
      listEl.appendChild(createCard(item, options));
    });
  }

  function initPage(items) {
    const listEl = pageRoot.querySelector("[data-line-stamps-list]");
    const messageEl = pageRoot.querySelector("[data-line-stamps-message]");
    if (!listEl) {
      return;
    }
    if (!items.length) {
      showMessage(messageEl, listEl, EMPTY_MESSAGE);
      return;
    }
    renderList(listEl, items, { includeDescription: true, includeStoreLink: true, lightbox: true });
    showList(messageEl, listEl);
  }

  function initHome(items) {
    const listEl = homeRoot.querySelector("[data-home-line-stamps-list]");
    const messageEl = homeRoot.querySelector("[data-home-line-stamps-message]");
    if (!listEl) {
      return;
    }
    const featured = items.slice(0, HOME_LIMIT);
    if (!featured.length) {
      showMessage(messageEl, listEl, EMPTY_MESSAGE);
      return;
    }
    renderList(listEl, featured, { includeDescription: false, includeStoreLink: false });
    showList(messageEl, listEl);
  }

  const dataUrl = (pageRoot && pageRoot.getAttribute("data-line-stamps-url"))
    || (homeRoot && homeRoot.getAttribute("data-line-stamps-url"))
    || DEFAULT_URL;

  if (pageRoot) {
    const messageEl = pageRoot.querySelector("[data-line-stamps-message]");
    const listEl = pageRoot.querySelector("[data-line-stamps-list]");
    showMessage(messageEl, listEl, LOADING_MESSAGE);
  }
  if (homeRoot) {
    const messageEl = homeRoot.querySelector("[data-home-line-stamps-message]");
    const listEl = homeRoot.querySelector("[data-home-line-stamps-list]");
    showMessage(messageEl, listEl, LOADING_MESSAGE);
  }

  fetch(dataUrl)
    .then(function (response) {
      if (!response.ok) {
        throw new Error("line-stamps.json " + response.status);
      }
      return response.json();
    })
    .then(function (raw) {
      const items = publishedItems(raw);
      if (pageRoot) {
        initPage(items);
      }
      if (homeRoot) {
        initHome(items);
      }
    })
    .catch(function () {
      if (pageRoot) {
        showMessage(
          pageRoot.querySelector("[data-line-stamps-message]"),
          pageRoot.querySelector("[data-line-stamps-list]"),
          ERROR_MESSAGE
        );
      }
      if (homeRoot) {
        showMessage(
          homeRoot.querySelector("[data-home-line-stamps-message]"),
          homeRoot.querySelector("[data-home-line-stamps-list]"),
          ERROR_MESSAGE
        );
      }
    });
})();
