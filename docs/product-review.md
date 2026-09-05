# Critique produit — septembre 2026

## Les points forts

- **Un positionnement précis.** Le français réel, y compris les mélanges avec darija et Arabizi, est plus intéressant qu'un simple dictionnaire de verlan. Les modes Décode et Transforme répondent à deux usages compréhensibles.
- **Les explications apportent la valeur.** Les termes, nuances et alternatives permettent d'apprendre au lieu de seulement copier un résultat. Les classifications portent sur la langue, pas sur l'identité d'une personne.
- **Une interface cohérente.** Une grande zone de texte, un résultat lisible, une identité visuelle reconnaissable et des cartes de partage donnent une base utilisable sur mobile.
- **Des fondations techniques sérieuses.** Validation des entrées/sorties, IA côté serveur, quota atomique, historique privé, démo locale et tests déterministes. La facturation ajoute une séparation nette entre droits client et écritures serveur.

## Les points faibles, par priorité

| Priorité | Observation | Amélioration recommandée |
| --- | --- | --- |
| Avant commercialisation | Paiement et stockage distant ne sont pas encore configurés/recettés pour cette branche. | Appliquer la migration, connecter Stripe, vérifier les événements, les deux comptes et le vrai bucket. Voir [la procédure](subscriptions.md). |
| Avant ouverture publique | Confirmation email, SMTP, Google et Redis demandent encore une configuration réelle. | Terminer [la préparation de production](production.md), avec une recette des services réels. |
| Haute | La démo par dictionnaire est moins naturelle que l'analyse IA ; elle peut donner une mauvaise première impression sur une phrase complexe. | Garder la mention SANS IA, proposer des exemples adaptés et expliquer simplement ce que l'analyse contextuelle apporte. Ne pas présenter la démo comme une preuve de qualité IA. |
| Haute | L'usage reste ponctuel : comprendre un message, puis partir. | Ajouter des favoris de termes et de traductions, puis un mini-quiz personnel. Évaluer d'abord si les utilisateurs reviennent. |
| Haute | Les offres Basic et Pro se différencient surtout par un nombre d'appels. Le plafond anti-abus de 100/24 h par adresse reste présent, même pour Pro. | Mesurer les coûts réels et les usages avant de promettre davantage. Les limites sont affichées sur la page Tarifs ; tester aussi les réseaux partagés. |
| Haute | La photo obligatoire ajoute une étape et certains utilisateurs ne souhaitent pas rendre une photo accessible publiquement. | Mesurer l'abandon à cette étape. La demande actuelle est implémentée ; envisager ultérieurement un avatar illustré choisi par l'utilisateur. |
| Moyenne | Peu de retour produit mesuré ; des votes existent dans l'historique, mais pas de motif d'erreur exploitable. | Ajouter « sens incorrect », « trop littéral », « mauvaise région », avec envoi volontaire du contenu concerné. |
| Moyenne | Les utilisateurs doivent pouvoir gérer tout le cycle de vie de leur compte. | Prévoir export/suppression du compte, suppression de la photo et traitement d'un abonnement actif. Ajouter les informations de confidentialité adaptées au service. |
| Moyenne | La landing expose une section de code API, alors que l'usage principal est grand public. | Mettre davantage en avant des exemples concrets et les résultats ; déplacer les détails API vers une page dédiée si une offre développeur apparaît. |

## Améliorations intégrées dans cette branche

- Nom complet, photo, parcours de finalisation du compte et modification du profil.
- Menu avec avatar, accès direct au profil, à l'abonnement et aux offres.
- Page Tarifs, consommation journalière, date de fin de période, statut de paiement et portail client.
- Lien vers les offres lorsque le quota est atteint ; rappel de la remise à zéro et de la conservation du compteur lors d'un changement de plan.
- Reprise après erreur d'upload, confirmation d'enregistrement, achats désactivés sans configuration et retour de paiement sans fausse activation.

## Les prochaines fonctionnalités les plus utiles

1. **Favoris et recherche dans l'historique** : retrouver une explication utile en quelques secondes.
2. **« Mes 5 mots à revoir »** : un mini-quiz issu des termes sauvegardés, sans nouvel appel IA pour chaque question.
3. **Retour qualité avec motif** : améliorer le produit à partir de difficultés observées, avec consentement avant partage du texte.

Je commencerais par les favoris. Mesurer ensuite l'inscription, la première traduction IA, le retour à J+1/J+7 et le passage à une offre payante, sans envoyer le contenu des phrases à l'outil de mesure. L'OCR et l'audio sont intéressants, mais élargissent nettement le produit et ses coûts.
