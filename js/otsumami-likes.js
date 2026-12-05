/**
 * おつまみ日記！ブログ詳細のイイネ。
 * 永続識別子は workspace の content_id のみ。記事番号やURLスラッグは使わない。
 */
(function (global) {
  const LIKE_SITE_ID = "otsumami-nikki";
  const LIKE_SUBJECT_KIND = "post";
  const PUBLIC_LIKES_ENDPOINT =
    "https://static-site-cms-publish-worker.ashitanoyoake-cms.workers.dev/public/likes";
  const VISITOR_STORAGE_KEY = "otsumami-like-visitor-v1";
  const VISITOR_COOKIE_NAME = "otsumami_like_visitor";
  const MOCK_STATE_KEY = "otsumami-like-mock-state";
  const VISITOR_KEY_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const BOUNCE_MS = 150;
  const CROSSFADE_MS = 480;
  const REQUEST_TIMEOUT_MS = 8000;
  const VISITOR_MAX_AGE_SECONDS = 60 * 60 * 24 * 400;

  /**
   * @param {unknown} value
   * @returns {value is string}
   */
  function isLikeVisitorKey(value) {
    return typeof value === "string" && VISITOR_KEY_PATTERN.test(value);
  }

  /**
   * @param {unknown} value
   * @returns {boolean}
   */
  function isWorkspaceContentId(value) {
    if (typeof value !== "string") {
      return false;
    }

    if (value.length < 1 || value.length > 200 || value !== value.trim()) {
      return false;
    }

    if (value.includes("/") || value.includes("\\")) {
      return false;
    }

    for (let index = 0; index < value.length; index += 1) {
      const code = value.charCodeAt(index);
      if (code < 32 || code === 127) {
        return false;
      }
    }

    return true;
  }

  /**
   * @returns {string}
   */
  function createVisitorKey() {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      const generated = global.crypto.randomUUID();
      if (isLikeVisitorKey(generated)) {
        return generated;
      }
    }

    const bytes = global.crypto
      ? global.crypto.getRandomValues(new Uint8Array(16))
      : Uint8Array.from({ length: 16 }, function (_unused, index) {
          return (Date.now() + index * 17) % 256;
        });
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map(function (byte) {
      return byte.toString(16).padStart(2, "0");
    }).join("");
    return (
      hex.slice(0, 8) +
      "-" +
      hex.slice(8, 12) +
      "-" +
      hex.slice(12, 16) +
      "-" +
      hex.slice(16, 20) +
      "-" +
      hex.slice(20, 32)
    );
  }

  /**
   * @param {string} name
   * @returns {string | null}
   */
  function readCookie(name) {
    if (typeof document === "undefined") {
      return null;
    }

    const parts = ("; " + document.cookie).split("; " + name + "=");
    if (parts.length < 2) {
      return null;
    }

    const value = parts.pop();
    if (!value) {
      return null;
    }

    return decodeURIComponent(value.split(";")[0] || "") || null;
  }

  /**
   * @param {string} name
   * @param {string} value
   */
  function writeCookie(name, value) {
    if (typeof document === "undefined") {
      return;
    }

    const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
    document.cookie =
      name +
      "=" +
      encodeURIComponent(value) +
      "; Path=/; Max-Age=" +
      VISITOR_MAX_AGE_SECONDS +
      "; SameSite=Lax" +
      secure;
  }

  /**
   * @returns {string}
   */
  function readStoredVisitorKey() {
    try {
      if (global.localStorage) {
        const stored = global.localStorage.getItem(VISITOR_STORAGE_KEY);
        if (isLikeVisitorKey(stored)) {
          return stored;
        }
      }
    } catch (_error) {
      /* private mode */
    }

    const fromCookie = readCookie(VISITOR_COOKIE_NAME);
    if (isLikeVisitorKey(fromCookie)) {
      return fromCookie;
    }

    return "";
  }

  /**
   * @param {string} visitorKey
   */
  function persistVisitorKey(visitorKey) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(VISITOR_STORAGE_KEY, visitorKey);
      }
    } catch (_error) {
      /* private mode */
    }

    writeCookie(VISITOR_COOKIE_NAME, visitorKey);
  }

  /**
   * @returns {string}
   */
  function getOrCreateVisitorKey() {
    const existing = readStoredVisitorKey();
    if (existing) {
      persistVisitorKey(existing);
      return existing;
    }

    const created = createVisitorKey();
    persistVisitorKey(created);
    return created;
  }

  /**
   * @returns {boolean}
   */
  function isLocalPreviewHost() {
    if (typeof location === "undefined") {
      return false;
    }

    return location.hostname === "127.0.0.1" || location.hostname === "localhost";
  }

  /**
   * @param {unknown} data
   * @param {string} subjectId
   * @returns {{ ok: true, likeCount: number, liked: boolean } | { ok: false, missing?: boolean }}
   */
  function parsePublicGetResponse(data, subjectId) {
    if (!data || typeof data !== "object" || Array.isArray(data) || data.ok !== true) {
      return { ok: false };
    }

    if (!Array.isArray(data.likes)) {
      return { ok: false };
    }

    const row = data.likes.find(function (item) {
      return item && typeof item === "object" && item.subjectId === subjectId;
    });

    if (!row) {
      return { ok: false, missing: true };
    }

    if (typeof row.likeCount !== "number" || !Number.isFinite(row.likeCount) || row.likeCount < 0) {
      return { ok: false };
    }

    return {
      ok: true,
      likeCount: row.likeCount,
      liked: row.liked === true,
    };
  }

  /**
   * @param {unknown} data
   * @param {string} subjectId
   * @returns {{ ok: true, likeCount: number, alreadyLiked: boolean } | { ok: false }}
   */
  function parsePublicPostResponse(data, subjectId) {
    if (!data || typeof data !== "object" || Array.isArray(data) || data.ok !== true) {
      return { ok: false };
    }

    if (data.subjectId !== subjectId) {
      return { ok: false };
    }

    if (typeof data.likeCount !== "number" || !Number.isFinite(data.likeCount) || data.likeCount < 0) {
      return { ok: false };
    }

    if (typeof data.alreadyLiked !== "boolean") {
      return { ok: false };
    }

    return {
      ok: true,
      likeCount: data.likeCount,
      alreadyLiked: data.alreadyLiked,
    };
  }

  /**
   * @returns {Record<string, { likeCount: number, voters: string[] }>}
   */
  function readMockState() {
    try {
      const raw = global.sessionStorage ? global.sessionStorage.getItem(MOCK_STATE_KEY) : null;
      if (!raw) {
        return {};
      }

      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (_error) {
      return {};
    }
  }

  /**
   * @param {Record<string, { likeCount: number, voters: string[] }>} state
   */
  function writeMockState(state) {
    try {
      if (global.sessionStorage) {
        global.sessionStorage.setItem(MOCK_STATE_KEY, JSON.stringify(state));
      }
    } catch (_error) {
      /* ignore */
    }
  }

  /**
   * @returns {string}
   */
  function mockScenario() {
    if (typeof location === "undefined") {
      return "ok";
    }

    const raw = new URLSearchParams(location.search).get("mock");
    return raw && raw.length > 0 ? raw : "ok";
  }

  /**
   * @param {number} ms
   * @returns {Promise<void>}
   */
  function wait(ms) {
    return new Promise(function (resolve) {
      global.setTimeout(resolve, ms);
    });
  }

  /**
   * @param {string} subjectId
   * @param {string} visitorKey
   * @param {"get" | "post"} method
   */
  async function mockRequest(subjectId, visitorKey, method) {
    const scenario = mockScenario();
    const state = readMockState();
    const current = state[subjectId] || { likeCount: 3, voters: [] };

    if (scenario === "slow-post" && method === "post") {
      await wait(1200);
    }

    if (scenario === "timeout-post" && method === "post") {
      await wait(REQUEST_TIMEOUT_MS + 200);
      throw new Error("timeout");
    }

    if (scenario === "fail-get" && method === "get") {
      throw new Error("mock-get-failed");
    }

    if (scenario === "fail-post" && method === "post") {
      throw new Error("mock-post-failed");
    }

    if (scenario === "fail-post-once" && method === "post") {
      if (!state.__failedOnce) {
        state.__failedOnce = true;
        writeMockState(state);
        throw new Error("mock-post-failed-once");
      }
    }

    if (method === "get") {
      const liked = scenario === "already" || current.voters.indexOf(visitorKey) !== -1;
      return {
        ok: true,
        siteId: LIKE_SITE_ID,
        subjectKind: LIKE_SUBJECT_KIND,
        likes: [
          {
            subjectId: subjectId,
            likeCount: current.likeCount,
            liked: liked,
          },
        ],
      };
    }

    const alreadyLiked = current.voters.indexOf(visitorKey) !== -1;
    if (!alreadyLiked) {
      current.voters.push(visitorKey);
      current.likeCount += 1;
    }

    state[subjectId] = current;
    writeMockState(state);

    return {
      ok: true,
      siteId: LIKE_SITE_ID,
      subjectKind: LIKE_SUBJECT_KIND,
      subjectId: subjectId,
      likeCount: current.likeCount,
      alreadyLiked: alreadyLiked,
    };
  }

  /**
   * @param {string} url
   * @param {RequestInit} options
   */
  async function fetchWithTimeout(url, options) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = global.setTimeout(function () {
      if (controller) {
        controller.abort();
      }
    }, REQUEST_TIMEOUT_MS);

    try {
      return await fetch(url, controller ? Object.assign({}, options, { signal: controller.signal }) : options);
    } finally {
      global.clearTimeout(timer);
    }
  }

  /**
   * @param {HTMLElement} root
   * @param {string} visitorKey
   * @param {"get" | "post"} method
   */
  async function requestLikes(root, visitorKey, method) {
    const subjectId = root.getAttribute("data-like-subject-id") || "";
    const useMock = root.getAttribute("data-like-mock") === "true" && isLocalPreviewHost();

    if (useMock) {
      return mockRequest(subjectId, visitorKey, method);
    }

    const endpoint = (root.getAttribute("data-like-endpoint") || PUBLIC_LIKES_ENDPOINT).trim();
    if (!endpoint) {
      throw new Error("missing-endpoint");
    }

    if (method === "get") {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("siteId", LIKE_SITE_ID);
      url.searchParams.set("subjectKind", LIKE_SUBJECT_KIND);
      url.searchParams.set("ids", subjectId);
      const response = await fetchWithTimeout(url.toString(), {
        method: "GET",
        headers: {
          Accept: "application/json",
          "X-Like-Visitor": visitorKey,
        },
      });
      return response.json();
    }

    const response = await fetchWithTimeout(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Like-Visitor": visitorKey,
      },
      body: JSON.stringify({
        siteId: LIKE_SITE_ID,
        subjectKind: LIKE_SUBJECT_KIND,
        subjectId: subjectId,
        visitorKey: visitorKey,
      }),
    });
    return response.json();
  }

  /**
   * @param {HTMLElement} root
   */
  function ensureMarkup(root) {
    if (root.querySelector(".otsumami-like__button")) {
      return;
    }

    const assetBase = (root.getAttribute("data-like-asset-base") || "images/like").replace(/\/$/, "");
    root.classList.add("otsumami-like");
    root.innerHTML =
      '<button type="button" class="otsumami-like__button" aria-pressed="false" aria-label="イイネする">' +
      '<span class="otsumami-like__frame">' +
      '<img class="otsumami-like__image otsumami-like__image--before" src="' +
      assetBase +
      '/like-before.png" alt="" width="120" height="120" decoding="async" draggable="false">' +
      '<img class="otsumami-like__image otsumami-like__image--after" src="' +
      assetBase +
      '/like-after.png" alt="" width="120" height="120" decoding="async" draggable="false">' +
      "</span></button>" +
      '<p class="otsumami-like__status" data-like-status role="status"></p>';
  }

  /**
   * @returns {boolean}
   */
  function prefersReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  /**
   * @param {HTMLImageElement | null} image
   * @returns {Promise<void>}
   */
  async function waitForDecodedImage(image) {
    if (!(image instanceof HTMLImageElement)) {
      return;
    }

    try {
      if (typeof image.decode === "function") {
        await image.decode();
        return;
      }
    } catch (_error) {
      /* デコード失敗でも非表示のままにしない */
    }

    if (image.complete) {
      return;
    }

    await new Promise(function (resolve) {
      function done() {
        image.removeEventListener("load", done);
        image.removeEventListener("error", done);
        resolve();
      }

      image.addEventListener("load", done);
      image.addEventListener("error", done);
    });
  }

  /**
   * @param {HTMLElement} root
   */
  function mountLike(root) {
    if (root.getAttribute("data-like-mock") === "true" && isLocalPreviewHost() && typeof location !== "undefined") {
      const queryId = new URLSearchParams(location.search).get("id");
      if (isWorkspaceContentId(queryId)) {
        root.setAttribute("data-like-subject-id", queryId);
      }
    }

    const subjectId = root.getAttribute("data-like-subject-id") || "";
    const siteId = root.getAttribute("data-like-site-id") || root.getAttribute("data-like-site") || LIKE_SITE_ID;
    const subjectKind = root.getAttribute("data-like-subject-kind") || LIKE_SUBJECT_KIND;

    if (siteId !== LIKE_SITE_ID || subjectKind !== LIKE_SUBJECT_KIND || !isWorkspaceContentId(subjectId)) {
      root.hidden = true;
      return;
    }

    ensureMarkup(root);
    const button = root.querySelector(".otsumami-like__button");
    const statusEl = root.querySelector("[data-like-status]");
    if (!(button instanceof HTMLButtonElement) || !(statusEl instanceof HTMLElement)) {
      root.hidden = true;
      return;
    }

    root.hidden = false;
    root.classList.remove("is-ready");
    button.disabled = true;
    button.setAttribute("aria-busy", "true");

    const visitorKey = getOrCreateVisitorKey();
    let pending = false;
    let thanked = false;
    let bounceTimer = 0;
    let lastLikeCount = null;
    const beforeImage = root.querySelector(".otsumami-like__image--before");
    const afterImage = root.querySelector(".otsumami-like__image--after");

    function setStatus(text) {
      statusEl.textContent = text;
    }

    /**
     * 件数は画面に出さない。取得・保存の結果だけ保持する。
     * @param {number} count
     */
    function rememberCount(count) {
      lastLikeCount = count;
    }

    /**
     * @param {boolean} disabled
     */
    function setBusy(disabled) {
      button.disabled = disabled || thanked;
      button.setAttribute("aria-busy", pending ? "true" : "false");
    }

    /**
     * @param {boolean} withMorph
     */
    function showThanked(withMorph) {
      thanked = true;
      root.classList.add("is-thanked");
      button.setAttribute("aria-pressed", "true");
      button.setAttribute("aria-label", "イイネ済み");
      button.disabled = true;
      pending = false;
      setBusy(true);
      setStatus("");

      if (withMorph && !prefersReducedMotion()) {
        root.classList.add("is-morphing");
        global.setTimeout(function () {
          root.classList.remove("is-morphing");
        }, CROSSFADE_MS);
      }
    }

    function playBounce() {
      if (prefersReducedMotion()) {
        return;
      }

      root.classList.remove("is-bouncing");
      void root.offsetWidth;
      root.classList.add("is-bouncing");
      if (bounceTimer) {
        global.clearTimeout(bounceTimer);
      }
      bounceTimer = global.setTimeout(function () {
        root.classList.remove("is-bouncing");
        bounceTimer = 0;
      }, BOUNCE_MS);
    }

    /**
     * @param {boolean} liked
     */
    async function revealIllustration(liked) {
      await waitForDecodedImage(liked ? afterImage : beforeImage);
      root.classList.add("is-ready");
      pending = false;
      setBusy(false);
    }

    async function loadCount() {
      try {
        const data = await requestLikes(root, visitorKey, "get");
        const parsed = parsePublicGetResponse(data, subjectId);
        if (!parsed.ok) {
          if (parsed.missing) {
            setStatus("いまは投票できません");
            await revealIllustration(false);
            button.disabled = true;
            return;
          }
          setStatus("読み込めませんでした");
          await revealIllustration(false);
          return;
        }

        rememberCount(parsed.likeCount);
        setStatus("");
        if (parsed.liked) {
          showThanked(false);
          await revealIllustration(true);
          return;
        }

        await revealIllustration(false);
      } catch (_error) {
        setStatus("読み込めませんでした");
        await revealIllustration(false);
      }
    }

    async function vote() {
      if (pending || thanked) {
        return;
      }

      pending = true;
      setBusy(true);
      setStatus("");
      playBounce();

      try {
        const data = await requestLikes(root, visitorKey, "post");
        const parsed = parsePublicPostResponse(data, subjectId);
        if (!parsed.ok) {
          throw new Error("invalid-post");
        }

        rememberCount(parsed.likeCount);
        if (prefersReducedMotion()) {
          showThanked(false);
          return;
        }

        showThanked(true);
      } catch (_error) {
        pending = false;
        setBusy(false);
        setStatus("送信できませんでした。もう一度お試しください");
      }
    }

    button.addEventListener("click", function () {
      vote();
    });

    loadCount();
  }

  function mountAll() {
    if (typeof document === "undefined") {
      return;
    }

    const roots = document.querySelectorAll("[data-otsumami-like]");
    for (let index = 0; index < roots.length; index += 1) {
      const root = roots[index];
      if (root instanceof HTMLElement) {
        mountLike(root);
      }
    }
  }

  const api = {
    LIKE_SITE_ID: LIKE_SITE_ID,
    LIKE_SUBJECT_KIND: LIKE_SUBJECT_KIND,
    PUBLIC_LIKES_ENDPOINT: PUBLIC_LIKES_ENDPOINT,
    BOUNCE_MS: BOUNCE_MS,
    CROSSFADE_MS: CROSSFADE_MS,
    isLikeVisitorKey: isLikeVisitorKey,
    isWorkspaceContentId: isWorkspaceContentId,
    createVisitorKey: createVisitorKey,
    parsePublicGetResponse: parsePublicGetResponse,
    parsePublicPostResponse: parsePublicPostResponse,
    isLocalPreviewHost: isLocalPreviewHost,
    mountAll: mountAll,
  };

  global.OtsumamiLikes = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", mountAll);
    } else {
      mountAll();
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
