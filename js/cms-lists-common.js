/**
 * CMS一覧用の共通処理
 * posts-index.json / works-index.json を安全に読む。
 */
(function (global) {
  const POSTS_INDEX_URL = "data/posts/posts-index.json";
  const WORKS_INDEX_URL = "data/works/works-index.json";
  const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
  const PRODUCTION_FIELDS = [
    { key: "year", label: "制作年" },
    { key: "client", label: "クライアント" },
    { key: "medium", label: "媒体" },
    { key: "role", label: "担当" },
    { key: "materials", label: "使用画材・ソフト" },
  ];

  /**
   * @param {string} value
   * @returns {string}
   */
  function formatPublishDate(value) {
    const trimmed = value.trim();
    const match = DATE_PATTERN.exec(trimmed);

    if (!match) {
      return trimmed;
    }

    return `${match[1]}.${match[2]}.${match[3]}`;
  }

  /**
   * @param {string} slug
   * @returns {boolean}
   */
  function isSafeSlug(slug) {
    const trimmed = slug.trim();

    if (!trimmed) {
      return false;
    }

    if (
      trimmed.includes("..") ||
      trimmed.includes("/") ||
      trimmed.includes("\\") ||
      trimmed.includes(":") ||
      trimmed.includes("?") ||
      trimmed.includes("#")
    ) {
      return false;
    }

    return true;
  }

  /**
   * @param {string} slug
   * @param {"blog" | "works"} kind
   * @returns {string | null}
   */
  function buildEntryHref(slug, kind) {
    if (!isSafeSlug(slug)) {
      return null;
    }

    return `/${kind}/${encodeURIComponent(slug.trim())}.html`;
  }

  /**
   * @param {unknown} imageValue
   * @returns {string | null}
   */
  function resolveSiteImageSrc(imageValue) {
    if (typeof imageValue !== "string") {
      return null;
    }

    const trimmed = imageValue.trim();

    if (!trimmed) {
      return null;
    }

    const lower = trimmed.toLowerCase();

    if (
      lower.startsWith("data:") ||
      lower.startsWith("blob:") ||
      lower.startsWith("javascript:") ||
      lower.startsWith("http:") ||
      lower.startsWith("https:") ||
      lower.startsWith("//")
    ) {
      return null;
    }

    if (trimmed.includes("..") || trimmed.includes("\\") || trimmed.includes(":")) {
      return null;
    }

    if (trimmed.startsWith("/images/") || trimmed.startsWith("images/")) {
      return trimmed;
    }

    return null;
  }

  /**
   * @param {unknown} value
   * @returns {string}
   */
  function readTextValue(value) {
    if (typeof value === "string") {
      return value.trim();
    }

    if (Array.isArray(value)) {
      return value
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean)
        .join("、");
    }

    return "";
  }

  /**
   * @param {Record<string, unknown>} raw
   * @returns {{ label: string, text: string }[]}
   */
  function readProductionFields(raw) {
    const source =
      raw.productionInfo && typeof raw.productionInfo === "object" && !Array.isArray(raw.productionInfo)
        ? /** @type {Record<string, unknown>} */ (raw.productionInfo)
        : raw;

    /** @type {{ label: string, text: string }[]} */
    const fields = [];

    PRODUCTION_FIELDS.forEach((field) => {
      const text = readTextValue(source[field.key]);

      if (text) {
        fields.push({ label: field.label, text });
      }
    });

    return fields;
  }

  /**
   * @param {unknown} entry
   * @returns {{
   *   title: string,
   *   href: string,
   *   publishDate: string,
   *   dateLabel: string,
   *   category: string,
   *   excerpt: string,
   *   imageSrc: string | null,
   *   slug: string
   * } | null}
   */
  function normalizePostEntry(entry) {
    if (!entry || typeof entry !== "object") {
      return null;
    }

    const raw = /** @type {Record<string, unknown>} */ (entry);
    const title = readTextValue(raw.title);
    const slug = typeof raw.slug === "string" ? raw.slug : "";
    const href = buildEntryHref(slug, "blog");
    const publishDate = typeof raw.publishDate === "string" ? raw.publishDate.trim() : "";

    if (!title || !href || !publishDate) {
      return null;
    }

    return {
      title,
      href,
      publishDate,
      dateLabel: formatPublishDate(publishDate),
      category: readTextValue(raw.category),
      excerpt: readTextValue(raw.excerpt),
      imageSrc: resolveSiteImageSrc(raw.thumbnail),
      slug: slug.trim(),
    };
  }

  /**
   * @param {Record<string, unknown>} raw
   * @returns {boolean}
   */
  function isUnpublishedWork(raw) {
    if (raw.published === false) {
      return true;
    }

    const status = readTextValue(raw.status).toLowerCase();
    return status === "draft" || status === "trash";
  }

  /**
   * @param {unknown} value
   * @returns {string}
   */
  function normalizePublishDateKey(value) {
    if (typeof value !== "string") {
      return "";
    }

    const trimmed = value.trim();
    return DATE_PATTERN.test(trimmed) ? trimmed : "";
  }

  /**
   * 公開日の新しい順。同一日は works-index.json の後ろほど先（配列順の安定キー。登録時刻フィールドはない）。
   * 更新日時は使わない。不正・欠損の公開日は最古扱い。
   * @param {{ publishDate?: string, sourceIndex?: number, slug?: string, title?: string }} a
   * @param {{ publishDate?: string, sourceIndex?: number, slug?: string, title?: string }} b
   * @returns {number}
   */
  function compareWorksNewestFirst(a, b) {
    const dateA = normalizePublishDateKey(a.publishDate);
    const dateB = normalizePublishDateKey(b.publishDate);

    if (dateA !== dateB) {
      if (!dateA) {
        return 1;
      }

      if (!dateB) {
        return -1;
      }

      return dateB.localeCompare(dateA);
    }

    const indexA = Number.isInteger(a.sourceIndex) ? a.sourceIndex : 0;
    const indexB = Number.isInteger(b.sourceIndex) ? b.sourceIndex : 0;

    if (indexA !== indexB) {
      return indexB - indexA;
    }

    const slugCmp = (a.slug || "").localeCompare(b.slug || "", "ja");

    if (slugCmp !== 0) {
      return slugCmp;
    }

    return (a.title || "").localeCompare(b.title || "", "ja");
  }

  /**
   * @param {{ publishDate?: string, sourceIndex?: number, slug?: string, title?: string }} a
   * @param {{ publishDate?: string, sourceIndex?: number, slug?: string, title?: string }} b
   * @returns {number}
   */
  function compareWorksOldestFirst(a, b) {
    return compareWorksNewestFirst(b, a);
  }

  /**
   * 新しい順の配列から先頭N件を返す。
   * @param {unknown[]} works
   * @param {number} [limit]
   * @returns {unknown[]}
   */
  function selectHomeWorks(works, limit) {
    if (!Array.isArray(works) || works.length === 0) {
      return [];
    }

    const size = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 3;
    return works.slice(0, size);
  }

  /**
   * @param {{ publishDate?: string, sourceIndex?: number, slug?: string, title?: string }} a
   * @param {{ publishDate?: string, sourceIndex?: number, slug?: string, title?: string }} b
   * @returns {number}
   */
  function comparePostsNewestFirst(a, b) {
    const dateA = normalizePublishDateKey(a.publishDate);
    const dateB = normalizePublishDateKey(b.publishDate);

    if (dateA !== dateB) {
      if (!dateA) {
        return 1;
      }

      if (!dateB) {
        return -1;
      }

      return dateB.localeCompare(dateA);
    }

    const indexA = Number.isInteger(a.sourceIndex) ? a.sourceIndex : 0;
    const indexB = Number.isInteger(b.sourceIndex) ? b.sourceIndex : 0;

    if (indexA !== indexB) {
      return indexA - indexB;
    }

    return (a.slug || "").localeCompare(b.slug || "", "ja");
  }

  /**
   * @param {unknown} entry
   * @returns {{
   *   title: string,
   *   href: string,
   *   publishDate: string,
   *   category: string,
   *   summary: string,
   *   imageSrc: string | null,
   *   productionFields: { label: string, text: string }[],
   *   slug: string
   * } | null}
   */
  function normalizeWorkEntry(entry) {
    if (!entry || typeof entry !== "object") {
      return null;
    }

    const raw = /** @type {Record<string, unknown>} */ (entry);

    if (isUnpublishedWork(raw)) {
      return null;
    }

    const title = readTextValue(raw.title);
    const slug = typeof raw.slug === "string" ? raw.slug : "";
    const href = buildEntryHref(slug, "works");

    if (!title || !href) {
      return null;
    }

    const publishDate = typeof raw.publishDate === "string" ? raw.publishDate.trim() : "";

    return {
      title,
      href,
      publishDate,
      category: readTextValue(raw.category),
      summary: readTextValue(raw.summary),
      imageSrc: resolveSiteImageSrc(raw.featuredImage),
      productionFields: readProductionFields(raw),
      slug: slug.trim(),
    };
  }

  /**
   * @param {unknown} data
   * @param {string} label
   * @param {(entry: unknown, index: number) => unknown} normalize
   * @returns {unknown[] | null}
   */
  function parseIndexArray(data, label, normalize) {
    if (!Array.isArray(data)) {
      console.error(`[${label}] index JSON is not an array`, data);
      return null;
    }

    /** @type {unknown[]} */
    const items = [];

    data.forEach((entry, index) => {
      const normalized = normalize(entry, index);

      if (normalized) {
        items.push(normalized);
        return;
      }

      console.warn(`[${label}] skipped invalid index entry`, index, entry);
    });

    return items;
  }

  /**
   * @param {unknown} data
   * @returns {ReturnType<typeof normalizePostEntry>[] | null}
   */
  function parsePostsIndex(data) {
    if (!Array.isArray(data)) {
      console.error("[blog-list] index JSON is not an array", data);
      return null;
    }

    /** @type {NonNullable<ReturnType<typeof normalizePostEntry>>[]} */
    const items = [];

    data.forEach((entry, index) => {
      const normalized = normalizePostEntry(entry);

      if (normalized) {
        items.push({ ...normalized, sourceIndex: index });
        return;
      }

      console.warn("[blog-list] skipped invalid index entry", index, entry);
    });

    return items.slice().sort(comparePostsNewestFirst);
  }

  /**
   * @param {unknown} data
   * @returns {ReturnType<typeof normalizeWorkEntry>[] | null}
   */
  function parseWorksIndex(data) {
    if (!Array.isArray(data)) {
      console.error("[works-list] index JSON is not an array", data);
      return null;
    }

    /** @type {NonNullable<ReturnType<typeof normalizeWorkEntry>>[]} */
    const items = [];

    data.forEach((entry, index) => {
      if (entry && typeof entry === "object" && !Array.isArray(entry) && isUnpublishedWork(/** @type {Record<string, unknown>} */ (entry))) {
        return;
      }

      const normalized = normalizeWorkEntry(entry);

      if (normalized) {
        items.push({ ...normalized, sourceIndex: index });
        return;
      }

      console.warn("[works-list] skipped invalid index entry", index, entry);
    });

    return items.slice().sort(compareWorksNewestFirst);
  }

  /**
   * @param {string} relativePath
   * @param {string} label
   * @returns {Promise<{ ok: true, data: unknown, missing: boolean } | { ok: false }>}
   */
  async function fetchIndexJson(relativePath, label) {
    const url = new URL(relativePath, global.location.href).href;

    try {
      const response = await fetch(url, { cache: "no-cache" });

      if (response.status === 404) {
        console.warn(`[${label}] ${relativePath} is not present yet`);
        return { ok: true, data: [], missing: true };
      }

      if (!response.ok) {
        console.error(`[${label}] failed to fetch ${relativePath}`, response.status);
        return { ok: false };
      }

      try {
        const data = await response.json();
        return { ok: true, data, missing: false };
      } catch (error) {
        console.error(`[${label}] failed to parse ${relativePath}`, error);
        return { ok: false };
      }
    } catch (error) {
      console.error(`[${label}] failed to load ${relativePath}`, error);
      return { ok: false };
    }
  }

  /**
   * @param {string} label
   * @returns {Promise<{ ok: true, data: unknown, missing: boolean } | { ok: false }>}
   */
  function fetchPostsIndex(label) {
    return fetchIndexJson(POSTS_INDEX_URL, label);
  }

  /**
   * @param {string} label
   * @returns {Promise<{ ok: true, data: unknown, missing: boolean } | { ok: false }>}
   */
  function fetchWorksIndex(label) {
    return fetchIndexJson(WORKS_INDEX_URL, label);
  }

  const api = {
    fetchPostsIndex,
    fetchWorksIndex,
    parsePostsIndex,
    parseWorksIndex,
    normalizeWorkEntry,
    compareWorksOldestFirst,
    compareWorksNewestFirst,
    comparePostsNewestFirst,
    selectHomeWorks,
  };

  global.CmsLists = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
