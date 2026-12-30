package com.ouvertures.echecs.data

import com.ouvertures.echecs.chess.Move
import com.ouvertures.echecs.chess.Position
import com.ouvertures.echecs.chess.San

data class LineMove(val san: String, val move: Move, val comment: String?) {
    val french: String get() = San.toFrench(san)
}

data class Line(
    val id: String,
    val name: String,
    val moves: List<LineMove>,
) {
    /** positions[i] est la position avant le coup i ; la dernière est la position finale. */
    val positions: List<Position> = moves.runningFold(Position.START) { pos, m -> pos.play(m.move) }
}

data class Opening(
    val id: String,
    val name: String,
    val white: Boolean,
    val eco: String,
    val level: Int,
    val idea: String,
    val plans: List<String>,
    val lines: List<Line>,
) {
    /** Tous les coups du répertoire dans une position donnée, transpositions comprises. */
    fun knownMoves(position: Position): Set<Move> =
        lines.flatMapTo(mutableSetOf()) { line ->
            line.moves.indices.filter { line.positions[it] == position }.map { line.moves[it].move }
        }
}

/**
 * Lit le format de `assets/openings.txt` (décrit en tête de ce fichier).
 * Toute erreur de contenu lève une exception ; les tests chargent le fichier complet.
 */
object OpeningParser {
    private val TOKEN = Regex("""\{([^}]*)\}|\S+""")
    private val MOVE_NUMBER = Regex("""\d+\.+""")

    fun parse(text: String): List<Opening> =
        text.lines().filterNot { it.startsWith("//") }.joinToString("\n")
            .split(Regex("(?m)^# ")).drop(1).map(::parseOpening)

    private fun parseOpening(block: String): Opening {
        val sections = block.split(Regex("(?m)^== "))
        val header = sections.first().lines().filter { it.isNotBlank() }
        val fields = header.drop(1).map { it.substringBefore(":").trim() to it.substringAfter(":").trim() }
        fun field(key: String) =
            fields.firstOrNull { it.first == key }?.second ?: error("« $key » manquant : ${header.first()}")

        val openingId = field("id")
        return Opening(
            id = openingId,
            name = header.first().trim(),
            white = when (val side = field("camp")) {
                "blancs" -> true
                "noirs" -> false
                else -> error("camp inconnu : $side")
            },
            eco = field("eco"),
            level = field("niveau").toInt(),
            idea = field("idee"),
            plans = fields.filter { it.first == "plan" }.map { it.second },
            lines = sections.drop(1).map { parseLine(openingId, it) },
        )
    }

    private fun parseLine(openingId: String, block: String): Line {
        val (id, name) = block.lineSequence().first().split("|").map { it.trim() }
        val moves = mutableListOf<LineMove>()
        var position = Position.START
        for (token in TOKEN.findAll(block.substringAfter("\n"))) {
            val text = token.value
            if (text.startsWith("{")) {
                moves += moves.removeAt(moves.lastIndex)
                    .copy(comment = token.groupValues[1].replace(Regex("\\s+"), " ").trim())
            } else if (!MOVE_NUMBER.matches(text)) {
                val move = try {
                    San.parse(position, text)
                } catch (e: IllegalArgumentException) {
                    throw IllegalArgumentException("$openingId/$id, demi-coup ${moves.size + 1} : ${e.message}", e)
                }
                moves += LineMove(text, move, null)
                position = position.play(move)
            }
        }
        return Line("$openingId/$id", name, moves)
    }
}
