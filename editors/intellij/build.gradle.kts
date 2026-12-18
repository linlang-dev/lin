import org.jetbrains.intellij.platform.gradle.extensions.intellijPlatform
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("java")
    id("org.jetbrains.kotlin.jvm") version "2.5.0"
    id("org.jetbrains.intellij.platform")
}

group = providers.gradleProperty("pluginGroup").get()
version = providers.gradleProperty("pluginVersion").get()

repositories {
    mavenCentral()
    intellijPlatform {
        defaultRepositories()
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")

    intellijPlatform {
        intellijIdea(providers.gradleProperty("platformVersion"))
        bundledPlugin("org.jetbrains.plugins.textmate")
        plugin("com.redhat.devtools.lsp4ij", providers.gradleProperty("lsp4ijVersion").get())
        pluginVerifier()
        zipSigner()
    }
}

kotlin {
    jvmToolchain(21)
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_21)
    }
}

intellijPlatform {
    // 插件只有一个设置页，无需为 Settings 搜索生成索引，省去构建时启动无头 IDE。
    buildSearchableOptions = false

    pluginConfiguration {
        id = "io.github.linlang.lin"
        name = providers.gradleProperty("pluginName")
        version = providers.gradleProperty("pluginVersion")
        description = """
            <p>Official <a href="https://linlang-dev.github.io/lin/">Lin</a> language support for IntelliJ-based IDEs.</p>
            <ul>
              <li>Syntax highlighting via the shared TextMate grammar</li>
              <li>Language server powered by the built-in <code>lin lsp</code>: diagnostics, hover, go to definition, find usages, rename, completion, document symbols, and formatting</li>
              <li>Automatic <code>lin</code> executable discovery (<code>.lin/bin/lin</code>, workspace subdirectories, <code>~/.lin/bin/lin</code>, <code>PATH</code>) with a configurable path under Settings | Tools | Lin</li>
            </ul>
        """.trimIndent()
        ideaVersion {
            sinceBuild = providers.gradleProperty("pluginSinceBuild")
            untilBuild = provider { null }
        }
        vendor {
            name = "Lin Community"
            url = "https://linlang-dev.github.io/lin/"
        }
    }
    publishing {
        token = providers.environmentVariable("PUBLISH_TOKEN")
        channels = listOf("default")
    }
    signing {
        certificateChain = providers.environmentVariable("JETBRAINS_CERTIFICATE_CHAIN")
        privateKey = providers.environmentVariable("JETBRAINS_PRIVATE_KEY")
        password = providers.environmentVariable("JETBRAINS_PRIVATE_KEY_PASSWORD")
    }
    pluginVerification {
        ides {
            // 仅校验构建所针对的平台版本，避免下载多个 IDE 发行版；发版前可临时改为 recommended()。
            current()
        }
    }
}

// TextMate 语法以 editors/vscode/syntaxes/lin.tmLanguage.json 为唯一来源，打包前同步，避免两份语法漂移。
val syncTextMateGrammar = tasks.register<Copy>("syncTextMateGrammar") {
    from(layout.projectDirectory.file("../vscode/syntaxes/lin.tmLanguage.json"))
    into(layout.projectDirectory.dir("src/main/resources/textmate/lin/syntaxes"))
}

tasks.named("processResources") {
    dependsOn(syncTextMateGrammar)
}
