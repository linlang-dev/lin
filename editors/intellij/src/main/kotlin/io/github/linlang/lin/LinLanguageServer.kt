package io.github.linlang.lin

import com.intellij.execution.configurations.GeneralCommandLine
import com.intellij.openapi.project.Project
import com.redhat.devtools.lsp4ij.LanguageServerFactory
import com.redhat.devtools.lsp4ij.server.OSProcessStreamConnectionProvider
import com.redhat.devtools.lsp4ij.server.StreamConnectionProvider
import java.io.File

class LinLanguageServer(project: Project) : OSProcessStreamConnectionProvider() {
    init {
        val commandLine = GeneralCommandLine(LinExecutable.resolve(project), "lsp")
        project.basePath?.let { commandLine.withWorkDirectory(File(it)) }
        setCommandLine(commandLine)
    }
}

class LinLanguageServerFactory : LanguageServerFactory {
    override fun createConnectionProvider(project: Project): StreamConnectionProvider = LinLanguageServer(project)
}
