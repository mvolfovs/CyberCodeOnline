package com.ouvertures.echecs.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.ui.text.style.TextOverflow
import com.ouvertures.echecs.data.Line
import com.ouvertures.echecs.data.Opening
import com.ouvertures.echecs.data.ProgressStore

/** Une variante avec l'ouverture dont elle fait partie. */
data class Exercise(val opening: Opening, val line: Line)

private sealed interface Screen {
    data object Home : Screen
    data class Detail(val opening: Opening) : Screen
    data class Learn(val exercise: Exercise) : Screen
    data class Train(val queue: List<Exercise>) : Screen
}

@Composable
fun App(openings: List<Opening>, progress: ProgressStore) {
    val stack = remember { mutableStateListOf<Screen>(Screen.Home) }
    val back: () -> Unit = { if (stack.size > 1) stack.removeAt(stack.lastIndex) }
    BackHandler(enabled = stack.size > 1, onBack = back)

    val screen = stack.last()
    key(screen) {
        when (screen) {
            Screen.Home -> HomeScreen(
                openings = openings,
                progress = progress,
                onOpen = { stack += Screen.Detail(it) },
                onReview = { stack += Screen.Train(it) },
            )
            is Screen.Detail -> OpeningScreen(
                opening = screen.opening,
                progress = progress,
                onBack = back,
                onLearn = { stack += Screen.Learn(Exercise(screen.opening, it)) },
                onTrain = { lines -> stack += Screen.Train(lines.map { Exercise(screen.opening, it) }) },
            )
            is Screen.Learn -> LearnScreen(
                exercise = screen.exercise,
                onBack = back,
                onTrain = { stack[stack.lastIndex] = Screen.Train(listOf(screen.exercise)) },
            )
            is Screen.Train -> TrainScreen(queue = screen.queue, progress = progress, onClose = back)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ScreenScaffold(
    title: String,
    onBack: (() -> Unit)?,
    actions: @Composable RowScope.() -> Unit = {},
    content: @Composable (PaddingValues) -> Unit,
) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = {
                    if (onBack != null) IconButton(onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Retour")
                    }
                },
                actions = actions,
            )
        },
        content = content,
    )
}
