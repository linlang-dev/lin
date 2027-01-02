// lin doc emits this as a classic script so the search also works over file://.
(() => {
  const theme = document.getElementById("themeBtn");
  const root = document.documentElement;
  const drawer = document.getElementById("moduleDrawer");
  const sidebar = document.querySelector(".sidebar");
  const search = document.getElementById("cmd-bd");
  const input = document.getElementById("cmd-in");
  const results = document.getElementById("cmd-list");
  const notice = document.getElementById("copyStatus");
  const docRoot = window.LIN_DOC_ROOT || "";
  let timer;
  let selected = 0;

  function syncTheme() {
    const dark = root.dataset.theme === "dark";
    const path = dark
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2m0-16-2 2M6 18l-2 2"/>'
      : '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>';
    theme.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round">${path}</svg>`;
    theme.setAttribute("aria-label", dark ? "Use light theme" : "Use dark theme");
  }
  theme.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("lin-doc-theme", root.dataset.theme); } catch { /* Private browsing */ }
    syncTheme();
  });
  syncTheme();

  document.addEventListener("click", async event => {
    const button = event.target.closest(".copy-btn, .sig-icon-btn");
    if (!button) return;
    const block = button.closest(".sig-bar, .decl-wrap, .import-pill");
    const source = button.href ?? block.querySelector("code, .import-pill > span").textContent;
    try {
      await navigator.clipboard.writeText(source);
      notice.textContent = "Copied to clipboard";
    } catch {
      notice.textContent = "Clipboard unavailable. Please copy manually.";
    }
    clearTimeout(timer);
    timer = setTimeout(() => { notice.textContent = ""; }, 1800);
  });

  const mobileNav = document.getElementById("mobileSideNav");
  for (const link of document.querySelectorAll(".top-nav a")) mobileNav.append(link.cloneNode(true));
  document.getElementById("drawerToggle").addEventListener("click", () => {
    drawer.append(sidebar);
    drawer.showModal();
    sidebar.querySelector(".active")?.scrollIntoView({ block: "nearest" });
  });
  drawer.addEventListener("close", () => document.querySelector(".shell").prepend(sidebar));
  sidebar.querySelector(".drawer-close").addEventListener("click", () => drawer.close());
  matchMedia("(max-width: 900px)").addEventListener("change", () => drawer.close());

  for (const dialog of [drawer, search]) {
    dialog.addEventListener("click", event => {
      if (event.target.closest("a")) dialog.close();
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  }

  // m = module, n = name, k = kind, h = link, d = first sentence of the docs.
  const symbols = window.LIN_SEARCH_INDEX.map(entry => ({
    ...entry,
    name: entry.n.toLowerCase(),
    full: (entry.m + "." + entry.n).toLowerCase(),
    text: entry.d.toLowerCase()
  }));

  function score(item, query) {
    if (!query) return item.k === "mod" ? 1 : 0;
    if (item.name === query) return 5;
    if (item.name.startsWith(query)) return 4;
    if (item.name.includes(query)) return 3;
    if (item.full.includes(query)) return 2;
    return item.text.includes(query) ? 1 : 0;
  }

  function select(i) {
    const items = results.children;
    if (!items.length) return;
    items[selected]?.removeAttribute("aria-current");
    selected = (i + items.length) % items.length;
    items[selected].setAttribute("aria-current", "true");
    items[selected].scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  function renderHits() {
    const query = input.value.trim().toLowerCase().replaceAll("::", ".");
    const hits = symbols.map(item => ({ item, rank: score(item, query) }))
      .filter(hit => hit.rank)
      .sort((a, b) => b.rank - a.rank || a.item.n.length - b.item.n.length);
    results.replaceChildren();
    for (const { item } of hits.slice(0, 30)) {
      const link = document.createElement("a");
      link.href = docRoot + item.h;
      const kind = document.createElement("span");
      kind.className = "kind-badge kb-" + item.k;
      kind.textContent = item.k;
      const name = document.createElement("strong");
      name.textContent = item.k === "mod" ? item.n : item.m + "::" + item.n;
      const summary = document.createElement("span");
      summary.textContent = item.d;
      link.append(kind, name, summary);
      results.append(link);
    }
    if (!hits.length) results.textContent = "No matching symbols found.";
    else select(0);
  }

  function openSearch() {
    search.showModal();
    input.select();
    renderHits();
  }
  document.querySelector(".search-trigger").addEventListener("click", openSearch);
  search.querySelector("button").addEventListener("click", () => search.close());
  input.addEventListener("input", renderHits);
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      // Closing the dialog restores focus. Keep Enter from activating that button too.
      event.preventDefault();
      results.children[selected]?.click();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      select(selected + (event.key === "ArrowUp" ? -1 : 1));
    }
  });
  document.addEventListener("keydown", event => {
    if (drawer.open || search.open || event.isComposing || event.altKey) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) ? key === "k" : key === "/" || key === "s") {
      event.preventDefault();
      openSearch();
    }
  });

  // Auto-link known type names inside API signatures without noisy underlines.
  (() => {
    const typeMap = new Map();
    for (const entry of window.LIN_SEARCH_INDEX) {
      if (entry.k !== "struct" && entry.k !== "enum" && entry.k !== "trait" && entry.k !== "type" && entry.k !== "alias" && entry.k !== "reexport") continue;
      const list = typeMap.get(entry.n) || [];
      list.push(entry);
      typeMap.set(entry.n, list);
    }
    const crumbLinks = document.querySelectorAll(".crumb a, .crumb .sym-mod");
    let currentMod = "";
    if (crumbLinks.length >= 2) {
      currentMod = crumbLinks[1].textContent.trim();
    }
    const pageTitle = document.querySelector(".page-title")?.textContent.trim() || "";

    for (const codeEl of document.querySelectorAll(".sig-bar code, .decl-wrap code")) {
      const isDeclBlock = Boolean(codeEl.closest(".decl-wrap"));
      for (const span of codeEl.querySelectorAll("span.ty")) {
        const name = span.textContent.trim();
        if (!name || name.length <= 1) continue;
        // Do not link the declaration's own title on its own type page.
        if (isDeclBlock && name === pageTitle) {
          const prev = span.previousElementSibling;
          if (prev && prev.classList.contains("kw") && /^(struct|enum|trait|type|alias)$/.test(prev.textContent.trim())) {
            continue;
          }
        }
        const candidates = typeMap.get(name);
        if (!candidates || !candidates.length) continue;
        let target = candidates.find(c => c.m === currentMod);
        if (!target) {
          target = candidates.find(c => c.m === "core.prelude")
            || candidates.find(c => c.m === "std.prelude")
            || (candidates.length === 1 ? candidates[0] : candidates.find(c => c.m.startsWith("core.")))
            || null;
        }
        if (!target) continue;
        const link = document.createElement("a");
        link.className = "ty sym-link";
        link.href = docRoot + target.h;
        link.textContent = name;
        link.title = target.d ? `${target.m}::${target.n} — ${target.d}` : `${target.m}::${target.n}`;
        span.replaceWith(link);
      }
    }
  })();

  // Source viewer: support #L10 and #L10-L25 line highlighting and Shift+click range selection.
  const srcList = document.querySelector(".src-lines");
  if (srcList) {
    let anchorLine = null;
    function applyLineHighlight(scroll) {
      for (const el of srcList.querySelectorAll("li.line-hl")) el.classList.remove("line-hl");
      const m = location.hash.match(/^#L(\d+)(?:-L?(\d+))?$/);
      if (!m) return;
      let start = Number(m[1]);
      let end = m[2] ? Number(m[2]) : start;
      if (start > end) [start, end] = [end, start];
      anchorLine = start;
      for (let ln = start; ln <= end; ln += 1) {
        const li = document.getElementById("L" + ln);
        if (li) li.classList.add("line-hl");
      }
      if (scroll) {
        document.getElementById("L" + start)?.scrollIntoView({ block: "center", behavior: "instant" });
      }
    }
    applyLineHighlight(true);
    window.addEventListener("hashchange", () => applyLineHighlight(false));
    srcList.addEventListener("click", event => {
      const a = event.target.closest("a.ln");
      if (!a) return;
      const num = Number(a.textContent);
      if (!num) return;
      if (event.shiftKey && anchorLine) {
        event.preventDefault();
        const lo = Math.min(anchorLine, num);
        const hi = Math.max(anchorLine, num);
        history.replaceState(null, "", `#L${lo}-L${hi}`);
        applyLineHighlight(false);
      } else {
        anchorLine = num;
      }
    });
  }

  // Progressive-enhancement version switcher (reads ./versions.json or ../versions.json on hosted Pages).
  if (location.protocol !== "file:") {
    (async () => {
      let data = null;
      let prefix = docRoot || "./";
      // The hosted version directories share one manifest in their parent.
      // A flat local build can instead put it next to the generated pages.
      const rootPath = new URL(prefix, location.href).pathname;
      const candidates = [prefix, docRoot + "../"];
      if (/\/(?:dev|\d+\.\d+\.\d+(?:-[\w.-]+)?)\/$/.test(rootPath)) candidates.reverse();
      for (const candidate of candidates) {
        try {
          const res = await fetch(candidate + "versions.json");
          if (res.ok) {
            const parsed = await res.json();
            if (Array.isArray(parsed.versions)) {
              if (parsed.versions.length > 1) {
                data = parsed;
                prefix = candidate;
              }
              break;
            }
          }
        } catch { /* ignore when unavailable */ }
      }
      if (!data) return;

      const SEMVER_RE = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
      function isDevVersion(v) {
        if (!v) return false;
        if (v.dev || v.id === "dev") return true;
        return /-dev(?:$|[.+])/i.test(String(v.id || "")) || /-dev(?:$|[.+])/i.test(String(v.label || ""));
      }
      function parseSemver(raw) {
        const m = SEMVER_RE.exec(String(raw || "").trim());
        if (!m) return null;
        return {
          major: Number(m[1]),
          minor: Number(m[2]),
          patch: Number(m[3]),
          pre: m[4] ? m[4].split(".") : []
        };
      }
      function cmpPreIdent(a, b) {
        if (a === b) return 0;
        const na = /^\d+$/.test(a);
        const nb = /^\d+$/.test(b);
        if (na && nb) return Number(a) - Number(b);
        if (na !== nb) return na ? -1 : 1;
        return a < b ? -1 : 1;
      }
      function cmpSemverAsc(a, b) {
        if (a.major !== b.major) return a.major - b.major;
        if (a.minor !== b.minor) return a.minor - b.minor;
        if (a.patch !== b.patch) return a.patch - b.patch;
        if (!a.pre.length && b.pre.length) return 1;
        if (a.pre.length && !b.pre.length) return -1;
        const n = Math.min(a.pre.length, b.pre.length);
        for (let i = 0; i < n; i++) {
          const c = cmpPreIdent(a.pre[i], b.pre[i]);
          if (c !== 0) return c;
        }
        return a.pre.length - b.pre.length;
      }
      data.versions = [...data.versions].sort((a, b) => {
        const da = isDevVersion(a);
        const db = isDevVersion(b);
        if (da !== db) return da ? -1 : 1;
        const pa = parseSemver(a && a.id) || parseSemver(a && a.label);
        const pb = parseSemver(b && b.id) || parseSemver(b && b.label);
        if (pa && pb) return cmpSemverAsc(pb, pa);
        if (pa !== pb) return pa ? -1 : 1;
        const la = String((a && (a.label || a.id)) || "");
        const lb = String((b && (b.label || b.id)) || "");
        return lb.localeCompare(la);
      });

      const parts = location.pathname.split("/").filter(Boolean);
      const last = parts[parts.length - 1] || "";
      const isSrcPage = Boolean(docRoot);
      const page = isSrcPage ? "src/" + last : (last.endsWith(".html") ? last : "index.html");
      const parentSeg = isSrcPage ? parts[parts.length - 3] : (last.endsWith(".html") ? parts[parts.length - 2] : last);
      const isSubdir = docRoot ? prefix === docRoot + "../" : prefix === "../";
      const current = (isSubdir && data.versions.some(v => v.id === parentSeg))
        ? parentSeg
        : (data.versions.find(v => v.path === "./")?.id || "dev");
      const base = new URL(prefix, location.href);

      const latestEntry = data.versions.find(v => v.latest)
        || (data.latest && data.versions.find(v => v.id === data.latest))
        || data.versions.find(v => !isDevVersion(v) && !v.prerelease)
        || data.versions[0];

      const wrap = document.createElement("div");
      wrap.className = "doc-version-picker";

      function versionText(v) {
        if (v.id === latestEntry.id) return v.label + " (latest)";
        if (v.prerelease) return v.label + " (pre)";
        if (v.id === "dev" || v.dev) return v.label.endsWith("-dev") ? v.label : v.label + " (dev)";
        return v.label;
      }

      const activeEntry = data.versions.find(v => v.id === current) || data.versions[0];
      let focusedIdx = Math.max(0, data.versions.findIndex(v => v.id === current));

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "doc-version-trigger";
      trigger.setAttribute("aria-haspopup", "listbox");
      trigger.setAttribute("aria-expanded", "false");
      trigger.setAttribute("aria-label", "Documentation version");

      const triggerLabel = document.createElement("span");
      triggerLabel.className = "doc-version-label";
      triggerLabel.textContent = versionText(activeEntry);

      const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      chevron.setAttribute("class", "doc-version-chevron");
      chevron.setAttribute("viewBox", "0 0 24 24");
      chevron.setAttribute("fill", "none");
      chevron.setAttribute("stroke", "currentColor");
      chevron.setAttribute("stroke-width", "2");
      chevron.setAttribute("stroke-linecap", "round");
      chevron.setAttribute("stroke-linejoin", "round");
      chevron.setAttribute("aria-hidden", "true");
      const poly = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
      poly.setAttribute("points", "6 9 12 15 18 9");
      chevron.append(poly);

      trigger.append(triggerLabel, chevron);

      const menu = document.createElement("div");
      menu.className = "doc-version-menu";
      menu.setAttribute("role", "listbox");
      menu.hidden = true;

      async function navigateTo(verId) {
        const target = data.versions.find(v => v.id === verId);
        if (!target || target.id === current) return;
        const dirUrl = new URL(target.path, base);
        const pageUrl = new URL(page, dirUrl);
        if (page !== "index.html") {
          try {
            const probe = await fetch(pageUrl, { method: "HEAD" });
            if (!probe.ok) { location.href = new URL("index.html", dirUrl).href; return; }
          } catch { location.href = new URL("index.html", dirUrl).href; return; }
        }
        location.href = pageUrl.href + location.hash;
      }

      function renderOptions() {
        menu.innerHTML = "";
        data.versions.forEach((v, i) => {
          const opt = document.createElement("button");
          opt.type = "button";
          opt.className = "doc-version-option" + (i === focusedIdx ? " is-focused" : "");
          opt.setAttribute("role", "option");
          opt.setAttribute("aria-selected", String(v.id === current));
          opt.dataset.verId = v.id;
          const span = document.createElement("span");
          span.textContent = versionText(v);
          const check = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          check.setAttribute("class", "doc-version-check");
          check.setAttribute("viewBox", "0 0 24 24");
          check.setAttribute("fill", "none");
          check.setAttribute("stroke", "currentColor");
          check.setAttribute("stroke-width", "2.2");
          check.setAttribute("stroke-linecap", "round");
          check.setAttribute("stroke-linejoin", "round");
          check.setAttribute("aria-hidden", "true");
          const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
          p.setAttribute("d", "M5 13l4 4L19 7");
          check.append(p);
          opt.append(span, check);
          opt.addEventListener("click", () => {
            closeMenu();
            navigateTo(v.id);
          });
          menu.append(opt);
        });
      }

      function openMenu() {
        focusedIdx = Math.max(0, data.versions.findIndex(v => v.id === current));
        renderOptions();
        menu.hidden = false;
        trigger.setAttribute("aria-expanded", "true");
      }

      function closeMenu() {
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
      }

      trigger.addEventListener("click", () => {
        if (menu.hidden) openMenu();
        else closeMenu();
      });

      trigger.addEventListener("keydown", event => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (menu.hidden) openMenu();
          else {
            const delta = event.key === "ArrowDown" ? 1 : -1;
            focusedIdx = (focusedIdx + delta + data.versions.length) % data.versions.length;
            renderOptions();
          }
        } else if (event.key === "Enter" || event.key === " ") {
          if (!menu.hidden) {
            event.preventDefault();
            closeMenu();
            navigateTo(data.versions[focusedIdx].id);
          }
        } else if (event.key === "Escape" && !menu.hidden) {
          event.preventDefault();
          closeMenu();
        }
      });

      document.addEventListener("click", event => {
        if (!menu.hidden && !wrap.contains(event.target)) closeMenu();
      });

      wrap.append(trigger, menu);
      const anchor = sidebar.querySelector(".mobile-side-nav");
      if (anchor) anchor.after(wrap);
      else sidebar.prepend(wrap);

      if (current !== latestEntry.id) {
        const main = document.querySelector(".doc-main");
        if (main) {
          const curEntry = data.versions.find(v => v.id === current);
          const banner = document.createElement("div");
          banner.className = "doc-version-banner";
          const latestUrl = new URL("index.html", new URL(latestEntry.path, base)).href;
          let label;
          if (curEntry && (curEntry.id === "dev" || curEntry.dev)) {
            label = "You are viewing development API docs for " + curEntry.label + ". ";
          } else if (curEntry && curEntry.prerelease) {
            label = "You are viewing prerelease API docs for " + current + ". ";
          } else {
            label = "You are viewing archived API docs for " + current + ". ";
          }
          const latestLink = document.createElement("a");
          latestLink.href = latestUrl;
          latestLink.textContent = "Switch to latest (" + latestEntry.label + ")";
          latestLink.addEventListener("click", event => {
            event.preventDefault();
            navigateTo(latestEntry.id);
          });
          banner.append(document.createTextNode(label), latestLink);
          main.prepend(banner);
        }
      }
    })();
  }
})();
