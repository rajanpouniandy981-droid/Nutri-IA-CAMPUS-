-- ============================================================
-- Nutr'ia Campus : compte de présentation « LicenceINFO »
-- Profil COMPLET : identité, santé (taille, poids), rythme de vie et son analyse,
-- boussole et phrase LIANA, objectif, budget, et 30 jours d'activités.
-- AUCUN repas scanné et AUCUNE eau bue : ils sont vides, pour les faire en direct.
--
-- À lancer dans Supabase > SQL Editor (bouton "Run"), après supabase/schema.sql (à jour).
-- Le compte doit déjà exister et avoir accepté le consentement (une connexion sur le site suffit).
-- Seule chose à changer : l'adresse email ligne 18, DANS SUPABASE SEULEMENT.
-- ⚠️ Ce fichier est public sur GitHub : n'y écris jamais la vraie adresse ni le mot de passe.
-- Relancer le script remet le compte dans le même état (activités, poids, repas et eau du compte remplacés).
-- Le QR code de connexion directe (frontend/demo.html) s'active avec DEMO_EMAIL sur Render.
-- ============================================================

do $$
declare
    -- ⬇️ METS ICI L'ADRESSE EMAIL DU COMPTE LicenceINFO
    email_compte text := 'adresse@exemple.com';

    uid    uuid;
    jour   date;
    poids  numeric := 68.4;
    -- type, minutes, km (ou null), dénivelé (ou null), intensité, MET (pour estimer les calories)
    seances text[][] := array[
        ['Marche',        '35', '2.8', null,  'legere',  '3.5'],
        ['Course à pied', '32', '5.4', null,  'moderee', '9.8'],
        ['Football',      '75', null,  null,  'intense', '7.0'],
        ['Natation',      '40', '1.4', null,  'moderee', '7.0'],
        ['Randonnée',     '150','8.5', '520', 'moderee', '6.0'],
        ['Musculation',   '50', null,  null,  'moderee', '5.0'],
        ['Vélo',          '55', '16.0','180', 'moderee', '7.5'],
        ['Surf',          '90', null,  null,  'moderee', '3.0']
    ];
    -- jours (en arrière depuis aujourd'hui) où il y a une séance, et laquelle (index dans seances)
    jours_seance int[] := array[1, 3, 4, 6, 8, 10, 11, 13, 15, 17, 18, 20, 22, 24, 25, 27, 29];
    choix        int[] := array[1, 2, 6, 3, 5, 1, 2, 4, 7, 1, 3, 6, 2, 8, 1, 5, 2];
    s int;
begin
    select id into uid from auth.users where lower(email) = lower(email_compte);
    if uid is null then
        raise exception 'Aucun compte avec l''adresse %', email_compte;
    end if;
    if not exists (select 1 from public.profils where user_id = uid) then
        raise exception 'Connecte-toi une fois sur le site avec ce compte et accepte le consentement, puis relance.';
    end if;
    if to_regclass('public.repas') is null then
        raise exception 'Lance d''abord supabase/schema.sql (en entier), puis relance ce script.';
    end if;

    -- ---------- Profil complet ----------
    update public.profils
       set prenom = 'LicenceINFO',
           date_naissance = date '2005-03-12',
           sexe = 'non_precise',
           taille_cm = 174,
           niveau_activite = 'actif',
           afficher_imc = true,
           consentement_sante_at = coalesce(consentement_sante_at, now()),  -- accord santé (compte fictif)
           consentement_trace_at = coalesce(consentement_trace_at, now()),  -- accord tracés GPS
           notifications_actives = true,
           objectif = 'Équilibre & forme',
           budget_courses = 40,
           phrase_liana = 'Curieux de nature, j''aime comprendre comment les choses marchent et trouver des solutions originales. Je progresse en essayant, en me trompant et en recommençant.',
           boussole = jsonb_build_object(
               'scores',    jsonb_build_object('equilibre', 68, 'ecoute', 61, 'rythme', 57, 'hydratation', 64, 'critique', 78, 'budget', 70),
               'precedent', jsonb_build_object('equilibre', 60, 'ecoute', 55, 'rythme', 52, 'hydratation', 58, 'critique', 70, 'budget', 66),
               'maj_le', now()),
           rythme_vie = jsonb_build_object(
               'semaine',      'Licence Informatique au campus du Moufia, du lundi au vendredi, souvent de 8 h à 17 h. Beaucoup de temps assis devant un écran (cours, TP, projets).',
               'deplacements', 'Bus le matin, parfois à pied le soir. Foot avec des amis le mercredi, footing ou natation 1 à 2 fois par semaine, randonnée ou surf le week-end.',
               'repas',        'Petit-déjeuner rapide avant le bus, déjeuner au RU, dîner simple à la maison. Je saute parfois le goûter les jours de TP.',
               'energie',      'Coup de fatigue vers 15 h, surtout après les longues séances devant l''écran. Je dors environ 7 h.',
               'gouts',        'Cari poulet, rougail saucisse, riz, grains, fruits (mangue, letchis, ananas).',
               'pas_aimes',    'Brocolis, poisson pané.',
               'envies',       'Mieux m''hydrater pendant les cours et faire des pauses loin de l''écran.'),
           analyse_rythme = jsonb_build_object(
               'resume', 'Une semaine bien remplie, assis devant un écran une grande partie de la journée, avec une activité physique régulière qui équilibre bien les choses. Le principal point à soigner : l''énergie de l''après-midi.',
               'besoins', jsonb_build_array(
                   'Garder de l''énergie pour les TP de l''après-midi',
                   'Boire plus régulièrement pendant les cours',
                   'Récupérer après le foot et les sorties du week-end'),
               'reperes', jsonb_build_array(
                   jsonb_build_object('titre', 'Un goûter les jours de TP', 'detail', 'Un fruit et une poignée de fruits secs vers 15 h aident à passer le creux de l''après-midi.'),
                   jsonb_build_object('titre', 'Une gourde sur la table', 'detail', 'Avoir l''eau sous les yeux aide à boire sans y penser, surtout quand il fait chaud.'),
                   jsonb_build_object('titre', 'Des pauses sans écran', 'detail', 'Quelques minutes debout entre deux cours, loin de l''écran, reposent les yeux et la tête.'),
                   jsonb_build_object('titre', 'Un vrai repas après le sport', 'detail', 'Après le foot, un repas avec des féculents et des protéines (riz, grains, poulet) aide à récupérer.')),
               'orientation', null),
           analyse_rythme_at = now()
     where user_id = uid;

    -- ---------- Pas de repas ni d'eau pour l'instant (on les fait en direct) ----------
    delete from public.repas where user_id = uid;
    delete from public.eau   where user_id = uid;

    -- ---------- Poids : une pesée par semaine sur un mois (stable) ----------
    delete from public.pesees where user_id = uid;
    insert into public.pesees (user_id, poids_kg, mesure_le) values
        (uid, 68.6, now() - interval '28 days'),
        (uid, 68.3, now() - interval '21 days'),
        (uid, 68.5, now() - interval '14 days'),
        (uid, 68.4, now() - interval '7 days');

    -- ---------- 30 jours d'activités (heure de La Réunion) ----------
    delete from public.activites where user_id = uid;
    for i in 1..array_length(jours_seance, 1) loop
        jour := (now() at time zone 'Indian/Reunion')::date - jours_seance[i];
        s := choix[i];
        insert into public.activites (user_id, type, debut, duree_min, distance_km, denivele_m, intensite, calories, source)
        values (
            uid,
            seances[s][1],
            (jour + case when extract(isodow from jour) >= 6 then time '08:30' else time '17:45' end)
                at time zone 'Indian/Reunion',
            seances[s][2]::int,
            seances[s][3]::numeric,
            seances[s][4]::int,
            seances[s][5],
            round(seances[s][6]::numeric * poids * seances[s][2]::numeric / 60),
            'manuel'
        );
    end loop;

    raise notice 'Compte LicenceINFO prêt : profil complet, % activités, 4 pesées, 0 repas, 0 eau.',
        array_length(jours_seance, 1);
end $$;
