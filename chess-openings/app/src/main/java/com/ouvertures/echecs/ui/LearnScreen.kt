package com.ouvertures.echecs.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ouvertures.echecs.data.Line

/** Lecture commentée d'une variante, coup par coup. */
@Composable
fun LearnScreen(exercise: Exercise, onBack: () -> Unit, onTrain: () -> Unit) {
    val (opening, line) = exercise
    var ply by remember { mutableIntStateOf(0) }
    var forward by remember { mutableStateOf(true) }
    var whiteAtBottom by remember { mutableStateOf(opening.white) }
    fun goTo(target: Int) {
        forward = target > ply
        ply = target
    }

    ScreenScaffold(
        title = line.name,
        onBack = onBack,
        actions = { TextButton({ whiteAtBottom = !whiteAtBottom }) { Text("Retourner") } },
    ) { insets ->
        Column(Modifier.fillMaxSize().padding(insets).padding(horizontal = 12.dp)) {
            ChessBoard(
                position = line.positions[ply],
                whiteAtBottom = whiteAtBottom,
                lastMove = line.moves.getOrNull(ply - 1)?.move,
                animate = forward,
            )
            Column(
                Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                val move = line.moves.getOrNull(ply - 1)
                Text(
                    if (move == null) opening.name else "${moveNumber(ply - 1)}${move.french}",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                )
                val comment = if (move == null) opening.idea else move.comment
                if (comment != null) Text(comment, style = MaterialTheme.typography.bodyLarge)
                MoveList(line, ply, ::goTo)
            }
            Row(
                Modifier.fillMaxWidth().padding(vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                FilledTonalButton({ goTo(ply - 1) }, Modifier.weight(1f), enabled = ply > 0) { Text("Précédent") }
                if (ply < line.moves.size) {
                    Button({ goTo(ply + 1) }, Modifier.weight(1f)) { Text("Suivant") }
                } else {
                    Button(onTrain, Modifier.weight(1f)) { Text("S'entraîner") }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MoveList(line: Line, ply: Int, onSelect: (Int) -> Unit) {
    FlowRow {
        line.moves.forEachIndexed { i, move ->
            val current = i == ply - 1
            Text(
                (if (i % 2 == 0) "${i / 2 + 1}. " else "") + move.french,
                Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .background(if (current) MaterialTheme.colorScheme.primaryContainer else Color.Transparent)
                    .clickable { onSelect(i + 1) }
                    .padding(horizontal = 7.dp, vertical = 6.dp),
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = if (current) FontWeight.Bold else FontWeight.Normal,
            )
        }
    }
}

/** « 3. » pour un coup blanc, « 3… » pour un coup noir. */
fun moveNumber(moveIndex: Int): String = "${moveIndex / 2 + 1}${if (moveIndex % 2 == 0) ". " else "… "}"
