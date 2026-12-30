package com.ouvertures.echecs.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val Light = lightColorScheme(
    primary = Color(0xFF2F5D50),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFCFE5DB),
    onPrimaryContainer = Color(0xFF0C2A21),
    secondaryContainer = Color(0xFFDDE7E1),
    onSecondaryContainer = Color(0xFF1B2B25),
    background = Color(0xFFF7F8F5),
    onBackground = Color(0xFF1A1C1A),
    surface = Color(0xFFF7F8F5),
    onSurface = Color(0xFF1A1C1A),
    surfaceVariant = Color(0xFFE3E8E3),
    onSurfaceVariant = Color(0xFF465049),
    surfaceContainerLow = Color.White,
    surfaceContainerHighest = Color(0xFFE3E8E3),
    error = Color(0xFFB3261E),
)

private val Dark = darkColorScheme(
    primary = Color(0xFF9FD3BF),
    onPrimary = Color(0xFF06382A),
    primaryContainer = Color(0xFF24493D),
    onPrimaryContainer = Color(0xFFCFE5DB),
    secondaryContainer = Color(0xFF33423B),
    onSecondaryContainer = Color(0xFFDDE7E1),
    background = Color(0xFF121513),
    onBackground = Color(0xFFE2E5E1),
    surface = Color(0xFF121513),
    onSurface = Color(0xFFE2E5E1),
    surfaceVariant = Color(0xFF323A35),
    onSurfaceVariant = Color(0xFFBEC8C1),
    surfaceContainerLow = Color(0xFF1C211E),
    surfaceContainerHighest = Color(0xFF323A35),
    error = Color(0xFFF2B8B5),
)

@Composable
fun AppTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) Dark else Light, content = content)
}
