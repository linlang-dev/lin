import { icon, mountSite, siteUrl, t } from "../site.js";

// The home page and the catalog share project metadata and links.
export const projects = [
  {
    id: "x64", name: "LinOS × x64", categories: ["web", "systems"], demo: true, featured: true,
    image: "x64.png", stack: "x86-64 · Wasm JIT",
    description: [
      "从 LinOS 的内核、驱动和桌面，到运行它的 x64 模拟器，都用 Lin 编写。模拟器把热点指令编译为 WebAssembly，让系统在浏览器里运行。",
      "Lin powers the LinOS kernel, drivers and desktop. The x64 emulator, also written in Lin, compiles hot x86-64 instructions to WebAssembly to run LinOS in your browser."
    ]
  },
  {
    id: "board", name: "Lin Board", categories: ["web"], demo: true, featured: true,
    image: "board.png", stack: "Loom · JavaScript",
    description: [
      "用 Lin 和 Loom 单文件组件编写的任务看板。拖动卡片，打开 Inspect 查看哪些 DOM 节点被复用。",
      "A Kanban board built with Lin and Loom single-file components. Drag a card and open Inspect to see which DOM nodes were reused."
    ]
  },
  {
    id: "ui", name: "Luma", categories: ["desktop"], featured: true,
    image: "ui.png", stack: "Windows · Direct2D",
    description: [
      "Windows 原生动效编辑器。Lin 处理布局、输入和动画，通过 core.ffi 调用 Direct2D 与 DirectWrite 绘制界面。",
      "A native Windows motion editor. Lin handles layout, input and animation and calls Direct2D and DirectWrite through core.ffi."
    ]
  },
  {
    id: "arena", name: "Lin Arena", categories: ["web", "desktop"], demo: true, featured: true,
    stack: "WebSocket · WASM",
    description: [
      "多人太空竞速。浏览器客户端和原生服务器共用同一套飞行模拟逻辑。",
      "A multiplayer space racer. The browser client and native server share one flight simulation."
    ]
  },
  {
    id: "synth", name: "Lin Synth", categories: ["web", "desktop"], demo: true,
    stack: "DSP · WASM",
    description: [
      "四轨合成器与步进音序器，同一段音频处理代码在桌面和浏览器中实时运行。",
      "A four-track synthesizer and step sequencer with a real-time audio engine shared across desktop and web."
    ]
  },
  {
    id: "pixel", name: "Pixel Studio", categories: ["web"], demo: true,
    stack: "WASM · JavaScript",
    description: [
      "浏览器里的像素画工作室。在 WebAssembly 和 JavaScript 之间切换，比较同一份源码的两种构建。",
      "A pixel art studio that switches between WebAssembly and JavaScript builds of the same Lin source."
    ]
  },
  {
    id: "lin-godot", name: "Parcel Shift", categories: ["engine", "desktop"],
    stack: "Godot 4 · GDExtension",
    description: [
      "用 Lin 为 Godot 4 编写原生扩展，通过生成的绑定控制场景中的游戏实体。",
      "A Godot 4 game driven by a native Lin extension. Generated bindings connect game logic to scene entities."
    ]
  },
  {
    id: "scope", name: "LinScope", categories: ["systems"], image: "scope.png",
    stack: "RV32IM · FFT",
    description: [
      "双通道示波器固件，使用定点 FFT 在 RISC-V 裸机上分析频谱、绘制波形。",
      "Dual-channel oscilloscope firmware with fixed-point FFT and live waveform rendering on bare-metal RISC-V."
    ]
  },
  {
    id: "tower", name: ["苔光防线", "Mosslight Defense"], categories: ["engine", "desktop"],
    stack: "Native · Hot Update",
    description: [
      "原生塔防游戏。对局中加载或回滚补丁，调整防御塔数值和技能效果。",
      "A native tower defense game. Apply or roll back a patch to change tower stats and skills mid-game."
    ]
  },
  {
    id: "rv32", name: ["RV32 裸机模拟器", "RV32 Emulator"], categories: ["systems"], image: "rv32.png",
    stack: "RV32IM · ELF",
    description: [
      "用 Lin 实现的 RISC-V 模拟器，支持 ELF 加载、串口、计时器和图形输出。",
      "A RISC-V emulator written in Lin, with an ELF loader, serial port, timer and framebuffer."
    ]
  },
  {
    id: "type", name: ["星际打字员", "Star Typist"], categories: ["desktop"],
    stack: "Windows · PE64",
    description: [
      "Windows 原生打字训练应用，支持分阶段练习、自定义词库和实时统计图表。",
      "A native Windows typing trainer with staged exercises, custom word lists and live performance charts."
    ]
  }
];

