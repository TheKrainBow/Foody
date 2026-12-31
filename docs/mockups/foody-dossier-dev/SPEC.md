# Foody : dossier de développement

Application mobile qui aide un foyer à préparer les repas de la semaine.
Techno : React Native avec Expo. D'abord pour un foyer, publication possible plus tard.
Maquettes : https://www.figma.com/design/jEmZ2IgzoRbMCjroQuHQLR (images dans `ecrans/clair` et `ecrans/sombre`, à l'échelle 1,2 pour un écran de 390 × 844).

## Navigation
- Trois onglets : Semaine, Courses, Recettes.
- Le foyer s'ouvre en touchant les initiales en haut de Semaine.
- Parcours : choisir les recettes, répartir, ajuster la semaine, valider, faire les courses.

## Écrans
| Écran | Rôle |
|---|---|
| 01 Choisir les recettes | Cocher les recettes voulues, puis « Répartir dans la semaine » |
| 02 Semaine | Midi et soir de chaque jour, avec photo et bouton pour changer le plat |
| 03 Modifier un repas | Changer le plat pour une personne ou pour tout le monde |
| 04 Courses | Liste par rayon, à cocher, avec la provenance des quantités |
| 05 Recettes | Toutes les recettes, recherche, ajout |
| 06 Fiche recette | Photo, ingrédients, nombre de personnes ajustable |
| 07 Foyer | Membres et semaine type de chacun |
| 08 Emploi du temps | Grille midi et soir, « Maison » ou « Dehors » |
| 09 Nouveau membre | Prénom et présence habituelle |
| 10 Ajouter une recette | Coller un lien (web, TikTok, Instagram) ou saisir à la main |
| 11 Vérifier la recette | Corriger nom, personnes et ingrédients avant d'enregistrer |

## Règles
1. Une recette indique pour combien de personnes ses quantités sont prévues.
2. Quantité à acheter = quantité de la recette × mangeurs du plat / personnes prévues. Exemple : 300 g pour 6 donnent 100 g pour 2.
3. Les mêmes ingrédients sont additionnés sur la semaine : 200 g + 100 g de farine = 300 g.
4. Un membre « Dehors » n'est pas compté pour ce repas. L'emploi du temps se répète chaque semaine.
5. Un repas peut avoir un plat différent selon la personne. Chaque plat compte ses propres mangeurs.
6. Une modification dans Semaine ne vaut que pour cette semaine.

## Propositions de Claude, à confirmer
- Si trop peu de recettes sont cochées, compléter avec d'autres recettes de la collection.
- Convertir les unités compatibles avant d'additionner (g et kg, cl et l). Garder deux lignes si elles ne le sont pas (g et pièce).
- Arrondir les pièces à l'unité supérieure (2,3 œufs donnent 3).
- Garder les deux thèmes et suivre le réglage du téléphone.
- Une personne compte pour une part entière, sans distinction entre adultes et enfants.

## À vérifier
- Ce qu'on peut récupérer depuis un lien TikTok ou Instagram. La saisie manuelle reste toujours possible.

## Couleurs
| Rôle | Clair | Sombre |
|---|---|---|
| encre (texte) | #24163A | #F3EEFA |
| secondaire | #6A607C | #B3A8C6 |
| fond | #F3F1F8 | #15101D |
| surface | #FFFFFF | #241C31 |
| ligne | #DDD7E8 | #3A2F4C |
| aubergine (action, soir) | #4A2470 | #CDB0F5 |
| lilas (action douce) | #E6DCF5 | #3D2C57 |
| blanc (texte sur aubergine) | #FFFFFF | #1E1230 |
| midi | #FFD651 | #FFD651 |
| sur-midi (texte sur midi) | #24163A | #24163A |
| voile (à 55 %) | #24163A | #000000 |

## Typographie (taille / interligne)
- Gabarito Bold : titre écran 30/34, titre section 18/24.
- Figtree SemiBold : corps fort 16/21, étiquette 13/16, onglet 12/16.
- Figtree Regular : corps 16/22, détail 13/18.

## Formes
Marge d'écran 16, cartes arrondies à 16, boutons à 14 (hauteur 50), zones tactiles de 44, panneau à 24.

## Photos
Photos d'exemple Unsplash dans `photos/`, avec leurs crédits.
