# Ouvertures — apprendre les ouvertures d'échecs

Application Android native (Kotlin, Jetpack Compose), en français, hors ligne et sans compte.
Elle est indépendante du reste du dépôt. Android 8.0 (API 26) minimum.

- **Apprendre** : chaque variante coup par coup, avec l'idée derrière les coups importants.
- **S'entraîner** : rejouer la variante de mémoire, l'app joue l'adversaire.
- **Réviser** : répétition espacée (1, 3, 7, 16, 35 puis 90 jours) ; une erreur ou un indice ramène la variante au jour même.

## Compiler

Avec Android Studio, ouvrir ce dossier. En ligne de commande (JDK 17+, `ANDROID_HOME` défini) :

```sh
./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
./gradlew testDebugUnitTest    # tests ; captures dans app/build/screenshots
```

## Ajouter une ouverture

Tout le répertoire est dans `app/src/main/assets/openings.txt`, format décrit en tête du fichier.
Les tests signalent tout coup illégal ou mal noté.

## Crédits

Pièces dessinées par Colin M.L. Burnett (« cburnett », Wikimedia Commons), sous licence BSD,
converties en VectorDrawable.
