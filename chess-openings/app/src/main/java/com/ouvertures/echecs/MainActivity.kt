package com.ouvertures.echecs

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.ouvertures.echecs.data.OpeningParser
import com.ouvertures.echecs.data.ProgressStore
import com.ouvertures.echecs.ui.App
import com.ouvertures.echecs.ui.AppTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val openings = OpeningParser.parse(assets.open("openings.txt").bufferedReader().use { it.readText() })
        val progress = ProgressStore(applicationContext)
        setContent {
            AppTheme { App(openings, progress) }
        }
    }
}
