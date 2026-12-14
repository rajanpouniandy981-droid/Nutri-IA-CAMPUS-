-- =====================================================================
-- NUTRI'IA CAMPUS — Schéma Supabase (profil, activités, eau, notifications)
-- À coller dans Supabase > SQL Editor > New query, puis "Run".
-- Le script peut être relancé : il ne recrée pas ce qui existe déjà.
-- =====================================================================
-- Sécurité : chaque table a la sécurité au niveau des lignes (RLS).
-- Un étudiant connecté ne peut lire et modifier QUE ses propres lignes.
-- Le backend utilise la clé "service_role" (secrète) pour envoyer les
-- notifications et supprimer un compte ; elle ne va jamais dans le frontend.
-- =====================================================================

-- ---------- PROFIL ----------
create table if not exists public.profils (
    user_id                 uuid primary key references auth.users (id) on delete cascade,
    prenom                  text check (char_length(prenom) <= 40),
    date_naissance          date check (date_naissance > '1900-01-01'),
    sexe                    text check (sexe in ('femme', 'homme', 'autre', 'non_precise')) default 'non_precise',
    taille_cm               numeric(5, 1) check (taille_cm between 100 and 250),
    niveau_activite         text check (niveau_activite in ('sedentaire', 'leger', 'actif', 'tres_actif')) default 'leger',
    afficher_imc            boolean not null default true,
    -- Consentements (RGPD art. 6 et 9) : date + version du texte accepté
    consentement_version    text not null,
    consentement_at         timestamptz not null default now(),
    consentement_sante_at   timestamptz,            -- null = pas de données de santé autorisées
    -- Notifications
    notifications_actives   boolean not null default true,
    created_at              timestamptz not null default now(),
    updated_at              timestamptz not null default now()
);

-- Rythme de vie : réponses écrites de l'étudiant et repères proposés par l'IA
-- (ajouté après coup : "add column if not exists" pour pouvoir relancer le script)
alter table public.profils add column if not exists rythme_vie jsonb
    check (octet_length(rythme_vie::text) <= 15000);
alter table public.profils add column if not exists analyse_rythme jsonb
    check (octet_length(analyse_rythme::text) <= 15000);
alter table public.profils add column if not exists analyse_rythme_at timestamptz;

-- ---------- PESÉES (historique du poids) ----------
create table if not exists public.pesees (
    id          bigint generated always as identity primary key,
    user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
    poids_kg    numeric(5, 1) not null check (poids_kg between 25 and 300),
    mesure_le   timestamptz not null default now()
);
create index if not exists pesees_user_date on public.pesees (user_id, mesure_le desc);

-- ---------- ACTIVITÉS SPORTIVES ----------
create table if not exists public.activites (
    id           bigint generated always as identity primary key,
    user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
    type         text not null check (char_length(type) <= 40),
    debut        timestamptz not null,
    duree_min    integer not null check (duree_min between 1 and 1440),
    distance_km  numeric(6, 2) check (distance_km between 0 and 500),
    denivele_m   integer check (denivele_m between 0 and 10000),
    intensite    text not null check (intensite in ('legere', 'moderee', 'intense')),
    calories     integer check (calories between 0 and 20000),
    source       text not null default 'manuel' check (source in ('manuel', 'gps')),
    created_at   timestamptz not null default now()
);
create index if not exists activites_user_date on public.activites (user_id, debut desc);

-- Tracé GPS d'une sortie (facultatif, accord séparé : profils.consentement_trace_at).
-- Liste de points [latitude, longitude] arrondis à 5 décimales (~1 m). Le début et la fin
-- (200 m) sont retirés dans le navigateur avant l'envoi, pour ne pas révéler le domicile.
alter table public.activites add column if not exists trace jsonb
    check (jsonb_typeof(trace) = 'array' and octet_length(trace::text) <= 120000);
alter table public.profils add column if not exists consentement_trace_at timestamptz;

-- ---------- EAU BUE ----------
create table if not exists public.eau (
    id          bigint generated always as identity primary key,
    user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
    quantite_ml integer not null check (quantite_ml between 50 and 2000),
    bu_le       timestamptz not null default now()
);
create index if not exists eau_user_date on public.eau (user_id, bu_le desc);

