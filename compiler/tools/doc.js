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
      if (entry.k !== "struct" && entry.k !== "enum" && entry.k !== "trait" && entry.k !== "type") continue;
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
          if (prev && prev.classList.contains("kw") && /^(struct|enum|trait|type)$/.test(prev.textContent.trim())) {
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
      const candidates = docRoot ? [docRoot, docRoot + "../"] : ["./", "../"];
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

      const parts = location.pathname.split("/").filter(Boolean);
      const last = parts[parts.length - 1] || "";
      const isSrcPage = Boolean(docRoot);
      const page = isSrcPage ? "src/" + last : (last.endsWith(".html") ? last : "index.html");
      const parentSeg = isSrcPage ? parts[parts.length - 3] : (last.endsWith(".html") ? parts[parts.length - 2] : last);
      const isArchived = (docRoot ? prefix === docRoot + "../" : prefix === "../") && data.versions.some(v => v.id === parentSeg);
      const current = isArchived ? parentSeg : "dev";
      const base = new URL(prefix, location.href);

      const wrap = document.createElement("div");
      wrap.className = "doc-version-picker";
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Documentation version");
      for (const v of data.versions) {
        const opt = document.createElement("option");
        opt.value = v.id;
        opt.textContent = v.id === "dev" ? v.label + " (latest)" : v.label;
        if (v.id === current) opt.selected = true;
        select.append(opt);
      }
      select.addEventListener("change", async () => {
        const target = data.versions.find(v => v.id === select.value);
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
      });
      wrap.append(select);
      const anchor = sidebar.querySelector(".mobile-side-nav");
      if (anchor) anchor.after(wrap);
      else sidebar.prepend(wrap);

      if (current !== "dev") {
        const main = document.querySelector(".doc-main");
        if (main) {
          const banner = document.createElement("div");
          banner.className = "doc-version-banner";
          const latestUrl = new URL("index.html", base).href;
          banner.append(
            document.createTextNode("You are viewing archived API docs for " + current + ". "),
            Object.assign(document.createElement("a"), { href: latestUrl, textContent: "Switch to latest" })
          );
          main.prepend(banner);
        }
      }
    })();
  }
})();
