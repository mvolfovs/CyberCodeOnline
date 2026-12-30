package com.ouvertures.echecs.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ouvertures.echecs.R
import com.ouvertures.echecs.data.Opening
import com.ouvertures.echecs.data.ProgressStore

@Composable
fun HomeScreen(
    openings: List<Opening>,
    progress: ProgressStore,
    onOpen: (Opening) -> Unit,
    onReview: (List<Exercise>) -> Unit,
) {
    val all = openings.flatMap { opening -> opening.lines.map { Exercise(opening, it) } }
    val due = all.filter { progress.isDue(it.line) }
    val learned = all.count { progress[it.line] != null }

    ScreenScaffold(title = "Ouvertures", onBack = null) { insets ->
        LazyColumn(
            Modifier.fillMaxSize().padding(insets),
            contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item { ReviewCard(due, learned, all.size, progress.streak, onReview) }
            for ((white, title) in listOf(true to "Avec les Blancs", false to "Avec les Noirs")) {
                item {
                    Text(
                        title,
                        Modifier.padding(top = 14.dp),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                    )
                }
                items(openings.filter { it.white == white }.sortedBy { it.level }, key = { it.id }) {
                    OpeningCard(it, progress) { onOpen(it) }
                }
            }
        }
    }
}

@Composable
private fun ReviewCard(
    due: List<Exercise>,
    learned: Int,
    total: Int,
    streak: Int,
    onReview: (List<Exercise>) -> Unit,
) {
    Card(
        Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
    ) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                when {
                    learned == 0 -> "Choisissez une première ouverture"
                    due.isEmpty() -> "Révisions à jour"
                    else -> "${plural(due.size, "variante")} à réviser"
                },
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
            )
            Text(
                if (learned == 0) "Apprenez une variante, puis rejouez-la de mémoire. L'app vous la reproposera au bon moment."
                else buildString {
                    append("$learned / $total variantes travaillées")
                    if (streak > 1) append(" · $streak jours d'affilée")
                },
                style = MaterialTheme.typography.bodyMedium,
            )
            if (due.isNotEmpty()) {
                Button(onClick = { onReview(due.shuffled()) }, Modifier.padding(top = 6.dp)) { Text("Réviser") }
            }
        }
    }
}

@Composable
private fun OpeningCard(opening: Opening, progress: ProgressStore, onClick: () -> Unit) {
    val mastered = opening.lines.count { progress[it]?.mastered == true }
    val started = opening.lines.count { progress[it] != null }
    Card(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Row(
            Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Image(
                painterResource(if (opening.white) R.drawable.piece_wn else R.drawable.piece_bn),
                contentDescription = null,
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(DarkSquare)
                    .padding(3.dp),
            )
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(opening.name, style = MaterialTheme.typography.titleMedium)
                Text(
                    "${levelName(opening.level)} · " +
                        if (started == 0) plural(opening.lines.size, "variante")
                        else "$started / ${opening.lines.size} travaillées, $mastered maîtrisées",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (started > 0) {
                    LinearProgressIndicator(
                        progress = { started.toFloat() / opening.lines.size },
                        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                        drawStopIndicator = {},
                    )
                }
            }
        }
    }
}

fun levelName(level: Int): String = when (level) {
    1 -> "Débutant"
    2 -> "Intermédiaire"
    else -> "Avancé"
}

fun plural(count: Int, word: String): String = "$count $word${if (count > 1) "s" else ""}"
