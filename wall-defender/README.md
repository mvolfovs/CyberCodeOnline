# Le dernier rempart

Jeu de défense de rempart : visez avec la baliste, repoussez les vagues, dépensez l'or entre deux assauts.
Trois mondes de 20 vagues, un arbre de talents permanent et un village qui produit même application fermée (8 h au plus).

- `web/` : le jeu complet (HTML et canvas, sans dépendance). Ouvrir `web/index.html` dans un navigateur suffit.
- `android/` : l'application Android, qui embarque `web/` et fonctionne hors ligne. Android 8.0 minimum.

## Compiler l'APK

Avec Android Studio : ouvrir le dossier `android/`, puis Run. En ligne de commande, avec le JDK 17 ou plus récent et le SDK Android 35 :

    cd android
    ANDROID_HOME=/chemin/du/sdk ./gradlew assembleDebug

L'APK est créé dans `android/app/build/outputs/apk/debug/`.

## Mode testeur

Toucher 5 fois le titre de l'écran d'accueil : on peut alors lancer une partie de test dans le monde voulu. Elle ne compte pas pour le record et ne remplace pas la vraie sauvegarde. Toucher encore 5 fois pour en sortir.

## Régler la difficulté

Dans `web/index.html` : ennemis (`FOES`), améliorations (`UPS`), sorts (`POW`), modes (`MODES`), talents (`TREE`), village (`VIL`) et vie des ennemis selon la vague (`hard`, `HP2`).

Polices Grenze et Grenze Gotisch : licence SIL OFL, voir `web/fonts/OFL.txt`.
