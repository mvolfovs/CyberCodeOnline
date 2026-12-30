package com.ouvertures.echecs.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ouvertures.echecs.chess.Move
import com.ouvertures.echecs.data.Answer
import com.ouvertures.echecs.data.Drill
import com.ouvertures.echecs.data.ProgressStore
import kotlinx.coroutines.delay

private const val REPLY_DELAY_MS = 550L
private const val WRONG_FLASH_MS = 700L

/** Enchaîne les variantes de [queue], à rejouer de mémoire. */
@Composable
fun TrainScreen(queue: List<Exercise>, progress: ProgressStore, onClose: () -> Unit) {
    var index by remember { mutableIntStateOf(0) }
    var attempt by remember { mutableIntStateOf(0) }
    val exercise = queue[index]
    ScreenScaffold(
        title = if (queue.size > 1) "Entraînement ${index + 1} / ${queue.size}" else "Entraînement",
        onBack = onClose,
    ) { insets ->
        key(index, attempt) {
            DrillContent(
                exercise = exercise,
                modifier = Modifier.padding(insets),
                onFinished = { mistakes -> progress.record(exercise.line, mistakes) },
                onRetry = { attempt++ },
                nextLabel = if (index < queue.lastIndex) "Variante suivante" else "Terminer",
                onNext = { if (index < queue.lastIndex) index++ else onClose() },
            )
        }
    }
}

private enum class Feedback { NONE, CORRECT, OTHER_LINE, WRONG, HINT }

@Composable
private fun DrillContent(
    exercise: Exercise,
    modifier: Modifier,
    onFinished: (mistakes: Int) -> Unit,
    onRetry: () -> Unit,
    nextLabel: String,
    onNext: () -> Unit,
) {
    var drill by remember { mutableStateOf(Drill(exercise.opening, exercise.line)) }
    var feedback by remember { mutableStateOf(Feedback.NONE) }
    var wrongSquare by remember { mutableStateOf<Int?>(null) }
    val haptics = LocalHapticFeedback.current

    LaunchedEffect(drill.ply) {
        if (drill.finished) {
            onFinished(drill.mistakes)
        } else if (!drill.userToMove) {
            delay(REPLY_DELAY_MS)
            drill = drill.advance()
        }
    }
    LaunchedEffect(wrongSquare) {
        if (wrongSquare != null) {
            delay(WRONG_FLASH_MS)
            wrongSquare = null
        }
    }

    fun play(move: Move) {
        when (drill.judge(move)) {
            Answer.CORRECT -> {
                feedback = Feedback.CORRECT
                wrongSquare = null
                drill = drill.advance()
            }
            Answer.OTHER_LINE -> feedback = Feedback.OTHER_LINE
            Answer.WRONG -> {
                haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                feedback = Feedback.WRONG
                wrongSquare = move.to
                drill = drill.fail()
            }
        }
    }

    val line = exercise.line
    val lastUserMove = (drill.ply - 1 downTo 0).firstOrNull { (it % 2 == 0) == exercise.opening.white }

    Column(modifier.fillMaxSize().padding(horizontal = 12.dp)) {
        ChessBoard(
            position = drill.position,
            whiteAtBottom = exercise.opening.white,
            lastMove = line.moves.getOrNull(drill.ply - 1)?.move,
            hint = drill.expected?.move.takeIf { feedback == Feedback.HINT && drill.userToMove },
            wrongSquare = wrongSquare,
            onMove = if (drill.userToMove) ::play else null,
        )
        LinearProgressIndicator(
            progress = { drill.ply.toFloat() / line.moves.size },
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
            drawStopIndicator = {},
        )
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(
                "${exercise.opening.name} · ${line.name}",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            val lastMoveText = lastUserMove?.let { "${moveNumber(it)}${line.moves[it].french}" }
            val (title, body) = when {
                drill.finished && drill.mistakes == 0 -> "Sans faute !" to line.moves.last().comment
                drill.finished -> "Terminé, ${plural(drill.mistakes, "coup")} à revoir" to
                    "Recommencez pour fixer la variante : elle reste à réviser aujourd'hui."
                feedback == Feedback.WRONG -> "Ce n'est pas le coup" to
                    "Réessayez, ou demandez un indice."
                feedback == Feedback.OTHER_LINE -> "Bon coup, mais autre variante" to
                    "Ce coup est dans votre répertoire. Cherchez celui de cette variante ; aucune faute n'est comptée."
                feedback == Feedback.HINT -> "Jouez ${drill.expected?.french.orEmpty()}" to drill.expected?.comment
                lastMoveText != null -> "$lastMoveText, bien joué" to line.moves[lastUserMove].comment
                else -> "À vous de jouer" to
                    "Rejouez la variante de mémoire avec les ${if (exercise.opening.white) "Blancs" else "Noirs"}."
            }
            Text(
                title,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = if (feedback == Feedback.WRONG && !drill.finished) MaterialTheme.colorScheme.error
                else MaterialTheme.colorScheme.onSurface,
            )
            if (body != null) Text(body, style = MaterialTheme.typography.bodyLarge)
        }
        Row(
            Modifier.fillMaxWidth().padding(vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (drill.finished) {
                FilledTonalButton(onRetry, Modifier.weight(1f)) { Text("Recommencer") }
                Button(onNext, Modifier.weight(1f)) { Text(nextLabel) }
            } else {
                FilledTonalButton(
                    onClick = {
                        drill = drill.fail()
                        feedback = Feedback.HINT
                        wrongSquare = null
                    },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = drill.userToMove && feedback != Feedback.HINT,
                ) { Text("Indice") }
            }
        }
    }
}
