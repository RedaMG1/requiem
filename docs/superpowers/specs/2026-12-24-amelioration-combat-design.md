# Requiem : amélioration du premier combat

Demande de Reda, le 24/12/2026 : la parade est trop dure (« add a slow motion »), et le jeu doit être plus fluide, plus beau, avec de meilleures animations et un combat plus riche. Complète `2026-12-23-premier-combat-design.md`. En cas de contradiction, ce document l'emporte.

## 1. Une parade juste

| | Histoire | Normal (par défaut) | Maître |
| --- | --- | --- | --- |
| Fenêtre de parade | 220 ms | 170 ms | 130 ms |
| Fenêtre d'esquive | 320 ms | 290 ms | 260 ms |
| Fenêtre de saut | 360 ms | 330 ms | 300 ms |
| Tolérance après l'impact | 80 ms | 60 ms | 40 ms |
| Vitesse du temps avant l'impact | × 0,35 | × 0,5 | × 1 |
| Cercle de timing | oui | oui | non |
| Dégâts reçus | × 0,7 | × 1 | × 1 |

- **Ralenti :** il commence 320 ms avant l'impact, et s'arrête dès que la bonne défense est lancée ou que le coup est tombé.
- **Cercle :** il se referme sur le héros visé et touche sa cible exactement à l'impact. Sa couleur dit quoi faire : or pour parer ou esquiver, bleu pâle pour esquiver seulement, rouge orangé pour sauter.
- **Parade parfaite :** appui à 60 ms ou moins de l'impact. Rapporte 2 PA au lieu de 1 et remplit davantage la Rupture.
- Le choix se fait sur l'écran titre et en pause. Il est gardé dans le navigateur.

## 2. Fluidité

- Tous les effets sont affichés une fois pendant le chargement : aucun à-coup la première fois qu'on les voit en combat.
- Les pièces fixes d'un visage ou d'un casque sont fusionnées. Objectif : 90 dessins par image au plus, ombres comprises (mesurés avant et après).
- Trois qualités, choisies au démarrage puis ajustées : haute (reflets au sol, ombres 1024, anticrénelage ×4), moyenne (sans reflets), basse (ombres 512, sans anticrénelage ×4). Un téléphone démarre en moyenne.
- L'appui déclenche un son et un geste dans l'image qui suit.

## 3. Combat plus riche

- **Frappe juste :** pendant l'attaque d'un héros, appuyer (Espace, F, Entrée, ou le bouton « Frappe ») dans les 170 ms avant l'impact donne × 1,3 aux dégâts. Un appui trop tôt annule le bonus de ce coup.
- **Rupture :** une jauge de 0 à 100 sous la vie du boss. Parade +12, parade parfaite +20, contre-attaque +20, attaque +3, compétence +8, bélier +18, ultime +15, Séisme +30, frappe juste +4. À 100, à la fin de l'action en cours, le boss est **brisé** : il perd un tour et subit × 1,5 jusqu'à son tour suivant. La jauge repart alors à 0.
- **Ultimes, 6 PA :**

| Héros | Ultime | Effet |
| --- | --- | --- |
| Duelliste | Danse des lames | 4 coups de 55, l'Élan compte pour tous |
| Colosse | Séisme | 220 dégâts, retarde le boss d'un demi-tour |
| Mage | Requiem | 100 dégâts, +60 par marque (consommées), rend 30 PV à chaque héros debout |

- **Deux nouveaux coups du boss :**

| Coup | Cible | Dégâts | Impact | Réponse |
| --- | --- | --- | --- | --- |
| Fauche | Les trois | 35 | 1,4 s | Parade ou esquive, un seul appui pour tous. Parée : +1 PA à chacun |
| Étreinte | 1 héros | 55, et retire 2 PA | 1,35 s | Esquive seulement |

- **Équilibre visé en Normal** (taux de réussite supposés) : débutant 10 à 40 %, moyen 60 à 90 %, bon 93 % et plus. La vie du boss est ajustée pour garder un combat de 3 à 5 minutes.

## 4. Animations et image

- Traînée lumineuse derrière chaque lame, et éclat au moment où le coup part.
- Manches amples à la place des bras d'origine, et armes redessinées : longue lame d'exécution, épée fine, grande hache, crosse à lanterne.
- Le boss recule et son bras rebondit quand on le pare. Il s'agenouille quand il est brisé.
- Reflets des bougies et de la rosace sur le sol (qualité haute), brume basse, vitraux latéraux, tissu brodé.
- Mouvements de caméra plus souples, léger rapprochement pendant le ralenti.

## Hors de cette passe

Exploration, histoire, sauvegarde, équipement : inchangé, après validation du combat.
