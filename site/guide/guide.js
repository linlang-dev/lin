(function () {
  const CHAPTERS = window.LIN_GUIDE_CHAPTERS || [];
  const LIN_KW = new Set([
    "fun", "struct", "enum", "trait", "def", "type", "const", "let", "var",
    "pub", "internal", "import", "as", "if", "else", "for", "in", "match",
    "select", "return", "break", "continue", "defer", "spawn", "box", "pin",
    "unsafe", "panic", "recover", "try", "where", "self", "Self", "dyn",
    "asm", "true", "false"
  ]);
  const LIN_TY = new Set([
    "I8", "I16", "I32", "I64", "ISize", "U8", "U16", "U32", "U64", "USize",
    "F32", "F64", "Bool", "Char", "String", "StringBuilder", "Unit", "Any",
    "Option", "Result", "List", "Map", "Set", "Array", "Slice", "Seq",
    "MutSeq", "Channel", "Sender", "Receiver", "Task", "Mutex", "Once",
    "Lazy", "Ptr", "CFunc", "CChar", "CInt", "CSize", "CVoid"
  ]);

  const UI = {
    en: {
      brand: "Lin Guide",
      navGuide: "Guide",
      navApi: "API Docs",
      navIndex: "Packages ↗",
      navHome: "Website ↗",
      searchPh: "Search guide...",
      modalPh: "Search chapters and sections...",
      sideTitle: "Chapters",
      tocTitle: "On this page",
      prev: "Previous",
      next: "Next",
      copy: "Copy",
      copied: "Copied",
      langBtn: "中文",
      chapterPrefix: "Chapter",
      noHits: "No matching guide sections found."
    },
    zh: {
      brand: "Lin 用户手册",
      navGuide: "用户手册",
      navApi: "API 文档",
      navIndex: "包索引 ↗",
      navHome: "返回官网 ↗",
      searchPh: "搜索手册内容...",
      modalPh: "搜索章节、语法或工具链关键字...",
      sideTitle: "章节目录",
      tocTitle: "本页目录",
      prev: "上一章",
      next: "下一章",
      copy: "复制",
      copied: "已复制",
      langBtn: "EN",
      chapterPrefix: "第",
      noHits: "未找到匹配的章节内容。"
    }
  };

  function detectLang() {
    try {
      const q = new URLSearchParams(window.location.search).get("lang");
      if (q === "en" || q === "zh") return q;
      const saved = localStorage.getItem("lin-site-lang");
      if (saved === "en" || saved === "zh") return saved;
    } catch {}
    const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "en"];
    return String(langs[0] || "en").toLowerCase().startsWith("zh") ? "zh" : "en";
  }

  let curLang = detectLang();
  let curChId = CHAPTERS.length ? CHAPTERS[0].id : "";
  let selIdx = 0;
  let curHits = [];

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function highlightLin(src) {
    let out = "";
    let i = 0;
    const n = src.length;
    while (i < n) {
      const ch = src[i];
      if (ch === "/" && src[i + 1] === "/") {
        let j = i;
        while (j < n && src[j] !== "\n") j++;
        out += '<span class="cm">' + esc(src.slice(i, j)) + "</span>";
        i = j;
        continue;
      }
      if (ch === '"') {
        let j = i + 1;
        while (j < n && src[j] !== '"') {
          if (src[j] === "\\") j++;
          j++;
        }
        if (j < n) j++;
        out += '<span class="str">' + esc(src.slice(i, j)) + "</span>";
        i = j;
        continue;
      }
      if (ch === "@") {
        let j = i + 1;
        while (j < n && /[A-Za-z0-9_:]/.test(src[j])) j++;
        out += '<span class="attr">' + esc(src.slice(i, j)) + "</span>";
        i = j;
        continue;
      }
      if (/[0-9]/.test(ch)) {
        let j = i + 1;
        while (j < n && /[0-9a-zA-Z_.]/.test(src[j])) j++;
        out += '<span class="num">' + esc(src.slice(i, j)) + "</span>";
        i = j;
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let j = i + 1;
        while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
        const w = src.slice(i, j);
        if (LIN_KW.has(w)) out += '<span class="kw">' + esc(w) + "</span>";
        else if (LIN_TY.has(w) || /^[A-Z]/.test(w)) out += '<span class="ty">' + esc(w) + "</span>";
        else out += esc(w);
        i = j;
        continue;
      }
      if ((ch === "-" && src[i + 1] === ">") || (ch === "=" && src[i + 1] === ">") || (ch === "<" && src[i + 1] === "-")) {
        out += '<span class="op">' + esc(src.slice(i, i + 2)) + "</span>";
        i += 2;
        continue;
      }
      out += esc(ch);
      i++;
    }
    return out;
  }

  function renderInlineTicks(s) {
    return s.replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  function parseHash() {
    const raw = (window.location.hash || "").replace(/^#/, "");
    if (!raw) return { chId: CHAPTERS[0] ? CHAPTERS[0].id : "", secId: "" };
    const parts = raw.split("/");
    const hit = CHAPTERS.find((c) => c.id === parts[0]);
    if (hit) return { chId: hit.id, secId: parts[1] || "" };
    return { chId: CHAPTERS[0] ? CHAPTERS[0].id : "", secId: "" };
  }

  function syncChrome() {
    const t = UI[curLang];
    document.documentElement.lang = curLang === "zh" ? "zh-CN" : "en";
    document.getElementById("brandTitle").textContent = t.brand;
    document.getElementById("navGuide").textContent = t.navGuide;
    document.getElementById("navApi").textContent = t.navApi;
    var navIndexEl = document.getElementById("navIndex");
    if (navIndexEl) navIndexEl.textContent = t.navIndex;
    document.getElementById("navHome").textContent = t.navHome;
    document.getElementById("searchPlaceholder").textContent = t.searchPh;
    document.getElementById("cmd-in").placeholder = t.modalPh;
    document.getElementById("sideTitle").textContent = t.sideTitle;
    document.getElementById("tocTitle").textContent = t.tocTitle;
    document.getElementById("langBtn").textContent = t.langBtn;
    var db = document.querySelector(".drawer-brand");
    if (db) db.textContent = t.brand;
    var mApi = document.getElementById("mNavApi");
    if (mApi) mApi.textContent = t.navApi;
    var mIdx = document.getElementById("mNavIndex");
    if (mIdx) mIdx.textContent = t.navIndex;
    var mHome = document.getElementById("mNavHome");
    if (mHome) mHome.textContent = t.navHome;
  }

  function renderChapter(chId, secId) {
    const idx = CHAPTERS.findIndex((c) => c.id === chId);
    const ch = CHAPTERS[idx >= 0 ? idx : 0];
    if (!ch) return;
    curChId = ch.id;
    const data = ch[curLang] || ch.en;
    const t = UI[curLang];

    syncChrome();
    document.title = data.title + " — " + t.brand;

    const navEl = document.getElementById("chapterNav");
    navEl.innerHTML = CHAPTERS.map((c) => {
      const cd = c[curLang] || c.en;
      const cls = c.id === ch.id ? ' class="active"' : "";
      return '<li><a' + cls + ' href="#' + c.id + '"><span class="ch-num">' + c.num + "</span><span>" + esc(cd.title) + "</span></a></li>";
    }).join("");

    const tocEl = document.getElementById("tocList");
    tocEl.innerHTML = data.sections.map((s) => {
      return '<li><a href="#' + ch.id + "/" + s.id + '">' + esc(s.h.replace(/`/g, "")) + "</a></li>";
    }).join("");

    const kicker = curLang === "zh" ? "第 " + ch.num + " 章" : "Chapter " + ch.num;
    let html = '<div class="ch-kicker">' + kicker + "</div>";
    html += "<h1>" + esc(data.title) + "</h1>";
    html += '<p class="ch-lead">' + renderInlineTicks(esc(data.lead)) + "</p>";

    const codeStore = [];
    for (const sec of data.sections) {
      html += '<h2 id="' + ch.id + "/" + sec.id + '">' + renderInlineTicks(esc(sec.h)) + "</h2>";
      for (const blk of sec.blocks) {
        if (blk.p) {
          html += "<p>" + blk.p + "</p>";
        } else if (blk.h3) {
          html += "<h3>" + renderInlineTicks(esc(blk.h3)) + "</h3>";
        } else if (blk.ul) {
          html += "<ul>" + blk.ul.map((li) => "<li>" + li + "</li>").join("") + "</ul>";
        } else if (blk.ol) {
          html += "<ol>" + blk.ol.map((li) => "<li>" + li + "</li>").join("") + "</ol>";
        } else if (blk.callout) {
          html += '<div class="callout ' + esc(blk.callout) + '">' + blk.html + "</div>";
        } else if (blk.table) {
          html += '<table class="ref-tbl"><thead><tr>' + blk.table[0].map((c) => "<th>" + c + "</th>").join("") + "</tr></thead><tbody>";
          for (let r = 1; r < blk.table.length; r++) {
            html += "<tr>" + blk.table[r].map((c) => "<td>" + c + "</td>").join("") + "</tr>";
          }
          html += "</tbody></table>";
        } else if (blk.code) {
          const cid = codeStore.length;
          codeStore.push(blk.src);
          const body = blk.code === "lin" ? highlightLin(blk.src) : esc(blk.src);
          html += '<div class="code-card"><div class="code-hdr"><span>' + esc(blk.title || blk.code) + '</span><button class="code-copy" type="button" data-cid="' + cid + '">' + esc(t.copy) + '</button></div><pre><code>' + body + "</code></pre></div>";
        }
      }
    }

    const prevCh = idx > 0 ? CHAPTERS[idx - 1] : null;
    const nextCh = idx >= 0 && idx + 1 < CHAPTERS.length ? CHAPTERS[idx + 1] : null;
    html += '<div class="pager">';
    if (prevCh) {
      const pd = prevCh[curLang] || prevCh.en;
      html += '<a class="pager-card prev" href="#' + prevCh.id + '"><span class="pager-lbl">&larr; ' + esc(t.prev) + '</span><span class="pager-title">' + prevCh.num + ". " + esc(pd.title) + "</span></a>";
    } else {
      html += "<div></div>";
    }
    if (nextCh) {
      const nd = nextCh[curLang] || nextCh.en;
      html += '<a class="pager-card next" href="#' + nextCh.id + '"><span class="pager-lbl">' + esc(t.next) + ' &rarr;</span><span class="pager-title">' + nextCh.num + ". " + esc(nd.title) + "</span></a>";
    } else {
      html += '<a class="pager-card next" href="../docs/index.html"><span class="pager-lbl">' + esc(t.navApi) + ' &rarr;</span><span class="pager-title">Core &amp; Standard Library</span></a>';
    }
    html += "</div>";

    const mainEl = document.getElementById("guideContent");
    mainEl.innerHTML = html;

    mainEl.querySelectorAll(".code-copy").forEach((btn) => {
      btn.addEventListener("click", () => {
        const raw = codeStore[Number(btn.dataset.cid)] || "";
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(raw).then(() => {
            btn.textContent = t.copied;
            btn.classList.add("ok");
            setTimeout(() => {
              btn.textContent = t.copy;
              btn.classList.remove("ok");
            }, 1200);
          });
        }
      });
    });

    if (secId) {
      const target = document.getElementById(ch.id + "/" + secId);
      if (target) {
        target.scrollIntoView({ behavior: "smooth" });
        return;
      }
    }
    window.scrollTo({ top: 0 });
  }

  // Theme toggle
  const sunSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const moonSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  function syncThemeBtn() {
    const isD = document.documentElement.getAttribute("data-theme") === "dark";
    const b = document.getElementById("themeBtn");
    if (b) {
      b.innerHTML = isD ? sunSvg : moonSvg;
      b.title = isD ? "Switch to Light theme" : "Switch to Dark theme";
    }
  }
  window.toggleGuideTheme = function () {
    const isD = document.documentElement.getAttribute("data-theme") === "dark";
    if (isD) {
      document.documentElement.removeAttribute("data-theme");
      try { localStorage.setItem("lin-doc-theme", "light"); } catch {}
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      try { localStorage.setItem("lin-doc-theme", "dark"); } catch {}
    }
    syncThemeBtn();
  };

  window.toggleGuideLang = function () {
    curLang = curLang === "en" ? "zh" : "en";
    try { localStorage.setItem("lin-site-lang", curLang); } catch {}
    const { chId, secId } = parseHash();
    renderChapter(chId, secId);
  };

  // Command palette search
  window.openGuideSearch = function () {
    const bd = document.getElementById("cmd-bd");
    const inp = document.getElementById("cmd-in");
    if (!bd || !inp) return;
    bd.classList.add("open");
    inp.focus();
    inp.select();
    window.renderGuideHits();
  };
  window.closeGuideSearch = function () {
    const bd = document.getElementById("cmd-bd");
    if (bd) bd.classList.remove("open");
  };
  window.renderGuideHits = function () {
    const inp = document.getElementById("cmd-in");
    const list = document.getElementById("cmd-list");
    if (!inp || !list) return;
    const q = inp.value.trim().toLowerCase();
    const hits = [];
    for (const ch of CHAPTERS) {
      const d = ch[curLang] || ch.en;
      if (!q || d.title.toLowerCase().includes(q) || d.lead.toLowerCase().includes(q)) {
        hits.push({ href: "#" + ch.id, title: ch.num + ". " + d.title, sub: d.lead });
      }
      for (const s of d.sections) {
        const text = (s.h + " " + s.blocks.map((b) => {
          if (b.p) return b.p;
          if (b.h3) return b.h3;
          if (b.src) return b.src;
          if (b.html) return b.html;
          if (b.ul) return b.ul.join(" ");
          if (b.ol) return b.ol.join(" ");
          if (b.table) return b.table.map((r) => r.join(" ")).join(" ");
          return "";
        }).join(" ")).toLowerCase();
        if (q && text.includes(q)) {
          hits.push({ href: "#" + ch.id + "/" + s.id, title: d.title + " · " + s.h.replace(/`/g, ""), sub: ch.num + " / " + s.id });
        }
      }
    }
    curHits = hits.slice(0, 24);
    selIdx = 0;
    paintHits();
  };
  function paintHits() {
    const list = document.getElementById("cmd-list");
    if (!list) return;
    if (!curHits.length) {
      list.innerHTML = '<div style="padding:24px;text-align:center;color:var(--muted);font-size:13.5px">' + esc(UI[curLang].noHits) + "</div>";
      return;
    }
    list.innerHTML = curHits.map((h, i) => {
      return '<a class="cmd-item' + (i === selIdx ? " sel" : "") + '" href="' + h.href + '" onclick="closeGuideSearch()"><span class="cmd-title">' + esc(h.title) + '</span><span class="cmd-sub">' + esc(h.sub) + "</span></a>";
    }).join("");
  }

  document.addEventListener("keydown", (e) => {
    const bd = document.getElementById("cmd-bd");
    const isOpen = bd && bd.classList.contains("open");
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (!isOpen && (e.key === "/" || e.key === "s" || e.key === "S") && tag !== "INPUT" && tag !== "TEXTAREA" && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      e.preventDefault();
      window.openGuideSearch();
      return;
    }
    if (e.key === "Escape") {
      if (document.body.classList.contains("drawer-open")) {
        window.closeGuideDrawer();
        return;
      }
      if (!isOpen) return;
      e.preventDefault();
      window.closeGuideSearch();
      return;
    }
    if (!isOpen) return;
    if (e.key === "ArrowDown" && curHits.length) { e.preventDefault(); selIdx = (selIdx + 1) % curHits.length; paintHits(); }
    else if (e.key === "ArrowUp" && curHits.length) { e.preventDefault(); selIdx = (selIdx - 1 + curHits.length) % curHits.length; paintHits(); }
    else if (e.key === "Enter" && curHits[selIdx]) { e.preventDefault(); window.location.hash = curHits[selIdx].href; window.closeGuideSearch(); }
  });

  window.openGuideDrawer = function () {
    document.body.classList.add("drawer-open");
    const btn = document.getElementById("drawerToggle");
    if (btn) btn.setAttribute("aria-expanded", "true");
  };
  window.closeGuideDrawer = function () {
    document.body.classList.remove("drawer-open");
    const btn = document.getElementById("drawerToggle");
    if (btn) btn.setAttribute("aria-expanded", "false");
  };
  window.toggleGuideDrawer = function () {
    if (document.body.classList.contains("drawer-open")) window.closeGuideDrawer();
    else window.openGuideDrawer();
  };
  window.addEventListener("resize", () => {
    if (window.innerWidth > 820) window.closeGuideDrawer();
  });

  window.addEventListener("hashchange", () => {
    window.closeGuideDrawer();
    const { chId, secId } = parseHash();
    renderChapter(chId, secId);
  });

  syncThemeBtn();
  const init = parseHash();
  renderChapter(init.chId, init.secId);
})();
