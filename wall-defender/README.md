# Le dernier rempart

Jeu de défense de rempart : visez avec la baliste, repoussez les vagues, dépensez l'or entre deux assauts.

- `web/` : le jeu complet (HTML et canvas, sans dépendance). Ouvrir `web/index.html` dans un navigateur suffit.
- `android/` : l'application Android, qui embarque `web/` et fonctionne hors ligne. Android 8.0 minimum.

## Compiler l'APK

Avec Android Studio : ouvrir le dossier `android/`, puis Run. En ligne de commande, avec le JDK 17 ou plus récent et le SDK Android 35 :

    cd android
    ANDROID_HOME=/chemin/du/sdk ./gradlew assembleDebug

L'APK est créé dans `android/app/build/outputs/apk/debug/`.

## Régler la difficulté

Ennemis (`FOES`), améliorations (`UPS`), sorts (`POW`) et modes (`MODES`) sont regroupés en haut du script de `web/index.html`.

Polices Grenze et Grenze Gotisch : licence SIL OFL, voir `web/fonts/OFL.txt`.
