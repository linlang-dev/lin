package io.github.linlang.lin

import com.intellij.openapi.project.Project
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths

/**
 * 按与 VS Code 插件一致的顺序查找 lin 可执行文件：
 * 1. 设置项 lin.executablePath
 * 2. 项目根目录 .lin/bin/lin(.exe)
 * 3. 项目根目录的一级子目录（例如 lin-community 聚合工作区里的 lin/）
 * 4. 项目根目录的上级目录中的 lin/ 子目录
 * 5. ~/.lin/bin/lin(.exe)（官方安装脚本默认位置）
 * 6. PATH 中的 lin
 *
 * 命中文件后解析为真实路径：lin lsp 按自身所在目录查找 std/ 与 core/，
 * 经符号链接启动时保留软链路径会找不到标准库。
 */
object LinExecutable {
    private val binName: String = if (System.getProperty("os.name").lowercase().contains("win")) "lin.exe" else "lin"

    fun resolve(project: Project?): String =
        resolve(LinSettings.getInstance().state.executablePath, project?.basePath, System.getProperty("user.home"))

    internal fun resolve(configured: String, basePath: String?, userHome: String?): String {
        val trimmed = configured.trim()
        if (trimmed.isNotEmpty()) {
            return canonicalize(Paths.get(trimmed))
        }
        for (dir in candidateDirs(basePath, userHome)) {
            val candidate = dir.resolve(".lin").resolve("bin").resolve(binName)
            if (Files.isRegularFile(candidate)) {
                return canonicalize(candidate)
            }
        }
        return "lin"
    }

    internal fun candidateDirs(basePath: String?, userHome: String?): List<Path> {
        val dirs = LinkedHashSet<Path>()
        if (!basePath.isNullOrBlank()) {
            val root = Paths.get(basePath)
            dirs.add(root)
            runCatching {
                Files.list(root).use { stream ->
                    stream
                        .filter { Files.isDirectory(it) }
                        .filter { !it.fileName.toString().startsWith(".") && it.fileName.toString() != "node_modules" }
                        .sorted()
                        .forEach { dirs.add(it) }
                }
            }
            var parent = root.parent
            var depth = 0
            while (parent != null && depth < 3) {
                dirs.add(parent.resolve("lin"))
                parent = parent.parent
                depth++
            }
        }
        if (!userHome.isNullOrBlank()) {
            // 官方安装脚本把 lin 装在 ~/.lin/bin/lin，候选目录是 home 本身（再拼 .lin/bin/lin）。
            dirs.add(Paths.get(userHome))
        }
        return dirs.toList()
    }

    private fun canonicalize(path: Path): String =
        runCatching { path.toRealPath().toString() }.getOrElse { path.toAbsolutePath().toString() }
}
