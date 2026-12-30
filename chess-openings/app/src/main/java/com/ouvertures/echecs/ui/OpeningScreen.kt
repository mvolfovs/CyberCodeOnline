package com.ouvertures.echecs.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ouvertures.echecs.data.Line
import com.ouvertures.echecs.data.Opening
import com.ouvertures.echecs.data.ProgressStore

@Composable
fun OpeningScreen(
    opening: Opening,
    progress: ProgressStore,
    onBack: () -> Unit,
    onLearn: (Line) -> Unit,
    onTrain: (List<Line>) -> Unit,
) {
    ScreenScaffold(title = opening.name, onBack = onBack) { insets ->
        LazyColumn(
            Modifier.fillMaxSize().padding(insets),
            contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Vous jouez les ${if (opening.white) "Blancs" else "Noirs"} · " +
                            "${levelName(opening.level)} · ${opening.eco}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(opening.idea, style = MaterialTheme.typography.bodyLarge)
                    Text("Plans à retenir", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    for (plan in opening.plans) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("•")
                            Text(plan, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                    OutlinedButton(
                        onClick = { onTrain(opening.lines.shuffled()) },
                        modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                    ) { Text("Tout enchaîner (${plural(opening.lines.size, "variante")})") }
                }
            }
            items(opening.lines, key = { it.id }) { line ->
                LineCard(line, status(line, progress), { onLearn(line) }, { onTrain(listOf(line)) })
            }
        }
    }
}

@Composable
private fun LineCard(line: Line, status: String, onLearn: () -> Unit, onTrain: () -> Unit) {
    Card(
        Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(line.name, style = MaterialTheme.typography.titleMedium)
            Text(
                notation(line, 10) + " …",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(status, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                FilledTonalButton(onLearn, Modifier.weight(1f)) { Text("Apprendre") }
                Button(onTrain, Modifier.weight(1f)) { Text("S'entraîner") }
            }
        }
    }
}

private fun status(line: Line, progress: ProgressStore): String {
    val state = progress[line] ?: return "Nouvelle"
    val prefix = if (state.mastered) "Maîtrisée" else "En cours"
    return when (val days = progress.daysUntilDue(line)) {
        null, 0L -> "$prefix · à réviser aujourd'hui"
        1L -> "$prefix · révision demain"
        else -> "$prefix · révision dans $days jours"
    }
}

/** Les [plies] premiers demi-coups en notation française : « 1.e4 e5 2.Cf3 ». */
fun notation(line: Line, plies: Int): String =
    line.moves.take(plies).mapIndexed { i, m -> if (i % 2 == 0) "${i / 2 + 1}.${m.french}" else m.french }
        .joinToString(" ")