function linOSFeature(project, url, source, thumb, catalog) {
  const boot = t("启动 LinOS", "Boot LinOS");
  return `<article class="project project-feature" id="linos">
    <a class="project-image" href="${url}" target="_blank" rel="noopener" aria-label="${boot}">
      <img src="${thumb}" loading="${catalog ? "eager" : "lazy"}" width="1440" height="970"
        alt="${t("LinOS 桌面上的代码编辑器和 LinScope 示波器", "The code editor and LinScope oscilloscope on the LinOS desktop")}">
    </a>
    <div class="project-info">
      <span class="project-stack">${project.stack}</span>
      <h3>${project.name}</h3>
      <p>${t(...project.description)}</p>
      <p class="project-hint">${t(
        "用电脑点击桌面后，按 <kbd>F5</kbd> 运行示例，按 <kbd>F1</kbd> 打开终端。",
        "Click the LinOS desktop. Press <kbd>F5</kbd> to run the example or <kbd>F1</kbd> to open a terminal."
      )}</p>
      <div class="project-actions">
        <a class="button primary" href="${url}" target="_blank" rel="noopener">${icon("play")}${boot}</a>
        <a class="text-link" href="https://mogud.github.io/linos/" target="_blank" rel="noopener">${t("LinOS 主页", "About LinOS")}${icon("external")}</a>
      </div>
      <div class="project-repos">
        <a href="https://github.com/mogud/linos" target="_blank" rel="noopener">${icon("github")}${t("LinOS 源码", "LinOS source")}</a>
        <a href="${source}" target="_blank" rel="noopener">${icon("github")}${t("x64 模拟器源码", "x64 emulator source")}</a>
      </div>
    </div>
  </article>`;
}

export function renderProjects(container, category) {
  const matches = projects.filter(project => category === "featured"
    ? project.featured : category === "all" || project.categories.includes(category));
  container.innerHTML = matches.map(project => {
    const { id, name, demo, image, stack, description } = project;
    const title = Array.isArray(name) ? t(...name) : name;
    const source = `https://github.com/mogud/${id}`;
    const url = demo ? `https://mogud.github.io/${id}/` : source;
    const thumb = siteUrl("showcase/assets/" + (image || id + ".jpg"));
    if (id === "x64") return linOSFeature(project, url, source, thumb, category !== "featured");
    return `<article class="project" id="project-${id}">
      <a class="project-image" href="${url}" target="_blank" rel="noopener">
        <img src="${thumb}" loading="lazy" alt="${title}">
        ${demo ? `<span>${icon("play")}${t("在线体验", "Live demo")}</span>` : ""}
      </a>
      <div class="project-info">
        <span class="project-stack">${stack}</span>
        <h3><a href="${url}" target="_blank" rel="noopener">${title}${icon("external")}</a></h3>
        <p>${t(...description)}</p>
        <div class="project-repos">
          <a href="${source}" target="_blank" rel="noopener" aria-label="${title} · ${t("查看源码", "View source")}">
            ${icon("github")}${t("查看源码", "View source")}
          </a>
          ${id === "ui" ? `<a href="${source}/releases/latest" target="_blank" rel="noopener">${icon("download")}${t("Windows 版本", "Windows release")}</a>` : ""}
        </div>
      </div>
    </article>`;
  }).join("");
}

export function mountShowcase() {
  const filters = document.getElementById("filters");
  const grid = document.getElementById("projects");
  const categories = [
    ["all", "全部", "All"],
    ["web", "在线体验", "Live demos"],
    ["desktop", "桌面与游戏", "Desktop & games"],
    ["systems", "系统与裸机", "Systems"],
    ["engine", "引擎与热更新", "Engines & updates"]
  ];
  let selected = "all";
  filters.innerHTML = categories.map(([key, zh, en]) =>
    `<button type="button" data-category="${key}" data-en="${en}">${zh}</button>`
  ).join("");

  function render() {
    for (const button of filters.children) {
      button.setAttribute("aria-pressed", String(button.dataset.category === selected));
    }
    renderProjects(grid, selected);
  }
  filters.addEventListener("click", event => {
    if (!event.target.dataset.category) return;
    selected = event.target.dataset.category;
    render();
  });
  mountSite("showcase", render);
}
