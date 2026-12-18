package io.github.linlang.lin

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.components.PersistentStateComponent
import com.intellij.openapi.components.State
import com.intellij.openapi.components.Storage

@State(name = "LinSettings", storages = [Storage("lin.xml")])
class LinSettings : PersistentStateComponent<LinSettings.State> {

    data class State(var executablePath: String = "")

    private var state = State()

    override fun getState(): State = state

    override fun loadState(state: State) {
        this.state = state
    }

    companion object {
        fun getInstance(): LinSettings = ApplicationManager.getApplication().getService(LinSettings::class.java)
    }
}
