package com.luofu125.frameglean

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import kotlinx.coroutines.launch

fun toolById(id: String?): Tool? = Tool.entries.firstOrNull { it.id == id }

private val DRAWER_GROUPS: List<Pair<Int, List<Tool>>> = listOf(
    R.string.studio to listOf(Tool.Viral, Tool.Material, Tool.Accounts, Tool.Review),
    R.string.links to listOf(Tool.Link),
    R.string.analysis to listOf(Tool.Online, Tool.Info, Tool.Md5),
    R.string.extract to listOf(Tool.Subtitle, Tool.Audio, Tool.Frames, Tool.Cover),
    R.string.convert_group to listOf(Tool.Compress, Tool.Convert, Tool.Gif),
    R.string.picture to listOf(Tool.Crop, Tool.Rotate, Tool.Delogo, Tool.Text, Tool.Pip),
    R.string.time to listOf(Tool.Trim, Tool.Speed, Tool.Mix),
    R.string.about to listOf(Tool.About),
)

private val TAB_TITLES = listOf(R.string.tab_viral, R.string.tab_material, R.string.tab_accounts, R.string.tab_review)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FrameGleanApp(vm: MainViewModel) {
    val nav = rememberNavController()
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val back = nav.currentBackStackEntryAsState().value
    val route = back?.destination?.route
    val toolId = back?.arguments?.getString("id")

    val title = when {
        route == "home" -> stringResource(TAB_TITLES.getOrElse(vm.homeTab) { R.string.app_name })
        route == "tool/{id}" -> toolById(toolId)?.let { stringResource(it.title) } ?: stringResource(R.string.app_name)
        else -> stringResource(R.string.app_name)
    }

    fun go(r: String) {
        nav.navigate(r) {
            popUpTo("home")
            launchSingleTop = true
        }
    }

    fun open(t: Tool) {
        when (t) {
            Tool.Viral -> { vm.homeTab = 0; go("home") }
            Tool.Material -> { vm.homeTab = 1; go("home") }
            Tool.Accounts -> { vm.homeTab = 2; go("home") }
            Tool.Review -> { vm.homeTab = 3; go("home") }
            else -> go("tool/${t.id}")
        }
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            ModalDrawerSheet(modifier = Modifier.width(304.dp)) {
                Column(Modifier.padding(horizontal = 24.dp, vertical = 20.dp)) {
                    Text(
                        stringResource(R.string.app_name),
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        "v" + BuildConfig.VERSION_NAME,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                HorizontalDivider()
                Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
                    for ((groupRes, tools) in DRAWER_GROUPS) {
                        Text(
                            stringResource(groupRes),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.padding(start = 28.dp, top = 16.dp, bottom = 4.dp),
                        )
                        for (t in tools) {
                            val selected = when (t) {
                                Tool.Viral -> route == "home" && vm.homeTab == 0
                                Tool.Material -> route == "home" && vm.homeTab == 1
                                Tool.Accounts -> route == "home" && vm.homeTab == 2
                                Tool.Review -> route == "home" && vm.homeTab == 3
                                else -> route == "tool/{id}" && toolId == t.id
                            }
                            NavigationDrawerItem(
                                label = { Text(stringResource(t.title)) },
                                selected = selected,
                                onClick = {
                                    scope.launch { drawerState.close() }
                                    open(t)
                                },
                                modifier = Modifier.padding(horizontal = 12.dp),
                            )
                        }
                    }
                }
            }
        },
    ) {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = { Text(title) },
                    navigationIcon = {
                        IconButton(onClick = { scope.launch { drawerState.open() } }) {
                            Icon(Icons.Default.Menu, contentDescription = stringResource(R.string.menu))
                        }
                    },
                )
            },
        ) { pad ->
            NavHost(nav, startDestination = "home", modifier = Modifier.padding(pad).fillMaxSize()) {
                composable("home") { HomeScreen(vm) }
                composable("tool/{id}") { entry ->
                    val t = toolById(entry.arguments?.getString("id"))
                    when (t) {
                        null -> Text(stringResource(R.string.invalid))
                        Tool.Link -> LinkScreen(vm)
                        Tool.Online -> OnlineScreen(vm)
                        Tool.Subtitle -> SubtitleScreen(vm)
                        Tool.About -> AboutScreen(vm)
                        else -> ToolScreen(vm, t)
                    }
                }
            }
        }
    }
}
