package com.ouvertures.echecs.chess

import kotlin.math.abs

/** Cases numérotées de 0 (a1) à 63 (h8). */
fun squareName(square: Int): String = "${'a' + square % 8}${'1' + square / 8}"

fun squareOf(name: String): Int = (name[0] - 'a') + (name[1] - '1') * 8

/** [promotion] est une lettre minuscule (q, r, b, n) ou null. */
data class Move(val from: Int, val to: Int, val promotion: Char? = null)

/**
 * Position immuable. Les pièces suivent la notation FEN : majuscules pour les Blancs,
 * minuscules pour les Noirs, '.' pour une case vide.
 */
data class Position(
    val board: String,
    val whiteToMove: Boolean,
    val castling: String,
    val enPassant: Int?,
) {
    fun pieceAt(square: Int): Char = board[square]

    fun isOwnPiece(square: Int): Boolean =
        board[square] != '.' && board[square].isUpperCase() == whiteToMove

    fun isCheck(): Boolean = isAttacked(kingSquare(whiteToMove), byWhite = !whiteToMove)

    fun kingSquare(white: Boolean): Int = board.indexOf(if (white) 'K' else 'k')

    fun legalMoves(): List<Move> = pseudoLegalMoves().filter { move ->
        val next = play(move)
        !next.isAttacked(next.kingSquare(whiteToMove), byWhite = !whiteToMove)
    }

    /** Joue un coup supposé légal. */
    fun play(move: Move): Position {
        val cells = board.toCharArray()
        val piece = cells[move.from]
        val isPawn = piece.lowercaseChar() == 'p'
        cells[move.from] = '.'
        cells[move.to] = when {
            move.promotion == null -> piece
            whiteToMove -> move.promotion.uppercaseChar()
            else -> move.promotion
        }
        if (isPawn && move.to == enPassant) {
            cells[if (whiteToMove) move.to - 8 else move.to + 8] = '.'
        }
        if (piece.lowercaseChar() == 'k' && abs(move.to - move.from) == 2) {
            val kingside = move.to > move.from
            val rookFrom = if (kingside) move.from + 3 else move.from - 4
            val rookTo = if (kingside) move.from + 1 else move.from - 1
            cells[rookTo] = cells[rookFrom]
            cells[rookFrom] = '.'
        }
        val lostRights = buildString {
            for (square in listOf(move.from, move.to)) when (square) {
                A1 -> append('Q')
                E1 -> append("KQ")
                H1 -> append('K')
                A8 -> append('q')
                E8 -> append("kq")
                H8 -> append('k')
            }
        }
        return Position(
            board = String(cells),
            whiteToMove = !whiteToMove,
            castling = castling.filterNot { it in lostRights },
            enPassant = if (isPawn && abs(move.to - move.from) == 16) (move.from + move.to) / 2 else null,
        )
    }

    private fun isAttacked(square: Int, byWhite: Boolean): Boolean {
        fun has(target: Int?, kinds: String) =
            target != null && board[target] != '.' &&
                board[target].isUpperCase() == byWhite && board[target].lowercaseChar() in kinds

        val pawnRank = if (byWhite) -1 else 1
        if (has(offset(square, -1, pawnRank), "p") || has(offset(square, 1, pawnRank), "p")) return true
        if (KNIGHT.any { (df, dr) -> has(offset(square, df, dr), "n") }) return true
        if (ALL_DIRECTIONS.any { (df, dr) -> has(offset(square, df, dr), "k") }) return true
        fun slider(directions: List<Pair<Int, Int>>, kinds: String) = directions.any { (df, dr) ->
            var target = offset(square, df, dr)
            while (target != null && board[target] == '.') target = offset(target, df, dr)
            has(target, kinds)
        }
        return slider(ROOK, "rq") || slider(BISHOP, "bq")
    }

    private fun pseudoLegalMoves(): List<Move> = buildList {
        for (from in 0 until 64) {
            if (!isOwnPiece(from)) continue
            when (board[from].lowercaseChar()) {
                'p' -> addPawnMoves(from)
                'n' -> addSteps(from, KNIGHT)
                'b' -> addSlides(from, BISHOP)
                'r' -> addSlides(from, ROOK)
                'q' -> addSlides(from, ALL_DIRECTIONS)
                'k' -> {
                    addSteps(from, ALL_DIRECTIONS)
                    addCastling(from)
                }
            }
        }
    }

    private fun MutableList<Move>.addSteps(from: Int, steps: List<Pair<Int, Int>>) {
        for ((df, dr) in steps) {
            val to = offset(from, df, dr) ?: continue
            if (!isOwnPiece(to)) add(Move(from, to))
        }
    }

    private fun MutableList<Move>.addSlides(from: Int, directions: List<Pair<Int, Int>>) {
        for ((df, dr) in directions) {
            var to = offset(from, df, dr)
            while (to != null && !isOwnPiece(to)) {
                add(Move(from, to))
                if (board[to] != '.') break
                to = offset(to, df, dr)
            }
        }
    }

    private fun MutableList<Move>.addPawnMoves(from: Int) {
        val forward = if (whiteToMove) 1 else -1
        val startRank = if (whiteToMove) 1 else 6
        fun addPawn(to: Int) {
            if (to / 8 == 0 || to / 8 == 7) "qrbn".forEach { add(Move(from, to, it)) } else add(Move(from, to))
        }

        val one = offset(from, 0, forward) ?: return
        if (board[one] == '.') {
            addPawn(one)
            val two = offset(from, 0, 2 * forward)
            if (from / 8 == startRank && two != null && board[two] == '.') add(Move(from, two))
        }
        for (df in listOf(-1, 1)) {
            val to = offset(from, df, forward) ?: continue
            if (to == enPassant || (board[to] != '.' && !isOwnPiece(to))) addPawn(to)
        }
    }

    private fun MutableList<Move>.addCastling(from: Int) {
        val kingside = if (whiteToMove) 'K' else 'k'
        val queenside = if (whiteToMove) 'Q' else 'q'
        if (kingside !in castling && queenside !in castling) return
        val enemy = !whiteToMove
        if (isAttacked(from, enemy)) return
        if (kingside in castling && board[from + 1] == '.' && board[from + 2] == '.' &&
            !isAttacked(from + 1, enemy)
        ) add(Move(from, from + 2))
        if (queenside in castling && board[from - 1] == '.' && board[from - 2] == '.' &&
            board[from - 3] == '.' && !isAttacked(from - 1, enemy)
        ) add(Move(from, from - 2))
    }

    companion object {
        private const val A1 = 0
        private const val E1 = 4
        private const val H1 = 7
        private const val A8 = 56
        private const val E8 = 60
        private const val H8 = 63

        private val ROOK = listOf(1 to 0, -1 to 0, 0 to 1, 0 to -1)
        private val BISHOP = listOf(1 to 1, 1 to -1, -1 to 1, -1 to -1)
        private val ALL_DIRECTIONS = ROOK + BISHOP
        private val KNIGHT =
            listOf(1 to 2, 2 to 1, 2 to -1, 1 to -2, -1 to -2, -2 to -1, -2 to 1, -1 to 2)

        val START = fromFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -")

        fun fromFen(fen: String): Position {
            val fields = fen.split(" ")
            val board = fields[0].split("/").reversed().joinToString("") { row ->
                row.map { if (it.isDigit()) ".".repeat(it - '0') else it.toString() }.joinToString("")
            }
            require(board.length == 64) { "FEN invalide : $fen" }
            return Position(
                board = board,
                whiteToMove = fields[1] == "w",
                castling = fields[2].replace("-", ""),
                enPassant = fields[3].takeIf { it != "-" }?.let(::squareOf),
            )
        }

        private fun offset(square: Int, df: Int, dr: Int): Int? {
            val file = square % 8 + df
            val rank = square / 8 + dr
            return if (file in 0..7 && rank in 0..7) rank * 8 + file else null
        }
    }
}
