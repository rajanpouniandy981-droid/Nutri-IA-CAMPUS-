-- ============================================================
-- Nutr'ia Campus : compte de présentation « LicenceINFO »
-- Remplit SEULEMENT le profil : aucun suivi (pas d'eau, pas d'activité, pas de repas).
-- À lancer dans Supabase > SQL Editor (bouton "Run").
-- Le compte doit déjà exister et avoir accepté le consentement (une connexion sur le site suffit).
-- Seule chose à changer : l'adresse email ligne 15, DANS SUPABASE SEULEMENT.
-- ⚠️ Ce fichier est public sur GitHub : n'y écris jamais la vraie adresse ni le mot de passe.
-- Le compte se crée sur le site (email + mot de passe), puis DEMO_EMAIL sur Render active
-- le QR code de connexion directe (frontend/demo.html).
-- ============================================================

do $$
declare
    -- ⬇️ METS ICI L'ADRESSE EMAIL DU COMPTE LicenceINFO
    email_compte text := 'adresse@exemple.com';
    uid uuid;
begin
    select id into uid from auth.users where lower(email) = lower(email_compte);
    if uid is null then
        raise exception 'Aucun compte avec l''adresse %', email_compte;
    end if;
    if not exists (select 1 from public.profils where user_id = uid) then
        raise exception 'Connecte-toi une fois sur le site avec ce compte et accepte le consentement, puis relance.';
    end if;

    update public.profils
       set prenom = 'LicenceINFO',
           objectif = 'Équilibre & forme',
           niveau_activite = 'actif',
           budget_courses = 40,
           rythme_vie = jsonb_build_object(
               'semaine',      'Cours de Licence Informatique du lundi au vendredi au campus du Moufia, souvent de 8 h à 17 h, beaucoup de temps assis devant un écran.',
               'deplacements', 'Bus le matin, parfois à pied le soir. Un peu de sport le week-end.',
               'repas',        'Petit-déjeuner rapide, déjeuner au RU, dîner simple à la maison.',
               'energie',      'Coup de fatigue vers 15 h, surtout les jours de TP.',
               'gouts',        'Cari, rougail saucisse, fruits (mangue, letchis), riz.',
               'pas_aimes',    'Brocolis, poisson pané.',
               'envies',       'Mieux m''hydrater et faire des pauses loin de l''écran.')
     where user_id = uid;

    raise notice 'Profil LicenceINFO rempli (aucun suivi ajouté).';
end $$;
