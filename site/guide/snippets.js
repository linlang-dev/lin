import { t } from "../site.js";

// Use the same browser eligibility rules for the handbook and its executable examples.
export function classifyLinSnippet(src) {
  if (/^\s*import\s+std\.gen\b/m.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("源码生成器", "Source generator"),
      tip: t("由本地项目构建提供输入和输出目录，请在包根目录运行 lin check 或 lin run。", "Run lin check or lin run in the package root. The build supplies inputs and an output directory.")
    };
  }
  if (/@Embed\b/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("需本地资源", "Local assets"),
      tip: t("在源文件旁准备嵌入的资源，再用 lin run 运行。", "Place the assets beside the source file and use lin run.")
    };
  }
  if (/@Fuzz\b/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("模糊测试", "Fuzz target"),
      tip: t("在本地用 lin test 重放种子，或用 lin fuzz 变异输入。", "Replay seeds with lin test or mutate inputs locally with lin fuzz.")
    };
  }
  if (/\brecover\s*\{/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("原生运行时", "Native runtime"),
      tip: t("用本地 lin run 观察 panic 的恢复路径。", "Use lin run locally to observe panic recovery.")
    };
  }
  const impHost = src.match(/\bimport\s+std\.(fs|net|http|tls|os|process|hot|sync|runtime|sqlite|ffi)\b/);
  if (impHost) {
    const mod = impHost[1];
    if (mod === "fs") {
      return {
        runnable: false,
        icon: "terminal",
        tag: t("需本地文件系统", "Local FS"),
        tip: t("使用了 std.fs 文件系统 API，浏览器 WASM 沙箱无法访问本地文件，请用本地 lin run 运行。", "Uses std.fs filesystem APIs unavailable in the browser WASM sandbox. Run locally with lin run.")
      };
    }
    if (mod === "net" || mod === "http" || mod === "tls") {
      return {
        runnable: false,
        icon: "terminal",
        tag: t("需本地网络", "Local Network"),
        tip: t(`使用了 std.${mod} 网络 API，浏览器 WASM 沙箱不支持原生 Socket，请用本地 lin run 运行。`, `Uses std.${mod} networking APIs unavailable in browser WASM. Run locally with lin run.`)
      };
    }
    if (mod === "hot") {
      return {
        runnable: false,
        icon: "terminal",
        tag: t("需原生热更新", "Hot-Reload"),
        tip: t("先在本地用 --hot-update 构建基线并生成匹配的补丁。", "Build a local baseline with --hot-update and create a matching patch first.")
      };
    }
    if (mod === "sync" || mod === "runtime") {
      return {
        runnable: false,
        icon: "terminal",
        tag: t("需多线程运行时", "Native Runtime"),
        tip: t(`使用了 std.${mod} 原生运行时能力，请用本地 lin run 运行。`, `Uses std.${mod} native runtime features. Run locally with lin run.`)
      };
    }
    return {
      runnable: false,
      icon: "terminal",
      tag: t("需本地系统能力", "Host OS API"),
      tip: t(`使用了 std.${mod} 宿主系统 API，浏览器 WASM 沙箱不支持，请用本地 lin run 运行。`, `Uses host OS APIs (std.${mod}) unavailable in browser WASM. Run locally with lin run.`)
    };
  }
  if (/@Test\b/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("单元测试", "Unit Test"),
      tip: t("这是 @Test 单元测试示例，请在本地终端使用 lin test 运行。", "Unit test example (@Test). Run locally with lin test.")
    };
  }
  if (/@Bench\b/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("性能基准", "Benchmark"),
      tip: t("这是 @Bench 性能基准示例，请在本地终端使用 lin bench 运行。", "Benchmark example (@Bench). Run locally with lin bench.")
    };
  }
  if (/@Extern\b|@file:Bare\b|@Export\b|\basm\s*[({]/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("底层 / FFI", "Low-level / FFI"),
      tip: t("包含裸机、内联汇编或 C FFI 声明，需使用本地 Lin 编译器构建运行。", "Uses bare-metal, inline assembly, or C FFI. Build and run locally with the Lin CLI.")
    };
  }
  if (/\bspawn\b|\bselect\s*\{/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("需并发运行时", "Concurrency"),
      tip: t("使用了 M:N 协程（spawn / select），浏览器单线程 WASM 沙箱暂不支持，请用本地 lin run 运行。", "Uses M:N concurrency (spawn / select) not available in single-threaded browser WASM. Run locally with lin run.")
    };
  }
  const impRe = /^\s*import\s+([A-Za-z_]\w*)\.([A-Za-z_][\w.]*)/gm;
  for (const m of src.matchAll(impRe)) {
    if (m[1] !== "std" && m[1] !== "core") {
      const pkg = `${m[1]}.${m[2]}`;
      return {
        runnable: false,
        icon: "terminal",
        tag: t("含外部依赖", "External Pkg"),
        tip: t(`需要模块 ${pkg}，请在包含该模块或相应依赖的本地项目中运行。`, `Run in a local project that provides or depends on ${pkg}.`)
      };
    }
  }
  if (!/\bfun\s+Main\s*\(/.test(src)) {
    return {
      runnable: false,
      icon: "code",
      tag: t("语法片段", "Snippet"),
      tip: t("仅展示局部语法或函数定义（无 Main() 入口），不可直接单独运行。", "Illustrative syntax snippet without a Main() entry point.")
    };
  }
  return { runnable: true };
}
