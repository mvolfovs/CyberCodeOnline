package com.ouvertures.echecs.chess

/** Notation algébrique : lecture en anglais (standard PGN), affichage en français. */
object San {
    private val PATTERN = Regex("([KQRBN]?)([a-h]?)([1-8]?)x?([a-h][1-8])(?:=([QRBN]))?")

    fun parse(position: Position, san: String): Move {
        val clean = san.trimEnd('+', '#', '!', '?')
        val candidates = if (clean == "O-O" || clean == "O-O-O") {
            val king = position.kingSquare(position.whiteToMove)
            val target = if (clean == "O-O") king + 2 else king - 2
            position.legalMoves().filter { it.from == king && it.to == target }
        } else {
            val match = PATTERN.matchEntire(clean) ?: throw IllegalArgumentException("Coup illisible : $san")
            val (piece, file, rank, target, promotion) = match.destructured
            val kind = piece.ifEmpty { "P" }[0].lowercaseChar()
            position.legalMoves().filter { move ->
                move.to == squareOf(target) &&
                    position.pieceAt(move.from).lowercaseChar() == kind &&
                    (file.isEmpty() || squareName(move.from)[0] == file[0]) &&
                    (rank.isEmpty() || squareName(move.from)[1] == rank[0]) &&
                    move.promotion == promotion.firstOrNull()?.lowercaseChar()
            }
        }
        return candidates.singleOrNull()
            ?: throw IllegalArgumentException("Coup ${if (candidates.isEmpty()) "illégal" else "ambigu"} : $san")
    }

    fun toFrench(san: String): String = san.map { FRENCH[it] ?: it }.joinToString("")

    private val FRENCH = mapOf('K' to 'R', 'Q' to 'D', 'R' to 'T', 'B' to 'F', 'N' to 'C')
}
