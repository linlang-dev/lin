package io.github.linlang.lin

import com.intellij.openapi.application.PathManager
import com.intellij.openapi.diagnostic.logger
import org.jetbrains.plugins.textmate.api.TextMateBundleProvider
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.nio.file.StandardCopyOption

/**
 * 把插件 jar 内的 TextMate bundle（与 VS Code 插件共用同一份语法）解压到 IDE system 目录后注册，
 * 避免 TextMate 插件直接读取 jar 内路径。
 */
class LinTextMateBundleProvider : TextMateBundleProvider {
    override fun getBundles(): List<TextMateBundleProvider.PluginBundle> {
        val dir = extractBundle() ?: return emptyList()
        return listOf(TextMateBundleProvider.PluginBundle("Lin", dir))
    }

    private fun extractBundle(): Path? = runCatching {
        val target = Paths.get(PathManager.getSystemPath(), "lin-textmate", "lin")
        for (rel in BUNDLE_FILES) {
            val stream = javaClass.getResourceAsStream("/textmate/lin/$rel")
                ?: error("missing bundled resource /textmate/lin/$rel")
            stream.use {
                val dest = target.resolve(rel)
                Files.createDirectories(dest.parent)
                Files.copy(it, dest, StandardCopyOption.REPLACE_EXISTING)
            }
        }
        target
    }.onFailure { LOG.warn("Failed to extract Lin TextMate bundle", it) }.getOrNull()

    companion object {
        private val LOG = logger<LinTextMateBundleProvider>()
        private val BUNDLE_FILES = listOf("package.json", "syntaxes/lin.tmLanguage.json")
    }
}
