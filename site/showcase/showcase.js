import { icon, mountSite, siteUrl, t } from "../site.js";

// The home page and the catalog share project metadata and links.
const projects = [
  {
    id: "arena", name: "Lin Arena", categories: ["web", "desktop"], demo: true, featured: true,
    stack: "WebSocket · WASM",
    description: [
      "多人太空竞速。浏览器客户端和原生服务器共用同一套飞行模拟逻辑。",
      "A multiplayer space racer. The browser client and native server share one flight simulation."
    ]
  },
  {
    id: "synth", name: "Lin Synth", categories: ["web", "desktop"], demo: true, featured: true,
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
    id: "lin-godot", name: "Parcel Shift", categories: ["engine", "desktop"], featured: true,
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

export function renderProjects(container, category) {
  const matches = projects.filter(project => category === "featured"
    ? project.featured : category === "all" || project.categories.includes(category));
  container.innerHTML = matches.map(project => {
    const { id, name, demo, image, stack, description } = project;
    const title = Array.isArray(name) ? t(...name) : name;
    const source = `https://github.com/mogud/${id}`;
    const url = demo ? `https://mogud.github.io/${id}/` : source;
    const thumb = siteUrl("showcase/assets/" + (image || id + ".jpg"));
    return `<article class="project">
      <a class="project-image" href="${url}" target="_blank" rel="noopener">
        <img src="${thumb}" loading="lazy" alt="${title}">
        ${demo ? `<span>${icon("play")}${t("在线体验", "Live demo")}</span>` : ""}
      </a>
      <div class="project-info">
        <span class="project-stack">${stack}</span>
        <h3><a href="${url}" target="_blank" rel="noopener">${title}${icon("external")}</a></h3>
        <p>${t(...description)}</p>
        <a class="source-link" href="${source}" target="_blank" rel="noopener">
          ${icon("github")} ${t("查看源码", "View source")}
        </a>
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
