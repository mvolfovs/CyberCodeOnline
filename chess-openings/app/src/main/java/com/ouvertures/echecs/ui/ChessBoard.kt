package com.ouvertures.echecs.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import com.ouvertures.echecs.R
import com.ouvertures.echecs.chess.Move
import com.ouvertures.echecs.chess.Position

private val LightSquare = Color(0xFFEDE6D3)
internal val DarkSquare = Color(0xFF7A9A87)
private val LastMove = Color(0x80E9C84A)
private val Selected = Color(0x9954A37A)
private val Wrong = Color(0xB3D9473B)
private val Hint = Color(0xE6E08A1E)
private val Target = Color(0x59203028)

private val PIECES = mapOf(
    'K' to R.drawable.piece_wk, 'Q' to R.drawable.piece_wq, 'R' to R.drawable.piece_wr,
    'B' to R.drawable.piece_wb, 'N' to R.drawable.piece_wn, 'P' to R.drawable.piece_wp,
    'k' to R.drawable.piece_bk, 'q' to R.drawable.piece_bq, 'r' to R.drawable.piece_br,
    'b' to R.drawable.piece_bb, 'n' to R.drawable.piece_bn, 'p' to R.drawable.piece_bp,
)

/**
 * Échiquier jouable au toucher ou par glisser-déposer.
 *
 * @param lastMove coup ayant mené à [position], surligné et animé si [animate].
 * @param onMove null quand l'utilisateur ne peut pas jouer.
 */
