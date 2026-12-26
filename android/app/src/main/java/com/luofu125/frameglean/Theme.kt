package com.luofu125.frameglean

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

// FlClash / prism_ui palette from the Windows build (copper seed on warm dark).
val Bg = Color(0xFF171310)
val CardBg = Color(0xFF292522)
val TextMain = Color(0xFFFFF4EF)
val TextSub = Color(0xFFD7C3B6)
val Copper = Color(0xFFCE8B59)

private val Scheme = darkColorScheme(
    primary = Color(0xFFFFB782),
    onPrimary = Color(0xFF4A2600),
    primaryContainer = Color(0xFF5C3A21),
    onPrimaryContainer = Color(0xFFFFDCC2),
    secondary = TextSub,
    onSecondary = Color(0xFF3B2F27),
    secondaryContainer = Color(0xFF3B2F27),
    onSecondaryContainer = Color(0xFFF3DFD3),
    tertiary = Copper,
    onTertiary = Color(0xFF3F2200),
    background = Bg,
    onBackground = TextMain,
    surface = Bg,
    onSurface = TextMain,
    surfaceVariant = CardBg,
    onSurfaceVariant = TextSub,
    surfaceContainerLowest = Color(0xFF120F0D),
    surfaceContainerLow = Color(0xFF1D1815),
    surfaceContainer = Color(0xFF221E1B),
    surfaceContainerHigh = CardBg,
    surfaceContainerHighest = Color(0xFF332E2A),
    outline = Color(0xFF8F8178),
    outlineVariant = Color(0xFF473F39),
    error = Color(0xFFFFB4AB),
    onError = Color(0xFF690005),
)

private val AppShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(18.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun FrameGleanTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = Scheme, shapes = AppShapes, content = content)
}
