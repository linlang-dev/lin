package io.github.linlang.lin

import com.intellij.openapi.fileChooser.FileChooserDescriptorFactory
import com.intellij.openapi.options.Configurable
import com.intellij.openapi.ui.TextFieldWithBrowseButton
import com.intellij.ui.components.JBLabel
import com.intellij.util.ui.FormBuilder
import javax.swing.JComponent

class LinConfigurable : Configurable {
    private var executableField: TextFieldWithBrowseButton? = null

    override fun getDisplayName(): String = "Lin"

    override fun createComponent(): JComponent {
        val field = TextFieldWithBrowseButton()
        field.addBrowseFolderListener(
            null,
            FileChooserDescriptorFactory.singleFile()
                .withTitle("Lin Executable")
                .withDescription("Select the lin executable")
        )
        executableField = field
        return FormBuilder.createFormBuilder()
            .addLabeledComponent(JBLabel("Lin executable:"), field, 1, false)
            .addComponentToRightColumn(JBLabel("Leave empty to auto-detect .lin/bin/lin in the workspace, ~/.lin/bin/lin, or 'lin' on PATH."), 1)
            .addComponentFillVertically(javax.swing.JPanel(), 0)
            .panel
    }

    override fun isModified(): Boolean =
        executableField?.text?.trim() != LinSettings.getInstance().state.executablePath

    override fun apply() {
        LinSettings.getInstance().state.executablePath = executableField?.text?.trim().orEmpty()
    }

    override fun reset() {
        executableField?.text = LinSettings.getInstance().state.executablePath
    }

    override fun disposeUIResources() {
        executableField = null
    }
}