@Composable
fun ChessBoard(
    position: Position,
    whiteAtBottom: Boolean,
    modifier: Modifier = Modifier,
    lastMove: Move? = null,
    animate: Boolean = true,
    hint: Move? = null,
    wrongSquare: Int? = null,
    onMove: ((Move) -> Unit)? = null,
) {
    val painters = PIECES.mapValues { painterResource(it.value) }
    val textMeasurer = rememberTextMeasurer()
    var selected by remember(position) { mutableStateOf<Int?>(null) }
    var dragFrom by remember(position) { mutableStateOf<Int?>(null) }
    var dragAt by remember { mutableStateOf(Offset.Zero) }
    var dropped by remember { mutableStateOf<Move?>(null) }
    val slide = remember(position) {
        Animatable(if (animate && lastMove != null && lastMove != dropped) 0f else 1f)
    }
    LaunchedEffect(position) {
        slide.animateTo(1f, tween(220))
        dropped = null
    }

    val legal = remember(position) { position.legalMoves() }
    val currentOnMove by rememberUpdatedState(onMove)
    val currentPosition by rememberUpdatedState(position)
    val currentLegal by rememberUpdatedState(legal)

    fun tryMove(from: Int, to: Int): Boolean {
        // La promotion en dame suffit pour un répertoire d'ouvertures.
        val move = currentLegal.firstOrNull { it.from == from && it.to == to } ?: return false
        currentOnMove?.invoke(move) ?: return false
        return true
    }

    Canvas(
        modifier
            .aspectRatio(1f)
            .clip(RoundedCornerShape(6.dp))
            .semantics { contentDescription = "Échiquier" }
            .pointerInput(whiteAtBottom) {
                detectTapGestures { offset ->
                    if (currentOnMove == null) return@detectTapGestures
                    val square = squareAt(offset, size.width / 8f, whiteAtBottom) ?: return@detectTapGestures
                    val from = selected
                    selected = when {
                        from != null && tryMove(from, square) -> null
                        square != from && currentPosition.isOwnPiece(square) -> square
                        else -> null
                    }
                }
            }
            .pointerInput(whiteAtBottom) {
                detectDragGestures(
                    onDragStart = { offset ->
                        val square = squareAt(offset, size.width / 8f, whiteAtBottom)
                        if (currentOnMove != null && square != null && currentPosition.isOwnPiece(square)) {
                            selected = square
                            dragFrom = square
                            dragAt = offset
                        }
                    },
                    onDrag = { change, amount ->
                        if (dragFrom != null) {
                            change.consume()
                            dragAt += amount
                        }
                    },
                    onDragCancel = { dragFrom = null; selected = null },
                    onDragEnd = {
                        val from = dragFrom
                        val to = squareAt(dragAt, size.width / 8f, whiteAtBottom)
                        if (from != null && to != null) {
                            dropped = Move(from, to)
                            if (!tryMove(from, to)) dropped = null
                        }
                        dragFrom = null
                        selected = null
                    },
                )
            },
    ) {
        val cell = size.width / 8
        fun corner(square: Int) = cornerOf(square, cell, whiteAtBottom)
        fun fill(square: Int, color: Color) = drawRect(color, corner(square), Size(cell, cell))

        for (square in 0 until 64) {
            fill(square, if ((square / 8 + square % 8) % 2 == 0) DarkSquare else LightSquare)
        }
        lastMove?.let { fill(it.from, LastMove); fill(it.to, LastMove) }
        selected?.let { fill(it, Selected) }
        wrongSquare?.let { fill(it, Wrong) }

        for (i in 0 until 8) {
            val file = if (whiteAtBottom) i else 7 - i
            val rank = if (whiteAtBottom) 7 - i else i
            fun label(text: String, dark: Boolean) = textMeasurer.measure(
                text,
                TextStyle(
                    color = if (dark) LightSquare else Color(0xFF4F6E5C),
                    fontSize = (cell * 0.2f).toSp(),
                    fontWeight = FontWeight.Bold,
                ),
            )
            val fileLabel = label("${'a' + file}", dark = i % 2 == 0)
            drawText(fileLabel, topLeft = Offset((i + 1) * cell - fileLabel.size.width - cell * 0.05f, size.height - fileLabel.size.height))
            drawText(label("${rank + 1}", dark = i % 2 == 1), topLeft = Offset(cell * 0.05f, i * cell))
        }

        for (square in 0 until 64) {
            val painter = painters[position.pieceAt(square)] ?: continue
            if (square == dragFrom) continue
            val end = corner(square)
            val at = if (lastMove != null && square == lastMove.to) {
                val start = corner(lastMove.from)
                start + (end - start) * slide.value
            } else end
            drawPiece(painter, at, cell)
        }

        selected?.let { from ->
            legal.filter { it.from == from }.map { it.to }.distinct().forEach { to ->
                val center = corner(to) + Offset(cell / 2, cell / 2)
                if (position.pieceAt(to) == '.') drawCircle(Target, cell * 0.15f, center)
                else drawCircle(Target, cell * 0.44f, center, style = Stroke(cell * 0.09f))
            }
        }
        hint?.let { move ->
            for (square in listOf(move.from, move.to)) {
                val inset = cell * 0.04f
                drawRect(
                    Hint,
                    corner(square) + Offset(inset, inset),
                    Size(cell - 2 * inset, cell - 2 * inset),
                    style = Stroke(cell * 0.08f),
                )
            }
        }
        dragFrom?.let { from ->
            painters[position.pieceAt(from)]?.let {
                val big = cell * 1.5f
                drawPiece(it, dragAt - Offset(big / 2, big * 0.75f), big)
            }
        }
    }
}

private fun DrawScope.drawPiece(painter: Painter, topLeft: Offset, side: Float) =
    translate(topLeft.x, topLeft.y) {
        with(painter) { draw(Size(side, side)) }
    }

private fun cornerOf(square: Int, cell: Float, whiteAtBottom: Boolean): Offset {
    val column = if (whiteAtBottom) square % 8 else 7 - square % 8
    val row = if (whiteAtBottom) 7 - square / 8 else square / 8
    return Offset(column * cell, row * cell)
}

private fun squareAt(offset: Offset, cell: Float, whiteAtBottom: Boolean): Int? {
    if (offset.x < 0 || offset.y < 0) return null
    val column = (offset.x / cell).toInt()
    val row = (offset.y / cell).toInt()
    if (column > 7 || row > 7) return null
    return if (whiteAtBottom) (7 - row) * 8 + column else row * 8 + 7 - column
}
