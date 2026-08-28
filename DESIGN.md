# VERLAN.AI — Design System

Référence de mise en œuvre. Deux fichiers de design accompagnent ce document :

- `VERLAN.AI Brand System.dc.html` — le brand book complet (stratégie, logo, palette, typo, motion, social, do/don't).
- `VERLAN.AI Web.dc.html` — la landing page et l'écran principal de l'app.

---

## 1. Positionnement

**L'IA qui comprend le français d'aujourd'hui.**

VERLAN.AI décode et transforme le français réel : verlan, argot, darija (DZ / MA / TN), Arabizi, langage SMS, internet, Gen Z, anglicismes. Deux gestes, un seul champ de saisie :

- **Décode** — complexe → clair
- **Transforme** — standard → slang

Ce n'est pas un dictionnaire. C'est un décodeur culturel.

**Personnalité** : lucide, rapide, curieuse. La marque connaît le langage sans le mimer.

**Mécanique de marque** : l'**inversion**. Un mot arrive, il ressort autrement. Logo, typo, motion, social — tout en découle. Règle d'or : *si un mot se retourne, c'est nous.*

---

## 2. Logo

### Symbole — « Le Retourné »

Un `V` et le même `V` pivoté à 180°, empilés. Le haut en encre, le bas en orange.

```
V
Λ
```

- Construction : carré de 8 × 8 unités, chaque V sur 4 unités, sommets sur l'axe central.
- Aucun contour, aucune ombre, aucun arrondi.
- Espace de protection : marge égale à la hauteur d'un V (½ symbole) sur les 4 côtés.
- Taille minimum : **16 px** (favicon). Logo horizontal complet : **96 px** de large ; en dessous, symbole seul.

Implémentation :

```html
<div style="display:flex; flex-direction:column; line-height:.74;
            font-family:Anton,sans-serif; font-size:22px;">
  <span>V</span>
  <span style="transform:rotate(180deg); color:#FF5F1F;">V</span>
</div>
```

### Wordmark

`VERLAN` en Anton capitales, `.AI` en exposant orange à ~34 % de la hauteur du mot.

| Variante | Usage |
| --- | --- |
| Horizontal, `.AI` exposant | Principal — header, signature |
| Empilé, `.AI` aligné à droite | Formats carrés, avatars |
| `verlan.ai` en mono bold | Documentation, footer, CLI |
| `VE` + `R` miroir + `LAN` | Éditorial, usage rare |

### Directions écartées

- **A — Permutation** : quatre carrés en quinconce. Conservé comme pattern secondaire et app icon 2.
- **B — Lettres retournées** : R et A miroir. Conservé en traitement éditorial ponctuel.
- **D — Ponctuation `[.]`** : écarté, territoire outil de développeur.

---

## 3. Palette

| Token | Nom | HEX | RGB | Rôle |
| --- | --- | --- | --- | --- |
| `--brand-primary` | Orange Retour | `#FF5F1F` | 255, 95, 31 | Signal : CTA, terme détecté, `.AI`, état actif |
| `--brand-secondary` | Encre | `#14100D` | 20, 16, 13 | Texte, wordmark, fond dark |
| `--brand-accent` | Vert Clair | `#12B8A6` | 18, 184, 166 | Côté « français clair » du split |
| `--background` | Papier | `#F7F4EF` | 247, 244, 239 | Fond light |
| `--background` (dark) | Nuit | `#0E0B09` | 14, 11, 9 | Fond dark |
| `--surface` | Surface | `#FFFFFF` / `#1C1714` | 255,255,255 / 28,23,20 | Textarea, cartes, résultats |
| `--surface-secondary` | — | `#EFE9E0` / `#241E1A` | — | Hover, zones creuses |
| `--text-primary` | — | `#14100D` / `#F7F4EF` | — | Corps |
| `--text-secondary` | Gris Glose | `#6B635B` / `#B9B0A6` | 107, 99, 91 | Métadonnées, labels, définitions |
| `--border` | Bord | `#E2DBD1` / `#302A24` | 226,219,209 / 48,42,36 | Filets 1 px |
| `--success` | — | `#1E9E63` | 30, 158, 99 | Système |
| `--warning` | — | `#E8A317` | 232, 163, 23 | Système |
| `--error` | — | `#D8402A` | 216, 64, 42 | Système |

**Règles.** L'orange est un signal, jamais un fond de page. Aucun dégradé. Aucune ombre portée. Pas de couleur nationale sur un badge.

---

## 4. Typographie

| Famille | Rôle | Licence |
| --- | --- | --- |
| **Anton** | Display : titres, campagne, social, wordmark | OFL — fonts.google.com/specimen/Anton |
| **Public Sans** | Interface : textarea, boutons, résultats, corps | OFL — fonts.google.com/specimen/Public+Sans |
| **JetBrains Mono** | Système : badges, labels, métadonnées, code | OFL |

Public Sans a été retenue pour la lisibilité de `é è à ç`, des chiffres Arabizi (`3 7 9` dans `za3ma`, `d7ak`, `n3as`) et de la distinction `I / l / 1` et `O / 0`.

### Échelle

| Niveau | Réglage |
| --- | --- |
| Display XL | Anton `clamp(52px, 6.4vw, 104px)` · line-height .92 · uppercase |
| Titre section | Anton `clamp(38px, 4.4vw, 60px)` · line-height 1 |
| Résultat | Public Sans 26–32 px · 600 · line-height 1.35 |
| Corps | Public Sans 17–21 px · 400 · line-height 1.55 |
| Méta | JetBrains Mono 10–12 px · letter-spacing .12em · uppercase |

Toutes les tailles display sont fluides (`clamp`) : Anton ne se coupe pas, un titre fixe casse la grille sous 1250 px.

---

## 5. Système graphique

Cinq dispositifs, utilisables sans logo.

1. **Permutation** — mot, flèche `↓`, retourné. `MERCI ↓ CIMER`. Dispositif signature.
2. **Transformation** — version horizontale : `BIZARRE → ZARBI`.
3. **Détection** — annotation machine : `wsh [VERLAN]`, `za3ma [DARJA DZ]`.
4. **Split** — coupe franche au centre, un registre par moitié. Papier à gauche, encre à droite, jamais l'inverse.
5. **Fragments** — les syllabes se décalent, pivotent de 8° maximum, se répètent. Le fragment bouge, le mot reste lisible.

### Badges linguistiques

`VERLAN` · `ARGOT` · `DARJA DZ` · `DARJA MA` · `DARJA TN` · `ARABIZI` · `SMS` · `INTERNET` · `ENGLISH`

Même forme, même typo, même couleur pour tous : mono 10–12 px, letter-spacing .12em, filet 1 px encre, rayon nul. Une seule variation : l'état **détecté** en aplat orange sur encre. Ce sont des métadonnées, pas une représentation culturelle — aucun drapeau, aucune couleur nationale, aucun pictogramme.

### Iconographie

Jeu minimal, trait 1,75 px, angles vifs. Les glyphes du système font office d'icônes : `↓` décoder, `↔` switch, `→` transformer, `[ ]` annoter, `/` séparer, `·` marquer. Aucune icône illustrative, aucun sparkle IA.

---

## 6. Layout

- Grille 8 px. Filets 1 px, rayon **0** partout (seule exception : l'icône d'application, 26 px, contrainte de plateforme).
- Séparation par filet ou par aplat, jamais par ombre.
- Grilles de cartes : `gap:1px` sur fond `--border`, cartes en `--surface` — les filets naissent de l'écart.
- Landing : contenu max 1240 px, padding latéral 32 px, sections de 96 px.
- App : colonne unique max 760 px. Pas de sidebar, pas de navigation. Le textarea et le résultat dominent l'écran.
- Colonnes multiples toujours en `repeat(auto-fit, minmax(...))` — jamais `1fr 1fr` figé.

---

## 7. Motion

| Animation | Durée | Comportement |
| --- | --- | --- |
| État (hover, focus) | 120 ms | Changement d'aplat, pas de fondu |
| Switch Décode ↔ Transforme | 180 ms | Le pavé encre traverse ; le symbole pivote de 180° |
| Permutation d'un mot | 240 ms | Les syllabes glissent et échangent leur place ; aucun fondu, on doit voir le trajet |
| Scan de la phrase | 400 ms | Surlignage orange de gauche à droite, arrêt sur les termes détectés |

- Easing unique : `cubic-bezier(.2,.8,.2,1)`.
- Mouvement horizontal ou rotation 180° uniquement. Pas d'échelle, pas de rebond, pas de parallaxe.
- `prefers-reduced-motion` : positions finales affichées directement, surlignage conservé, rien ne bouge.

---

## 8. Ton de voix

Direct, intelligent, curieux, simple, parfois drôle, jamais forcé. Tutoiement. Phrases courtes, verbes actifs.

**On dit** : « Colle la phrase. On te la décode. » · « Ça veut dire quoi, *za3ma* ? » · « Du slang au français clair. » · « Trois sens possibles. Voilà le plus probable. »

**On ne dit pas** : « Wsh mon reuf balance ton bail ici frère » · « Révolutionne ta compréhension linguistique » · « Notre IA de pointe propulsée par… » · « Le dictionnaire ultime de l'argot ».

Le slang apparaît toujours en **exemple** (guillemets ou italique), jamais comme voix de marque. Aucun emoji dans l'interface ni dans les titres.

---

## 9. Do / Don't

**Do** — orange en signal ; laisser respirer le papier ; grille 8 px, filets 1 px, angles droits ; montrer de vraies phrases avec leurs vraies fautes ; badges neutres ; slang entre guillemets.

**Don't** — pas de dégradé ; pas d'ombre, de glassmorphism, de néon ; pas de graffiti, mur, tag, casquette, sneaker ; pas de drapeau ni couleur nationale ; pas de sparkle IA, robot, cerveau à circuits ; pas d'emoji dans l'UI ; ne jamais déformer, incliner ou contourner le symbole.

---

## 10. Design tokens

```css
:root {
  --brand-primary:    #FF5F1F;  /* Orange Retour */
  --brand-secondary:  #14100D;  /* Encre */
  --brand-accent:     #12B8A6;  /* Vert Clair */

  --background:       #F7F4EF;
  --surface:          #FFFFFF;
  --surface-secondary:#EFE9E0;

  --text-primary:     #14100D;
  --text-secondary:   #6B635B;

  --border:           #E2DBD1;

  --success:          #1E9E63;
  --warning:          #E8A317;
  --error:            #D8402A;

  --radius-sm:  0px;
  --radius-md:  0px;
  --radius-lg:  0px;
  --radius-xl:  26px;   /* app icon uniquement */

  --font-display: "Anton", sans-serif;
  --font-body:    "Public Sans", system-ui, sans-serif;
  --font-mono:    "JetBrains Mono", monospace;
}

[data-theme="dark"] {
  --background:       #0E0B09;
  --surface:          #1C1714;
  --surface-secondary:#241E1A;
  --text-primary:     #F7F4EF;
  --text-secondary:   #B9B0A6;
  --border:           #302A24;
}
```

---

## 11. Taglines validées

Le français, décodé. · Comprends le français d'aujourd'hui. · L'IA qui comprend le slang. · Le français que les traducteurs ratent. · Les mots changent. On suit. · Cimer devient merci. · Tu lis. On décode. · Du slang au français clair. · Colle la phrase. On te la décode. · Ça se dit. Maintenant ça se comprend. · Aucune phrase n'est intraduisible. · Le dictionnaire était en retard. · Traduis le français en français. · Deux sens par phrase. On te donne le bon. · Za3ma, tu comprends vraiment ? · Ta langue va plus vite que les règles. · Décode. Transforme. Répète. · Le français réel, pas le français scolaire. · On lit entre les syllabes. · Parle comme tu veux. On suit. · Le français a changé. Nous aussi. · Chelou pour toi, clair pour nous.

Principale retenue : **Comprends le français d'aujourd'hui.**

---

## 12. Test final

> Si je masque le nom VERLAN.AI, est-ce que cette identité pourrait appartenir à n'importe quelle startup IA ?

Non : le symbole retourné, l'orange annotation sur papier, le rayon nul, les badges entre crochets et la permutation typographique ne se trouvent nulle part dans le paysage SaaS IA. L'identité exprime **inversion + langage + décodage + transformation** sans jamais illustrer une culture.