-- ---------- COURSES ET RÉSERVE ----------
-- Un produit proposé par l'IA, puis gardé (liste de courses) ou écarté,
-- puis rangé dans la réserve une fois acheté. Les prix sont des estimations.
create table if not exists public.courses (
    id            bigint generated always as identity primary key,
    user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
    nom           text not null check (char_length(nom) between 1 and 80),
    recherche     text check (char_length(recherche) <= 80),      -- mots-clés pour trouver la photo
    quantite      text check (char_length(quantite) <= 40),
    prix_estime   numeric(6, 2) check (prix_estime >= 0),
    rayon         text check (char_length(rayon) <= 40),
    rangement     text not null default 'placard' check (rangement in ('placard', 'frigo', 'congelateur')),
    raison        text check (char_length(raison) <= 300),
    image_url     text check (char_length(image_url) <= 300),
    statut        text not null default 'propose' check (statut in ('propose', 'a_acheter', 'ecarte', 'en_reserve')),
    created_at    timestamptz not null default now(),
    range_le      timestamptz
);
create index if not exists courses_user_statut on public.courses (user_id, statut);

alter table public.profils add column if not exists budget_courses numeric(6, 2)
    check (budget_courses between 5 and 500);

-- Boussole LIANA (page Jeux) : scores des 6 axes et l'état au début de la dernière partie,
-- gardés dans le compte pour être les mêmes sur tous les appareils
alter table public.profils add column if not exists boussole jsonb
    check (octet_length(boussole::text) <= 2000);
-- Objectif choisi sur l'accueil (avant : seulement sur l'appareil, donc partagé entre comptes)
alter table public.profils add column if not exists objectif text;
-- Règle 05 : pas d'objectif de poids ni de régime. Les anciens objectifs sont remplacés.
alter table public.profils drop constraint if exists profils_objectif_check;
update public.profils set objectif = case objectif
        when 'Prise de masse' then 'Sport & récupération'
        else 'Équilibre & forme' end
    where objectif in ('Prise de masse', 'Sèche', 'Perte de poids');
alter table public.profils add constraint profils_objectif_check
    check (objectif in ('Équilibre & forme', 'Énergie pour les cours', 'Sport & récupération', 'Découvrir et varier'));
-- Photo de profil : petite image (256 × 256, JPEG) réduite dans le navigateur avant l'envoi,
-- gardée dans la ligne du profil (protégée par RLS, exportée et supprimée avec le compte)
alter table public.profils add column if not exists photo text
    check (photo like 'data:image/jpeg;base64,%' and octet_length(photo) <= 150000);
