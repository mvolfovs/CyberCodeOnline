package com.ouvertures.echecs

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTouchInput
import com.ouvertures.echecs.chess.squareOf
import com.ouvertures.echecs.data.OpeningParser
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Parcours réels dans l'app ; les captures vont dans app/build/screenshots. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "fr-w393dp-h852dp-xhdpi")
class AppUiTest {
    @get:Rule
    val rule = createAndroidComposeRule<MainActivity>()

    private val lines = OpeningParser.parse(File("src/main/assets/openings.txt").readText())
        .flatMap { it.lines }.associateBy { it.id }

    private fun shot(name: String) {
        rule.waitForIdle()
        val file = File("build/screenshots/$name.png").apply { parentFile!!.mkdirs() }
        rule.runOnUiThread {
            val view = rule.activity.window.decorView
            val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
            view.draw(Canvas(bitmap))
            file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }

    private fun center(square: Int, side: Int, white: Boolean): Offset {
        val column = if (white) square % 8 else 7 - square % 8
        val row = if (white) 7 - square / 8 else square / 8
        return Offset((column + .5f) * side / 8, (row + .5f) * side / 8)
    }

    private fun tap(from: Int, to: Int, white: Boolean) {
        for (square in listOf(from, to)) {
            rule.onNodeWithContentDescription("Échiquier").performTouchInput {
                down(center(square, width, white)); up()
            }
            rule.waitForIdle()
        }
    }

    private fun open(opening: String) {
        rule.onNode(hasScrollToNodeAction()).performScrollToNode(hasText(opening))
        rule.onNodeWithText(opening).performClick()
    }

    @Test
    fun `apprendre puis reciter sans faute avec les blancs`() {
        shot("1-accueil")
        open("Partie italienne")
        shot("2-ouverture")
        rule.onAllNodesWithText("Apprendre").onFirst().performClick()
        val line = lines.getValue("italienne/giuoco-piano")
        repeat(9) { rule.onNodeWithText("Suivant").performClick() }
        shot("3-apprendre")
        repeat(line.moves.size - 9) { rule.onNodeWithText("Suivant").performClick() }
        rule.onNodeWithText("S'entraîner").performClick()

        line.moves.forEachIndexed { i, m ->
            if (i % 2 == 0) tap(m.move.from, m.move.to, white = true) else rule.mainClock.advanceTimeBy(1_000)
            if (i == 8) shot("4-entrainement")
        }
        rule.onNodeWithText("Sans faute !").assertExists()
        shot("5-termine")
        rule.onNodeWithText("Terminer").performClick()
        rule.onNodeWithText("En cours · révision demain").assertExists()
        val saved = rule.activity.getSharedPreferences("progress", Context.MODE_PRIVATE)
        assertTrue(saved.getString("line:${line.id}", "")!!.startsWith("1,"))
    }

    @Test
    @Config(qualifiers = "+night")
    fun `erreur, indice et glisser-deposer avec les noirs`() {
        open("Défense Caro-Kann")
        rule.onAllNodesWithText("S'entraîner").onFirst().performClick()
        rule.mainClock.advanceTimeBy(1_000)
        rule.mainClock.autoAdvance = false
        tap(squareOf("e7"), squareOf("e5"), white = false)
        rule.mainClock.advanceTimeBy(100)
        rule.onNodeWithText("Ce n'est pas le coup").assertExists()
        shot("6-erreur-sombre")
        rule.mainClock.autoAdvance = true
        rule.onNodeWithText("Indice").performClick()
        rule.onNodeWithText("Jouez c6").assertExists()
        shot("7-indice-sombre")

        rule.onNodeWithContentDescription("Échiquier").performTouchInput {
            down(center(squareOf("c7"), width, false))
            moveTo(center(squareOf("c7"), width, false) + Offset(0f, -40f))
            moveTo(center(squareOf("c6"), width, false))
            up()
        }
        rule.waitForIdle()
        val line = lines.getValue("caro-kann/avance")
        line.moves.drop(2).forEachIndexed { i, m ->
            if (i % 2 == 0) rule.mainClock.advanceTimeBy(1_000) else tap(m.move.from, m.move.to, white = false)
        }
        rule.onNodeWithText("Terminé, 1 coup à revoir").assertExists()
        rule.onNodeWithText("Terminer").performClick()
        rule.onNodeWithText("En cours · à réviser aujourd'hui").assertExists()
        rule.onNodeWithContentDescription("Retour").performClick()
        rule.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("1 variante à réviser"))
        rule.onNodeWithText("Réviser").assertExists()
        shot("8-accueil-sombre")
    }
}
