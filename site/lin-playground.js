// Zero-dependency <lin-playground> Web Component wrapping ./embed.html for safe cross-origin embedding.
const EMBED_BASE = new URL("./embed.html", import.meta.url);

function encodeBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function dedent(raw) {
  const text = raw.replace(/\r\n/g, "\n").replace(/^\n+/, "").replace(/\s+$/, "");
  const lines = text.split("\n");
  let minIndent = Infinity;
  for (const ln of lines) {
    if (!ln.trim()) continue;
    const m = ln.match(/^[ \t]*/);
    if (m && m[0].length < minIndent) minIndent = m[0].length;
  }
  if (!Number.isFinite(minIndent) || minIndent === 0) return text;
  return lines.map(ln => ln.slice(minIndent)).join("\n");
}

class LinPlaygroundElement extends HTMLElement {
  static get observedAttributes() {
    return ["title", "theme", "lang", "height", "layout", "autorun", "readonly", "hide-open"];
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._iframe = null;
    this._code = "";
    this._ready = false;
    this._onMessage = this._handleMessage.bind(this);
  }

  get code() {
    return this._code;
  }

  set code(value) {
    this._code = String(value ?? "");
    this._post("lin:setCode", { code: this._code });
  }

  run() {
    this._post("lin:run");
  }

  reset() {
    this._post("lin:reset");
  }

  setTheme(theme) {
    this.setAttribute("theme", theme);
    this._post("lin:setTheme", { theme });
  }

  setLang(lang) {
    this.setAttribute("lang", lang);
    this._post("lin:setLang", { lang });
  }

  _post(type, payload = {}) {
    if (this._iframe?.contentWindow) {
      this._iframe.contentWindow.postMessage({ source: "lin-playground-host", type, ...payload }, "*");
    }
  }

  _handleMessage(event) {
    if (!this._iframe || event.source !== this._iframe.contentWindow) return;
    const data = event.data;
    if (!data || data.source !== "lin-playground") return;
    if (data.type === "lin:change" && typeof data.code === "string") {
      this._code = data.code;
    } else if (data.type === "lin:ready") {
      this._ready = true;
      if (this._code && data.code !== this._code) {
        this._post("lin:setCode", { code: this._code });
      }
    }
    const eventName = data.type.replace(":", "-"); // lin-ready, lin-change, lin-result, lin-diagnostics
    this.dispatchEvent(new CustomEvent(eventName, { detail: data, bubbles: true, composed: true }));
  }

  async _resolveInitialCode() {
    const srcAttr = this.getAttribute("src");
    if (srcAttr) {
      try {
        const res = await fetch(srcAttr);
        if (res.ok) return await res.text();
      } catch { /* fallback to inline text */ }
    }
    const scriptEl = this.querySelector('script[type="text/plain"]');
    if (scriptEl) return dedent(scriptEl.textContent || "");
    return dedent(this.textContent || "");
  }

  _buildIframeSrc(code) {
    const url = new URL(EMBED_BASE.href);
    const title = this.getAttribute("title");
    const theme = this.getAttribute("theme") || "auto";
    const lang = this.getAttribute("lang");
    const layout = this.getAttribute("layout");
    if (title) url.searchParams.set("title", title);
    if (theme) url.searchParams.set("theme", theme);
    if (lang) url.searchParams.set("lang", lang);
    if (layout) url.searchParams.set("layout", layout);
    if (this.hasAttribute("autorun")) url.searchParams.set("autorun", "1");
    if (this.hasAttribute("readonly")) url.searchParams.set("readonly", "1");
    if (this.hasAttribute("hide-open")) url.searchParams.set("hideOpen", "1");
    if (code) url.hash = `code64=${encodeBase64Url(code)}`;
    return url.href;
  }

  _applyHeight() {
    const h = this.getAttribute("height") || "420px";
    if (this._iframe) this._iframe.style.height = /^\d+$/.test(h) ? `${h}px` : h;
  }

  async connectedCallback() {
    window.addEventListener("message", this._onMessage);
    if (this._iframe) return;
    this._code = await this._resolveInitialCode();
    const h = this.getAttribute("height") || "420px";
    const heightCss = /^\d+$/.test(h) ? `${h}px` : h;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; width: 100%; }
        iframe {
          display: block;
          width: 100%;
          height: ${heightCss};
          border: 1px solid var(--border, #223049);
          border-radius: 12px;
          background: transparent;
        }
      </style>
      <iframe loading="lazy" title="${this.getAttribute("title") || "Lin Playground"}"></iframe>
    `;
    this._iframe = this.shadowRoot.querySelector("iframe");
    this._iframe.src = this._buildIframeSrc(this._code);
  }

  disconnectedCallback() {
    window.removeEventListener("message", this._onMessage);
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal || !this._iframe) return;
    if (name === "height") this._applyHeight();
    else if (name === "theme") this._post("lin:setTheme", { theme: newVal || "auto" });
    else if (name === "lang") this._post("lin:setLang", { lang: newVal });
  }
}

if (!customElements.get("lin-playground")) {
  customElements.define("lin-playground", LinPlaygroundElement);
}

export { LinPlaygroundElement };
