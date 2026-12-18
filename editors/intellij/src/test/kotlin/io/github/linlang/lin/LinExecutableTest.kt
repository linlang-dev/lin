package io.github.linlang.lin

import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.nio.file.Files
import java.nio.file.Path

class LinExecutableTest {
    @get:Rule
    val tmp = TemporaryFolder()

    private val binName = if (System.getProperty("os.name").lowercase().contains("win")) "lin.exe" else "lin"

    private fun fakeLin(dir: Path): Path {
        val bin = dir.resolve(".lin").resolve("bin")
        Files.createDirectories(bin)
        return Files.createFile(bin.resolve(binName)).toRealPath()
    }

    @Test
    fun configuredPathWins() {
        val ws = tmp.newFolder("ws").toPath()
        fakeLin(ws)
        val custom = fakeLin(tmp.newFolder("custom").toPath())
        assertEquals(custom.toString(), LinExecutable.resolve("  $custom  ", ws.toString(), null))
    }

    @Test
    fun workspaceRoot() {
        val ws = tmp.newFolder("ws").toPath()
        val lin = fakeLin(ws)
        assertEquals(lin.toString(), LinExecutable.resolve("", ws.toString(), null))
    }

    @Test
    fun aggregateWorkspaceSubdirectory() {
        // lin-community 布局：根目录无 .lin，编译器位于 lin/.lin/bin/lin
        val ws = tmp.newFolder("lin-community").toPath()
        Files.createDirectories(ws.resolve("uuid"))
        val lin = fakeLin(ws.resolve("lin"))
        assertEquals(lin.toString(), LinExecutable.resolve("", ws.toString(), null))
    }

    @Test
    fun libraryOpenedAloneFindsSiblingCompiler() {
        // 单独打开 lin-community/uuid 时，向上查找 ../lin/.lin/bin/lin
        val ws = tmp.newFolder("lin-community").toPath()
        val lib = Files.createDirectories(ws.resolve("uuid"))
        val lin = fakeLin(ws.resolve("lin"))
        assertEquals(lin.toString(), LinExecutable.resolve("", lib.toString(), null))
    }

    @Test
    fun userHomeInstall() {
        val ws = tmp.newFolder("project").toPath()
        val home = tmp.newFolder("home").toPath()
        val lin = fakeLin(home)
        assertEquals(lin.toString(), LinExecutable.resolve("", ws.toString(), home.toString()))
    }

    @Test
    fun symlinkIsCanonicalized() {
        val real = fakeLin(tmp.newFolder("real").toPath())
        val link = tmp.root.toPath().resolve("lin-link")
        Files.createSymbolicLink(link, real)
        assertEquals(real.toString(), LinExecutable.resolve(link.toString(), null, null))
    }

    @Test
    fun fallsBackToPath() {
        val ws = tmp.newFolder("empty").toPath()
        assertEquals("lin", LinExecutable.resolve("", ws.toString(), tmp.newFolder("nohome").toString()))
    }
}
