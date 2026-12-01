# Mise en place : profil, activités, hydratation et notifications

Ce guide explique comment brancher les pages **Mon profil**, **Ma journée** et les
**rappels d'hydratation** sur un vrai projet Supabase. À faire une seule fois.

## 1. Créer la base Supabase

1. Créer un projet sur [supabase.com](https://supabase.com) en choisissant une **région en Europe** (ex. Francfort).
2. *SQL Editor → New query* : coller tout le fichier `supabase/schema.sql`, puis *Run*.
3. *Authentication → Providers → Email* : laisser activé. Garder « Confirm email » activé.
4. *Authentication → URL Configuration* : mettre l'adresse du site Vercel dans *Site URL*.
5. (Conservation des données) *Database → Extensions* : activer `pg_cron`, puis lancer la ligne
   `select cron.schedule(...)` donnée à la fin de `schema.sql`.

## 2. Frontend : clés publiques

Dans `frontend/js/config.js`, remplacer :
- `SUPABASE_URL` par le *Project URL* (*Project Settings → API*) ;
- `SUPABASE_ANON_KEY` par la clé **anon public**.

Ces deux valeurs sont publiques par conception : la sécurité vient des règles RLS du schéma.
**Ne jamais mettre la clé `service_role` dans le frontend.**

## 3. Backend : clés secrètes

En local, dans `.env` (voir `.env.example`) :
- `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` (clé **service_role**, secrète) ;
- les clés de notification : lancer une fois `python backend/generer_cles_vapid.py`, qui ajoute
  `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` et `CRON_SECRET` au `.env` ;
- `VAPID_CONTACT=mailto:une-adresse-de-l-equipe`.

Sur **Render** (*Environment*) : ajouter exactement les mêmes variables.

## 4. Rappels automatiques (GitHub Actions)

Le fichier `.github/workflows/rappels-hydratation.yml` appelle le backend toutes les 30 minutes
de 8h à 21h (heure de La Réunion). Le backend décide pour chaque étudiant s'il faut un rappel,
jamais pendant les repas.

Dans GitHub, *Settings → Secrets and variables → Actions → New repository secret* :
`CRON_SECRET`, avec la même valeur que sur Render.

Pour tester sans attendre : onglet *Actions → Rappels hydratation → Run workflow*.

## 5. Tester sur téléphone

- **Android (Chrome)** : ouvrir *Ma journée* → *Activer les rappels* → *Tester*.
- **iPhone (iOS 16.4+)** : dans Safari, *Partager → Sur l'écran d'accueil*, ouvrir l'appli depuis
  l'icône, puis activer les rappels. Sans cette étape, iOS n'autorise pas les notifications web.
- **GPS** : le navigateur demande l'accès à la position ; garder l'écran allumé pendant la sortie.

## Comment c'est calculé

| Quoi | Formule | Source |
|---|---|---|
| Eau de base | 33 mL × poids (entre 1,5 et 3,5 L), ou 2 L sans poids | EFSA 2010 |
| Eau en plus pour le sport | 0,4 / 0,6 / 0,8 L par heure (léger / modéré / intense) | ACSM |
| Saison chaude (nov. à avril) | + 0,3 L | — |
| Calories d'une activité | MET × poids (kg) × durée (h) × coefficient d'intensité | Compendium of Physical Activities 2024 |
| IMC | poids / taille² | OMS |
| Alerte « baisse de poids » | − 2 % en moins de 7 jours : rappel de boire | — |

Les formules d'eau existent en double (`backend/app/services/sante.py` et `frontend/js/sante.js`) :
si on en modifie une, on modifie l'autre.

## À faire par l'équipe

- Compléter les passages `[entre crochets]` de `frontend/confidentialite.html` et la faire relire.
- Mettre à jour `regles/05-nutrition-et-sante.md` et `regles/06-donnees-personnelles.md`, qui
  interdisent encore le suivi du poids et de l'IMC.
- Pour la soutenance : utiliser uniquement des **comptes de test**.
