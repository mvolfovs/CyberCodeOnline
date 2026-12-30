package com.ouvertures.echecs

import com.ouvertures.echecs.chess.San
import com.ouvertures.echecs.data.Answer
import com.ouvertures.echecs.data.Drill
import com.ouvertures.echecs.data.LineProgress
import com.ouvertures.echecs.data.OpeningParser
import com.ouvertures.echecs.data.Schedule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class TrainingTest {
    // Le chargement valide déjà la légalité de chaque coup.
    private val openings = OpeningParser.parse(File("src/main/assets/openings.txt").readText())
    private fun opening(id: String) = openings.first { it.id == id }

    @Test
    fun `le repertoire est coherent`() {
        assertEquals(14, openings.size)
        val lines = openings.flatMap { it.lines }
        assertEquals(lines.size, lines.map { it.id }.toSet().size)
        for (opening in openings) for (line in opening.lines) {
            assertEquals("${line.id} doit finir par un coup du joueur", opening.white, line.moves.size % 2 == 1)
            assertTrue("${line.id} : pas de commentaire final", line.moves.last().comment != null)
            for ((i, m) in line.moves.withIndex()) {
                assertEquals("${line.id} ${m.san} : échec mal noté", line.positions[i + 1].isCheck(), m.san.endsWith("+"))
                val captures = line.positions[i].pieceAt(m.move.to) != '.' || m.move.to == line.positions[i].enPassant &&
                    line.positions[i].pieceAt(m.move.from).lowercaseChar() == 'p'
                assertEquals("${line.id} ${m.san} : prise mal notée", captures, 'x' in m.san)
            }
        }
    }

    @Test
    fun `les reponses sont jugees`() {
        val italian = opening("italienne")
        var drill = Drill(italian, italian.lines.first { it.id.endsWith("giuoco-piano") })
        repeat(6) { drill = drill.advance() }
        assertTrue(drill.userToMove)
        fun judge(san: String) = drill.judge(San.parse(drill.position, san))
        assertEquals(Answer.CORRECT, judge("c3"))
        assertEquals(Answer.OTHER_LINE, judge("b4"))
        assertEquals(Answer.WRONG, judge("h4"))
    }

    @Test
    fun `un meme coup ne compte qu'une erreur`() {
        val french = opening("francaise")
        val drill = Drill(french, french.lines.first())
        assertFalse(drill.userToMove)
        val failed = drill.advance().fail().fail()
        assertEquals(1, failed.mistakes)
        assertEquals(2, failed.advance().fail().mistakes)
    }

    @Test
    fun `la repetition espacee`() {
        val first = Schedule.next(null, mistakes = 0, today = 100)
        assertEquals(LineProgress(1, 101), first)
        assertEquals("en avance : rien ne change", first, Schedule.next(first, 0, 100))
        assertEquals(LineProgress(2, 104), Schedule.next(first, 0, 101))
        assertEquals("échec : à refaire le jour même", LineProgress(2, 200), Schedule.next(LineProgress(4, 200), 2, 200))
        assertEquals(LineProgress(6, 290), Schedule.next(LineProgress(6, 200), 0, 200))
    }
}
