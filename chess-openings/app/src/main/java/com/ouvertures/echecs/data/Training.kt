package com.ouvertures.echecs.data

import com.ouvertures.echecs.chess.Move
import com.ouvertures.echecs.chess.Position

enum class Answer { CORRECT, OTHER_LINE, WRONG }

/** Récitation d'une variante : l'app joue l'adversaire, l'utilisateur joue son camp. */
data class Drill(
    val opening: Opening,
    val line: Line,
    val ply: Int = 0,
    val mistakes: Int = 0,
    /** Vrai si le coup attendu a déjà été compté comme raté. */
    val failedCurrent: Boolean = false,
) {
    val position: Position get() = line.positions[ply]
    val finished: Boolean get() = ply == line.moves.size
    val userToMove: Boolean get() = !finished && position.whiteToMove == opening.white
    val expected: LineMove? get() = line.moves.getOrNull(ply)

    fun judge(move: Move): Answer = when (move) {
        expected?.move -> Answer.CORRECT
        in opening.knownMoves(position) -> Answer.OTHER_LINE
        else -> Answer.WRONG
    }

    fun advance(): Drill = copy(ply = ply + 1, failedCurrent = false)

    /** Une erreur ou un indice ; un même coup n'est compté qu'une fois. */
    fun fail(): Drill =
        if (failedCurrent) this else copy(mistakes = mistakes + 1, failedCurrent = true)
}

/** [box] : palier de mémorisation ; [dueDay] : jour (epoch) de la prochaine révision. */
data class LineProgress(val box: Int, val dueDay: Long) {
    val mastered: Boolean get() = box >= MASTERED_BOX

    companion object {
        const val MASTERED_BOX = 4
    }
}

/** Répétition espacée de type Leitner. */
object Schedule {
    private val INTERVAL_DAYS = listOf(0L, 1L, 3L, 7L, 16L, 35L, 90L)

    fun next(previous: LineProgress?, mistakes: Int, today: Long): LineProgress {
        val box = previous?.box ?: 0
        return when {
            mistakes > 0 -> LineProgress(box / 2, today)
            // Réviser en avance ne fait pas monter de palier.
            previous != null && previous.dueDay > today -> previous
            else -> {
                val nextBox = (box + 1).coerceAtMost(INTERVAL_DAYS.lastIndex)
                LineProgress(nextBox, today + INTERVAL_DAYS[nextBox])
            }
        }
    }
}