-- Phrase de singularité donnée par la plateforme LIANA (facultative, écrite par l'étudiant)
alter table public.profils add column if not exists phrase_liana text
    check (char_length(phrase_liana) <= 600);

-- ---------- REPAS SCANNÉS ----------
-- Résultat de l'analyse d'un plateau (jamais la photo). Les valeurs sont des
-- estimations de l'IA : elles servent au bilan de la journée, pas à compter.
create table if not exists public.repas (
    id          bigint generated always as identity primary key,
    user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
    mange_le    timestamptz not null default now(),
    titre       text not null check (char_length(titre) between 1 and 120),
    aliments    jsonb not null default '[]' check (jsonb_typeof(aliments) = 'array' and octet_length(aliments::text) <= 2000),
    groupes     jsonb not null default '{}' check (jsonb_typeof(groupes) = 'object' and octet_length(groupes::text) <= 300),
    calories    integer check (calories between 0 and 5000),
    proteines   integer check (proteines between 0 and 300),
    glucides    integer check (glucides between 0 and 800),
    lipides     integer check (lipides between 0 and 400),
    verdict     text check (char_length(verdict) <= 120),
    message     text check (char_length(message) <= 600)
);
create index if not exists repas_user_date on public.repas (user_id, mange_le desc);

-- ---------- ABONNEMENTS AUX NOTIFICATIONS PUSH ----------
create table if not exists public.push_abonnements (
    id          bigint generated always as identity primary key,
    user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
    endpoint    text not null unique,
    p256dh      text not null,
    auth        text not null,
    created_at  timestamptz not null default now()
);

-- ---------- ÉTAT DES NOTIFICATIONS (anti-spam, géré par le backend) ----------
create table if not exists public.etat_notifications (
    user_id                     uuid primary key references auth.users (id) on delete cascade,
    dernier_rappel_at           timestamptz,
    derniere_alerte_poids       date,
    derniere_activite_notifiee  bigint
);

-- ---------- updated_at automatique ----------
create or replace function public.maj_updated_at() returns trigger
language plpgsql as $$
begin
    new.updated_at = now();
    return new;
end $$;

drop trigger if exists profils_updated_at on public.profils;
create trigger profils_updated_at before update on public.profils
    for each row execute function public.maj_updated_at();

-- ---------- SÉCURITÉ : RLS ----------
alter table public.profils            enable row level security;
alter table public.pesees             enable row level security;
alter table public.activites          enable row level security;
alter table public.eau                enable row level security;
alter table public.push_abonnements   enable row level security;
alter table public.courses            enable row level security;
alter table public.repas              enable row level security;
alter table public.etat_notifications enable row level security;  -- aucune règle : backend uniquement

do $$
declare
    t text;
begin
    foreach t in array array['profils', 'pesees', 'activites', 'eau', 'push_abonnements', 'courses', 'repas'] loop
        execute format('drop policy if exists "proprietaire_seulement" on public.%I', t);
        execute format(
            'create policy "proprietaire_seulement" on public.%I for all to authenticated
             using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    end loop;
end $$;

-- Droits d'accès à l'API (nécessaires si le projet a été créé sans
-- « Grant API access to new tables automatically ») :
-- - authenticated : l'appli, limitée à ses propres lignes par les règles RLS ci-dessus
-- - service_role : le backend (notifications, suppression de compte)
-- - anon (visiteur non connecté) : aucun accès
revoke all
    on public.profils, public.pesees, public.activites, public.eau, public.push_abonnements, public.courses, public.repas, public.etat_notifications
    from anon;
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete
    on public.profils, public.pesees, public.activites, public.eau, public.push_abonnements, public.courses, public.repas
    to authenticated;
grant all
    on public.profils, public.pesees, public.activites, public.eau, public.push_abonnements, public.courses, public.repas, public.etat_notifications
    to service_role;

-- Pas de poids sans consentement explicite aux données de santé (RGPD art. 9)
create or replace function public.verifier_consentement_sante() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    if not exists (
        select 1 from public.profils
        where user_id = new.user_id and consentement_sante_at is not null
    ) then
        raise exception 'Consentement aux données de santé requis pour enregistrer un poids.';
    end if;
    return new;
end $$;

drop trigger if exists pesees_consentement on public.pesees;
create trigger pesees_consentement before insert on public.pesees
    for each row execute function public.verifier_consentement_sante();

-- Pas de tracé GPS sans l'accord dédié
create or replace function public.verifier_consentement_trace() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    if new.trace is not null and not exists (
        select 1 from public.profils
        where user_id = new.user_id and consentement_trace_at is not null
    ) then
        raise exception 'Accord requis pour enregistrer le tracé GPS.';
    end if;
    return new;
end $$;

drop trigger if exists activites_consentement_trace on public.activites;
create trigger activites_consentement_trace before insert or update of trace on public.activites
    for each row execute function public.verifier_consentement_trace();

-- Retrait de l'accord : tous les tracés de la personne sont effacés aussitôt
create or replace function public.effacer_traces_si_retrait() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    if old.consentement_trace_at is not null and new.consentement_trace_at is null then
        update public.activites set trace = null where user_id = new.user_id and trace is not null;
    end if;
    return new;
end $$;

drop trigger if exists profils_retrait_trace on public.profils;
create trigger profils_retrait_trace after update of consentement_trace_at on public.profils
    for each row execute function public.effacer_traces_si_retrait();

-- ---------- CONSERVATION : suppression des comptes inactifs depuis 2 ans ----------
-- Promis dans la politique de confidentialité (section 3). Les données liées
-- partent avec le compte (ON DELETE CASCADE).
create or replace function public.purger_comptes_inactifs() returns integer
language plpgsql security definer set search_path = public, auth as $$
declare
    nb integer;
begin
    delete from auth.users
    where coalesce(last_sign_in_at, created_at) < now() - interval '2 years';
    get diagnostics nb = row_count;
    return nb;
end $$;

revoke execute on function public.purger_comptes_inactifs() from public, anon, authenticated;

-- Planification quotidienne (Supabase > Database > Extensions : activer "pg_cron", puis lancer) :
-- select cron.schedule('purge-comptes-inactifs', '0 3 * * *', 'select public.purger_comptes_inactifs()');
