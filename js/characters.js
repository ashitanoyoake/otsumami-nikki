/**
 * 登場人物データ（data/characters.json）をホームと登場人物ページで共用する。
 */
(function () {
  const DATA_URL = new URL("data/characters.json?v=5", window.location.href).href;
  const HOME_LIMIT = 2;
  const switcherRoot = document.querySelector("[data-character-switcher]");
  const homeRoot = document.querySelector("[data-home-characters]");

  if (!switcherRoot && !homeRoot) {
    return;
  }

  /**
   * @param {unknown} bio
   * @returns {string[]}
   */
  function normalizeBio(bio) {
    if (Array.isArray(bio)) {
      return bio.map(function (line) {
        return String(line).trim();
      }).filter(Boolean);
    }
    if (typeof bio === "string" && bio.trim()) {
      return [bio.trim()];
    }
    return [];
  }

  /**
   * @param {unknown} item
   * @returns {{
   *   id: string,
   *   name: string,
   *   bio: string[],
   *   image: string,
   *   thumbnail: string,
   *   order: number,
   *   showOnHome: boolean
   * } | null}
   */
  function normalizeCharacter(item) {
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
    const thumbnail = typeof row.thumbnail === "string" && row.thumbnail.trim()
      ? row.thumbnail.trim()
      : image;
    const order = Number(row.order);
    return {
      id: id,
      name: name,
      bio: normalizeBio(row.bio),
      image: image,
      thumbnail: thumbnail,
      order: Number.isFinite(order) ? order : 0,
      showOnHome: row.showOnHome === true
    };
  }

  /**
   * @param {unknown} data
   */
  function normalizeData(data) {
    if (!data || typeof data !== "object") {
      throw new Error("invalid characters data");
    }
    const source = /** @type {Record<string, unknown>} */ (data);
    const comingSoonSource = source.comingSoon && typeof source.comingSoon === "object"
      ? /** @type {Record<string, unknown>} */ (source.comingSoon)
      : {};
    const characters = Array.isArray(source.characters)
      ? source.characters.map(normalizeCharacter).filter(Boolean)
      : [];
    characters.sort(function (a, b) {
      return a.order - b.order;
    });
    return {
      comingSoon: {
        visible: comingSoonSource.visible !== false,
        label: typeof comingSoonSource.label === "string" && comingSoonSource.label.trim()
          ? comingSoonSource.label.trim()
          : "Coming Soon…",
        mark: typeof comingSoonSource.mark === "string" && comingSoonSource.mark.trim()
          ? comingSoonSource.mark.trim()
          : "?"
      },
      characters: characters
    };
  }

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /**
   * @param {HTMLElement} container
   * @param {string[]} lines
   */
  function renderBio(container, lines) {
    container.replaceChildren();
    lines.forEach(function (line) {
      const p = document.createElement("p");
      p.textContent = line;
      container.appendChild(p);
    });
    container.hidden = lines.length === 0;
  }

  /**
   * @param {HTMLElement} listEl
   * @param {ReturnType<typeof normalizeCharacter>[]} characters
   */
  function renderHome(listEl, characters) {
    const featured = characters.filter(function (character) {
      return character.showOnHome;
    }).slice(0, HOME_LIMIT);

    if (!featured.length) {
      return;
    }

    listEl.replaceChildren();
    featured.forEach(function (character) {
      const item = document.createElement("li");
      const article = document.createElement("article");
      article.className = "character-card";

      const image = document.createElement("img");
      image.src = character.image;
      image.alt = character.name + "のイラスト";
      image.className = "character-card-image is-landing";
      image.width = 160;
      image.height = 160;

      const name = document.createElement("p");
      name.className = "character-card-name";
      name.textContent = character.name;

      article.appendChild(image);
      article.appendChild(name);

      item.appendChild(article);
      listEl.appendChild(item);
    });
  }

  /**
   * @param {HTMLElement} root
   * @param {ReturnType<typeof normalizeData>} data
   */
  function initSwitcher(root, data) {
    const stage = root.querySelector("[data-character-stage]");
    const imageEl = root.querySelector("[data-character-image]");
    const nameEl = root.querySelector("[data-character-name]");
    const bioEl = root.querySelector("[data-character-bio]");
    const pickerEl = root.querySelector("[data-character-picker]");
    const characters = data.characters;

    if (!stage || !imageEl || !nameEl || !bioEl || !pickerEl || !characters.length) {
      return;
    }

    let selectedId = characters[0].id;
    let landingToken = 0;
    const ILLUSTRATION_SCROLL_GAP = 12;

    /**
     * @param {HTMLImageElement} img
     * @returns {Promise<void>}
     */
    function whenImageReady(img) {
      if (img.complete && img.naturalWidth > 0) {
        return Promise.resolve();
      }
      return new Promise(function (resolve) {
        const done = function () {
          img.removeEventListener("load", done);
          img.removeEventListener("error", done);
          resolve();
        };
        img.addEventListener("load", done);
        img.addEventListener("error", done);
      });
    }

    function illustrationFrame() {
      return imageEl.closest(".character-stage-frame") || imageEl;
    }

    function stickyHeaderOffset() {
      const header = document.querySelector(".site-header");
      if (!header) {
        return ILLUSTRATION_SCROLL_GAP;
      }
      const position = window.getComputedStyle(header).position;
      if (position !== "sticky" && position !== "fixed") {
        return ILLUSTRATION_SCROLL_GAP;
      }
      return Math.ceil(header.getBoundingClientRect().height) + ILLUSTRATION_SCROLL_GAP;
    }

    function isIllustrationFullyInView() {
      const rect = illustrationFrame().getBoundingClientRect();
      if (rect.height <= 0 || rect.width <= 0) {
        return true;
      }
      const topLimit = stickyHeaderOffset();
      return rect.top >= topLimit - 1 && rect.bottom <= window.innerHeight + 1;
    }

    function illustrationScrollTop() {
      const top = window.pageYOffset + illustrationFrame().getBoundingClientRect().top - stickyHeaderOffset();
      return Math.max(0, Math.round(top));
    }

    /**
     * @param {number} distance
     * @returns {number}
     */
    function scrollDurationMs(distance) {
      const d = Math.abs(distance);
      if (d < 48) {
        return 320;
      }
      if (d < 220) {
        return 320 + (d - 48) / 172 * 330;
      }
      if (d < 560) {
        return 650 + (d - 220) / 340 * 150;
      }
      return 800;
    }

    /**
     * @param {number} t
     * @returns {number}
     */
    function easeOutCubic(t) {
      return 1 - Math.pow(1 - t, 3);
    }

    /**
     * @param {number} token
     * @returns {Promise<void>}
     */
    function bringIllustrationIntoView(token) {
      if (isIllustrationFullyInView()) {
        return Promise.resolve();
      }
      const dest = illustrationScrollTop();
      const from = window.pageYOffset;
      const delta = dest - from;
      if (Math.abs(delta) < 2) {
        return Promise.resolve();
      }
      if (prefersReducedMotion()) {
        window.scrollTo(0, dest);
        return Promise.resolve();
      }
      return new Promise(function (resolve) {
        let settled = false;
        let rafId = 0;
        let interruptTimer = 0;
        const duration = scrollDurationMs(delta);
        const started = performance.now();

        function finish() {
          if (settled) {
            return;
          }
          settled = true;
          window.cancelAnimationFrame(rafId);
          window.removeEventListener("wheel", finish, true);
          window.removeEventListener("touchmove", finish, true);
          window.clearTimeout(interruptTimer);
          resolve();
        }

        function tick(now) {
          if (settled || token !== landingToken) {
            finish();
            return;
          }
          const t = Math.min(1, (now - started) / duration);
          window.scrollTo(0, from + delta * easeOutCubic(t));
          if (t < 1) {
            rafId = window.requestAnimationFrame(tick);
            return;
          }
          window.scrollTo(0, dest);
          finish();
        }

        interruptTimer = window.setTimeout(function () {
          if (settled) {
            return;
          }
          window.addEventListener("wheel", finish, { passive: true, capture: true });
          window.addEventListener("touchmove", finish, { passive: true, capture: true });
        }, 80);

        rafId = window.requestAnimationFrame(tick);
        if (token !== landingToken) {
          finish();
        }
      });
    }

    /**
     * @param {number} token
     */
    function playLanding(token) {
      if (token !== landingToken || prefersReducedMotion()) {
        return;
      }
      imageEl.classList.remove("is-landing");
      void imageEl.offsetWidth;
      imageEl.classList.add("is-landing");
    }

    /**
     * @param {ReturnType<typeof normalizeCharacter>} character
     * @param {boolean} animate
     */
    function applyCharacter(character, animate) {
      const token = ++landingToken;
      nameEl.textContent = character.name;
      renderBio(bioEl, character.bio);
      imageEl.alt = character.name + "のイラスト";

      if (imageEl.getAttribute("src") !== character.image) {
        imageEl.classList.remove("is-landing");
        imageEl.src = character.image;
      }

      if (!animate) {
        return;
      }

      imageEl.classList.remove("is-landing");
      whenImageReady(imageEl).then(function () {
        if (token !== landingToken) {
          return null;
        }
        return bringIllustrationIntoView(token);
      }).then(function () {
        playLanding(token);
      });
    }

    function updatePickerState() {
      pickerEl.querySelectorAll("[data-character-id]").forEach(function (button) {
        const selected = button.getAttribute("data-character-id") === selectedId;
        button.setAttribute("aria-checked", selected ? "true" : "false");
        button.classList.toggle("is-selected", selected);
        button.tabIndex = selected ? 0 : -1;
      });
    }

    /**
     * @param {string} id
     * @param {boolean} userInitiated
     */
    function selectCharacter(id, userInitiated) {
      const character = characters.find(function (item) {
        return item.id === id;
      });
      if (!character) {
        return;
      }
      if (character.id === selectedId) {
        return;
      }
      selectedId = character.id;
      updatePickerState();
      applyCharacter(character, userInitiated);
    }

    pickerEl.replaceChildren();
    characters.forEach(function (character, index) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "character-picker-button";
      button.setAttribute("role", "radio");
      button.setAttribute("data-character-id", character.id);
      button.setAttribute("aria-label", character.name);

      const thumb = document.createElement("img");
      thumb.src = character.thumbnail;
      thumb.alt = "";
      thumb.className = "character-picker-image";
      thumb.width = 110;
      thumb.height = 110;

      const label = document.createElement("span");
      label.className = "character-picker-name";
      label.textContent = character.name;

      button.appendChild(thumb);
      button.appendChild(label);
      button.addEventListener("click", function () {
        selectCharacter(character.id, true);
      });
      pickerEl.appendChild(button);

      if (index === 0) {
        selectedId = character.id;
      }
    });

    if (data.comingSoon.visible) {
      const soon = document.createElement("div");
      soon.className = "character-picker-soon";
      soon.setAttribute("aria-hidden", "true");

      const mark = document.createElement("span");
      mark.className = "character-picker-soon-mark";
      mark.textContent = data.comingSoon.mark;

      const label = document.createElement("span");
      label.className = "character-picker-name";
      label.textContent = data.comingSoon.label;

      soon.appendChild(mark);
      soon.appendChild(label);
      pickerEl.appendChild(soon);
    }

    pickerEl.addEventListener("keydown", function (event) {
      const buttons = [...pickerEl.querySelectorAll("[data-character-id]")];
      const currentIndex = buttons.findIndex(function (button) {
        return button.getAttribute("data-character-id") === selectedId;
      });
      if (currentIndex < 0) {
        return;
      }
      let nextIndex = currentIndex;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        nextIndex = (currentIndex + 1) % buttons.length;
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = buttons.length - 1;
      } else {
        return;
      }
      event.preventDefault();
      const next = buttons[nextIndex];
      selectCharacter(next.getAttribute("data-character-id") || "", true);
      next.focus({ preventScroll: true });
    });

    applyCharacter(characters[0], false);
    updatePickerState();
  }

  fetch(DATA_URL)
    .then(function (response) {
      if (!response.ok) {
        throw new Error("characters.json " + response.status);
      }
      return response.json();
    })
    .then(function (raw) {
      const data = normalizeData(raw);
      if (homeRoot) {
        renderHome(homeRoot, data.characters);
      }
      if (switcherRoot) {
        initSwitcher(switcherRoot, data);
      }
    })
    .catch(function () {
      // 静的なツマミ表示を残す
    });
})();
