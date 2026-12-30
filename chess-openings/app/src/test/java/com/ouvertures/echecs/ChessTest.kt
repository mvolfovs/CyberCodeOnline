package com.ouvertures.echecs

import com.ouvertures.echecs.chess.Position
import com.ouvertures.echecs.chess.San
import com.ouvertures.echecs.chess.squareName
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class ChessTest {
    private fun perft(position: Position, depth: Int): Long =
        if (depth == 0) 1 else position.legalMoves().sumOf { perft(position.play(it), depth - 1) }

    // Valeurs de référence : https://www.chessprogramming.org/Perft_Results
    @Test
    fun `perft position initiale`() = assertEquals(197_281, perft(Position.START, 4))

    @Test
    fun `perft roques, clouages et prises en passant`() {
        val kiwipete = Position.fromFen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -")
        assertEquals(97_862, perft(kiwipete, 3))
        assertEquals(43_238, perft(Position.fromFen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -"), 4))
    }

    @Test
    fun `perft promotions`() {
        val position = Position.fromFen("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -")
        assertEquals(9_467, perft(position, 3))
    }

    @Test
    fun `la notation ambigue est refusee`() {
        val position = Position.fromFen("4k3/8/8/8/8/8/8/R3K2R w - -")
        assertEquals("a1", squareName(San.parse(position, "Rab1").from))
        val twoKnights = Position.fromFen("4k3/8/8/8/8/8/3N4/4K1N1 w - -")
        assertThrows(IllegalArgumentException::class.java) { San.parse(twoKnights, "Nf3") }
        assertEquals("g1", squareName(San.parse(twoKnights, "Ngf3").from))
    }

    @Test
    fun `affichage francais`() {
        assertEquals("Cxf7+", San.toFrench("Nxf7+"))
        assertEquals("Dxd8", San.toFrench("Qxd8"))
        assertEquals("O-O-O", San.toFrench("O-O-O"))
    }
}
