package com.ouvertures.echecs.data

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.setValue
import java.time.LocalDate

/** Progression observable par Compose, conservée dans les SharedPreferences. */
class ProgressStore(context: Context, private val today: () -> Long = { LocalDate.now().toEpochDay() }) {
    private val prefs = context.getSharedPreferences("progress", Context.MODE_PRIVATE)
    private val progress = mutableStateMapOf<String, LineProgress>()
    private var streakDays by mutableIntStateOf(prefs.getInt(STREAK, 0))
    private var lastDay by mutableLongStateOf(prefs.getLong(LAST_DAY, -1))

    init {
        for ((key, value) in prefs.all) {
            if (!key.startsWith(LINE) || value !is String) continue
            val (box, due) = value.split(",")
            progress[key.removePrefix(LINE)] = LineProgress(box.toInt(), due.toLong())
        }
    }

    /** Jours d'entraînement consécutifs, encore valable si le dernier était hier. */
    val streak: Int get() = if (today() - lastDay <= 1) streakDays else 0

    operator fun get(line: Line): LineProgress? = progress[line.id]

    fun isDue(line: Line): Boolean = progress[line.id]?.let { it.dueDay <= today() } ?: false

    fun daysUntilDue(line: Line): Long? = progress[line.id]?.let { (it.dueDay - today()).coerceAtLeast(0) }

    fun record(line: Line, mistakes: Int) {
        val day = today()
        val updated = Schedule.next(progress[line.id], mistakes, day)
        progress[line.id] = updated
        if (lastDay != day) {
            streakDays = if (lastDay == day - 1) streakDays + 1 else 1
            lastDay = day
        }
        prefs.edit()
            .putString(LINE + line.id, "${updated.box},${updated.dueDay}")
            .putInt(STREAK, streakDays)
            .putLong(LAST_DAY, lastDay)
            .apply()
    }

    private companion object {
        const val LINE = "line:"
        const val STREAK = "streak"
        const val LAST_DAY = "lastDay"
    }
}
