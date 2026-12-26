package com.luofu125.frameglean

import android.app.Application
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Robolectric-backed Compose smoke tests (no emulator needed). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AppUiTest {
    @get:Rule
    val rule = createComposeRule()

    private fun app(): Application = ApplicationProvider.getApplicationContext()

    private fun launchApp() {
        val app = app()
        Models.init(app)
        val vm = MainViewModel(app)
        rule.setContent { FrameGleanTheme { FrameGleanApp(vm) } }
    }

    @Test
    fun home_tabs_and_review() {
        launchApp()
        rule.onAllNodesWithText("Virals")[0].assertExists()
        rule.onAllNodesWithText("Materials")[0].assertExists()
        rule.onAllNodesWithText("Benchmarks")[0].assertExists()
        rule.onAllNodesWithText("Review")[0].performClick()
        rule.waitForIdle()
        rule.onNodeWithText("This week's to-do").assertExists()
    }

    @Test
    @Config(qualifiers = "zh-rCN")
    fun chinese_locale_strings() {
        launchApp()
        rule.onAllNodesWithText("爆款库")[0].assertExists()
        rule.onAllNodesWithText("素材管理")[0].assertExists()
        rule.onNodeWithText("还没有爆款").assertExists()
    }

    @Test
    fun info_tool_composes() {
        val app = app()
        Models.init(app)
        val vm = MainViewModel(app)
        rule.setContent { FrameGleanTheme { ToolScreen(vm, Tool.Info) } }
        rule.onNodeWithText("Read container, codec and stream parameters").assertExists()
        rule.onNodeWithText("No file selected").assertExists()
    }

    @Test
    fun compress_tool_fields_compose() {
        val app = app()
        Models.init(app)
        val vm = MainViewModel(app)
        rule.setContent { FrameGleanTheme { ToolScreen(vm, Tool.Compress) } }
        rule.onNodeWithText("Codec").assertExists()
        rule.onNodeWithText("H.265").assertExists()
        rule.onNodeWithText("Start").assertExists()
    }

    @Test
    fun subtitle_and_online_and_about_compose() {
        val app = app()
        Models.init(app)
        val vm = MainViewModel(app)
        rule.setContent { FrameGleanTheme { SubtitleScreen(vm) } }
        rule.onNodeWithText("Turn spoken content into a timestamped transcript").assertExists()
    }

    @Test
    fun online_screen_composes() {
        val app = app()
        Models.init(app)
        val vm = MainViewModel(app)
        rule.setContent { FrameGleanTheme { OnlineScreen(vm) } }
        rule.onNodeWithText("Speech models").assertExists()
    }

    @Test
    fun about_screen_composes() {
        val app = app()
        Models.init(app)
        val vm = MainViewModel(app)
        rule.setContent { FrameGleanTheme { AboutScreen(vm) } }
        rule.onNodeWithText("Check for updates").assertExists()
        rule.onNodeWithText("中文").assertExists()
        rule.onNodeWithText("English").assertExists()
    }

    @Test
    fun link_screen_composes() {
        val app = app()
        Models.init(app)
        val vm = MainViewModel(app)
        rule.setContent { FrameGleanTheme { LinkScreen(vm) } }
        rule.onNodeWithText("Resolve").assertExists()
        rule.onNodeWithText("Open page & capture").assertExists()
    }
}
