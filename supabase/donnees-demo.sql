-- ============================================================
-- Nutri'IA Campus : 30 jours de suivi de démonstration
-- À lancer dans Supabase > SQL Editor (bouton "Run").
-- Seule chose à changer : l'adresse email ligne 14 (dans Supabase seulement :
-- ne la remplace JAMAIS ici avant un commit, ce fichier est public sur GitHub).
-- Le compte doit déjà exister ET avoir accepté le consentement
-- (une connexion sur le site suffit).
-- Relancer le script remplace les données de démo précédentes.
-- Lance d'abord supabase/schema.sql (à jour) : sinon le script s'arrête avec un message.
-- ============================================================

do $$
declare
    -- ⬇️ METS ICI L'ADRESSE DU COMPTE DE DÉMO
    email_demo text := 'adresse@exemple.com';

    uid      uuid;
    jour     date;
    n        int;
    i        int;
    heure    time;
    sports   text[] := array['Marche', 'Course à pied', 'Football', 'Natation',
                             'Randonnée', 'Musculation', 'Danse (maloya, séga…)', 'Vélo'];
    sport    text;
begin
    select id into uid from auth.users where lower(email) = lower(email_demo);
    if uid is null then
        raise exception 'Aucun compte avec l''adresse %', email_demo;
    end if;
    if not exists (select 1 from public.profils where user_id = uid) then
        raise exception 'Connecte-toi une fois sur le site avec ce compte et accepte le consentement, puis relance.';
    end if;
    if to_regclass('public.repas') is null then
        raise exception 'La table "repas" n''existe pas : lance d''abord supabase/schema.sql (en entier), puis relance ce script.';
    end if;

    -- On efface seulement les 30 derniers jours d'eau et d'activités de CE compte
    delete from public.eau       where user_id = uid and bu_le  >= now() - interval '31 days';
    delete from public.activites where user_id = uid and debut  >= now() - interval '31 days';

    -- Profil : prénom et rythme de vie, pour que la page profil soit remplie
    update public.profils
       set prenom = coalesce(prenom, 'Démo'),
           niveau_activite = 'actif',
           budget_courses = 40,
           rythme_vie = coalesce(rythme_vie, jsonb_build_object(
               'semaine',  'Cours du lundi au vendredi au campus du Moufia, souvent de 8 h à 17 h.',
               'deplacements', 'Bus Citalis le matin, parfois à pied le soir.',
               'repas',    'Petit-déjeuner rapide, déjeuner au RU, dîner simple à la maison.',
               'energie',  'Coup de fatigue vers 15 h, surtout les jours de TP.',
               'gouts',    'Cari, rougail saucisse, fruits (mangue, letchis), riz.',
               'pas_aimes','Brocolis, poisson pané.',
               'envies',   'Mieux m''hydrater et bouger un peu plus le week-end.'))
     where user_id = uid;

    -- 30 jours d'eau (heure de La Réunion) : la plupart des jours entre 6 et 9 verres,
    -- quelques jours plus faibles pour que "la journée à améliorer" ait un sens.
    for d in 0..29 loop
        jour := (now() at time zone 'Indian/Reunion')::date - d;
        n := case
                 when d in (3, 11, 19, 26) then 3 + floor(random() * 2)::int   -- journées légères
                 when extract(isodow from jour) in (6, 7) then 5 + floor(random() * 3)::int
                 else 6 + floor(random() * 4)::int
             end;
        for i in 1..n loop
            heure := time '07:30' + ((i - 1) * interval '13 hours' / n) + (random() * interval '40 minutes');
            insert into public.eau (user_id, quantite_ml, bu_le)
            values (uid,
                    (array[250, 250, 250, 330, 500])[1 + floor(random() * 5)::int],
                    (jour + heure) at time zone 'Indian/Reunion');
        end loop;
    end loop;

    -- Activités : environ 3 par semaine
    for d in 0..29 loop
        jour := (now() at time zone 'Indian/Reunion')::date - d;
        continue when d % 7 not in (0, 2, 5);
        sport := sports[1 + floor(random() * array_length(sports, 1))::int];
        insert into public.activites (user_id, type, debut, duree_min, distance_km, denivele_m, intensite, source)
        values (uid,
                sport,
                (jour + time '17:30' + random() * interval '90 minutes') at time zone 'Indian/Reunion',
                case sport when 'Randonnée' then 150 when 'Football' then 75 else 30 + floor(random() * 40)::int end,
                case sport when 'Marche' then 3.5 when 'Course à pied' then 6.2 when 'Randonnée' then 9.8
                           when 'Vélo' then 18.0 when 'Natation' then 1.2 else null end,
                case sport when 'Randonnée' then 650 when 'Vélo' then 220 else null end,
                case sport when 'Marche' then 'legere' when 'Course à pied' then 'intense'
                           when 'Randonnée' then 'moderee' else 'moderee' end,
                case when sport in ('Course à pied', 'Randonnée') then 'gps' else 'manuel' end);
    end loop;

    -- Repas scannés : 2 ou 3 par jour, pour l'accueil (« Vue d'ensemble », « Mes repas »)
    if to_regclass('public.repas') is not null then
        delete from public.repas where user_id = uid and mange_le >= now() - interval '31 days';
        for d in 0..29 loop
            jour := (now() at time zone 'Indian/Reunion')::date - d;
            insert into public.repas (user_id, mange_le, titre, aliments, groupes, calories, proteines, glucides, lipides, verdict, message)
            select uid, (jour + r.heure) at time zone 'Indian/Reunion', r.titre, r.aliments, r.groupes,
                   r.cal, r.prot, r.glu, r.lip, r.verdict, r.message
            from (values
                (time '07:45', 'Yaourt, banane et céréales', '["yaourt", "banane", "céréales"]'::jsonb,
                 '{"legumes": false, "fruits": true, "feculents": true, "proteines": false, "laitiers": true}'::jsonb,
                 380, 12, 65, 8, 'Doux pour bien démarrer', 'Un bon début de journée, pense à ta gourde !'),
                (time '12:20', (array['Cari poulet, riz et grains', 'Rougail saucisse et lentilles', 'Poisson, riz et brèdes', 'Pâtes bolognaise et salade'])[1 + (d % 4)],
                 '["riz", "poulet", "grains", "salade"]'::jsonb,
                 jsonb_build_object('legumes', d % 3 <> 0, 'fruits', false, 'feculents', true, 'proteines', true, 'laitiers', false),
                 700, 35, 90, 22, 'Bien calé pour l''après-midi', 'Ça va tenir jusqu''au soir, un fruit au goûter et c''est parfait.'),
                (time '19:30', (array['Omelette et salade', 'Soupe de légumes et pain', 'Riz cantonais'])[1 + (d % 3)],
                 '["oeufs", "salade", "pain"]'::jsonb,
                 jsonb_build_object('legumes', true, 'fruits', d % 2 = 0, 'feculents', d % 3 <> 0, 'proteines', d % 3 <> 1, 'laitiers', d % 4 = 0),
                 520, 22, 50, 18, 'Léger et équilibré', 'Un dîner simple et efficace, bonne soirée !')
            ) as r(heure, titre, aliments, groupes, cal, prot, glu, lip, verdict, message)
            -- un jour sur cinq, pas de petit-déjeuner scanné ;
            -- aujourd'hui (d = 0) : seulement le petit-déjeuner, le déjeuner sera un vrai scan
            where not (d % 5 = 1 and r.heure = time '07:45')
              and (d > 0 or r.heure = time '07:45');
        end loop;
    end if;

    -- Quelques produits dans la réserve
    delete from public.courses where user_id = uid and raison = 'démo';
    insert into public.courses (user_id, nom, recherche, quantite, prix_estime, rayon, rangement, raison, statut, range_le)
    values (uid, 'Riz long grain', 'riz long grain', '1 kg', 2.10, 'Épicerie', 'placard', 'démo', 'en_reserve', now()),
           (uid, 'Lentilles', 'lentilles', '500 g', 1.80, 'Épicerie', 'placard', 'démo', 'en_reserve', now()),
           (uid, 'Œufs', 'oeufs', '6', 2.40, 'Crèmerie', 'frigo', 'démo', 'en_reserve', now()),
           (uid, 'Yaourts nature', 'yaourt nature', '4', 1.90, 'Crèmerie', 'frigo', 'démo', 'en_reserve', now()),
           (uid, 'Bananes', 'banane', '1 kg', 2.50, 'Fruits et légumes', 'frigo', 'démo', 'en_reserve', now()),
           (uid, 'Haricots verts surgelés', 'haricots verts surgeles', '1 kg', 2.90, 'Surgelés', 'congelateur', 'démo', 'en_reserve', now());

    select count(*) into n from public.repas
    where user_id = uid and mange_le >= ((now() at time zone 'Indian/Reunion')::date)::timestamp at time zone 'Indian/Reunion';
    raise notice 'Données de démo ajoutées pour % : % repas aujourd''hui (le petit-déjeuner de 7 h 45).', email_demo, n;
end $$;
