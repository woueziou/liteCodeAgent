---
schemaVersion: 2
id: 0093-spike-github-api-et-adr-0028-issues-comme-second
title: "Spike GitHub API et ADR 0028 : issues comme second backend de tickets"
label: doc
status: backlog
priority: high
size: medium
assignedAgent: human
dueDate: 
importedFrom: 
---

## Contexte
Le propriétaire veut pouvoir choisir, à la configuration, entre garder les tickets en local et les mettre sur GitHub Issues, avec des champs et des vues GitHub Project optionnels. L'ADR 0015 avait supprimé ce modèle. Ce ticket pose la décision (ADR 0028, amende 0015) et mesure ce que l'API GitHub permet réellement. Orchestrator a classé le travail « large ».

## Critères d'acceptation
- `docs/specs/github-tickets-backend/capabilities.md` consigne ce qui est vérifié, ce qui ne l'est que dans le schéma et ce qui reste inconnu.
- `docs/decisions/0028-github-issues-as-a-second-ticket-backend.md` existe au statut `proposed`, répond aux cinq objections de l'ADR 0015, et reflète les résultats du spike.
- Le propriétaire approuve l'ADR avant que les tickets suivants soient planifiés.

## Plan
1. Spike : introspection du schéma et essai sur un Project jetable supprimé ensuite (fait).
2. Rédiger l'ADR 0028 (fait, à valider).
3. Mesurer dans un dépôt jetable les points restants listés à la fin de capabilities.md.
4. Après approbation, découper les tickets suivants (interface commune, config, écritures gh, lecture, écriture, setup du Project, pack, assistant, migration, docs).

## Hors périmètre
Tout code de production : le ticket ne livre que deux documents.
