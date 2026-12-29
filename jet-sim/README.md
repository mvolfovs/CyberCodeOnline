# Tramontane

Simulateur de vol de jet dans le navigateur (WebGL 2, three.js 0.170). Aucune étape de build, aucune ressource binaire : terrain, textures, avion et sons sont générés au chargement.

    npm start          # puis http://localhost:8080

three.js est chargé depuis jsDelivr (voir l'importmap de `index.html`).

## Jouer

- **Course** : le tour de l'île, 17 portes, trois rivaux. Une porte manquée coûte 3 s.
- **Vol libre** : départ moteur au ralenti en piste 36, décollage vers 150 kt.

| Action | Clavier (AZERTY) | Manette | Tactile |
|---|---|---|---|
| Manche | flèches | stick gauche | moitié gauche de l'écran |
| Gaz | Z / S | gâchettes | curseur à droite |
| Postcombustion | Maj | A | bouton |
| Palonnier | Q / D | LB / RB | (automatique) |
| Freins, aérofreins | Espace | B | bouton |
| Train, volets, vue | G, F, C | X, croix haut, Y | boutons |
| Repartir, pause, son, assistance | R, P, M, T | Select, Start | bouton pause |

L'assistance traite le manche latéral comme une consigne d'inclinaison et tient la pente. Désactivée, le manche commande directement le taux de roulis.

## Code

| Fichier | Rôle |
|---|---|
| `noise.js`, `worker.js`, `jobs.js` | fonction de hauteur, génération en workers (tuiles, arbres, textures, éclairage précalculé) |
| `terrain.js`, `trees.js`, `ocean.js`, `sky.js`, `airfield.js` | le monde |
| `post.js`, `glsl.js` | nuages, brume, flou de mouvement, bloom, rayons, ACES |
| `jet.js`, `physics.js`, `fx.js` | avion, modèle de vol à 120 Hz, particules et vapeur |
| `race.js`, `input.js`, `hud.js`, `audio.js`, `main.js` | course et IA, commandes, HUD, son, boucle |

## Techniques approchées

- **Ray tracing, illumination globale** : pas de lancer de rayons matériel dans un navigateur. À la place : raymarching (nuages, vapeur, flammes), carte d'environnement préfiltrée issue du ciel, occlusion et ombre solaire du relief précalculées.
- **Assets photoscannés** : aucun ; les matières sont procédurales.
- **Vagues** : somme de 56 ondes tirées d'un spectre JONSWAP, pas une FFT complète.
- **Diffusion sous la surface** : approximation, sur les crêtes de vagues et le feuillage.
