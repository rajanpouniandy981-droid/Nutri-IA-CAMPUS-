// ==========================================
// PAGE « MON PROFIL » (consultation) : identité, résultats, historique
// ==========================================
// Rien n'est modifiable ici : le bouton « Modifier » mène à parametres.html.
// Règle de l'équipe (regles/03) : on note la journée, jamais la personne,
// et on compare seulement l'étudiant à lui-même.

(async () => {
    const { utilisateur, profil } = await Session.demarrer();
    const sb = Session.sb;
    const esc = Format.texte;
    const $ = id => document.getElementById(id);

    const JOURS_ANALYSES = 30;
    const JOURS_HISTORIQUE = 7;
    const JOURS_GRAPHIQUE = 14;

    // ---------- Outils de dates (heure locale du téléphone) ----------
    const debutJour = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const ajouterJours = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    const cleJour = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    const dateLongue = d => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

    // ---------- En-tête ----------
    function afficherEntete() {
        const prenom = profil.prenom?.trim();
        $("avatar").textContent = (prenom || utilisateur.email || "?").charAt(0).toUpperCase();
        $("nom-profil").textContent = prenom || "Mon profil";
        const details = [];
        const age = Sante.age(profil.date_naissance);
        if (age !== null) details.push(`${age} ans`);
        const depuis = new Date(utilisateur.created_at || profil.consentement_at);
        details.push(`Sur Nutri'IA depuis ${depuis.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}`);
        $("details-profil").textContent = details.join(" · ");
        if (profil.phrase_liana) {
            $("phrase-liana").textContent = "« " + profil.phrase_liana + " »";
            $("phrase-liana").hidden = false;
        }
        $("a-completer").hidden = Boolean(prenom && profil.rythme_vie);
    }

    // ---------- Chargement des données ----------
    async function chargerDonnees() {
        const debut = ajouterJours(debutJour(new Date()), -(JOURS_ANALYSES - 1));
        const [eau, activites, pesee] = await Promise.all([
            sb.from("eau").select("quantite_ml,bu_le").gte("bu_le", debut.toISOString()),
            sb.from("activites").select("type,debut,duree_min,distance_km,intensite").gte("debut", debut.toISOString()),
            profil.consentement_sante_at
                ? sb.from("pesees").select("poids_kg").order("mesure_le", { ascending: false }).limit(1)
                : Promise.resolve({ data: [] }),
        ]);
        const erreur = eau.error || activites.error;
        if (erreur) throw new Error("Impossible de charger ton historique : " + erreur.message);
        const poids = pesee.data?.[0] ? Number(pesee.data[0].poids_kg) : null;
        return { eau: eau.data, activites: activites.data, poids, debut };
    }

    // Une ligne par jour, du plus récent au plus ancien
    function construireJours({ eau, activites, poids, debut }) {
        const jours = new Map();
        for (let d = debutJour(new Date()); d >= debut; d = ajouterJours(d, -1)) {
            jours.set(cleJour(d), { date: d, bu: 0, activites: [] });
        }
        eau.forEach(e => {
            const j = jours.get(cleJour(new Date(e.bu_le)));
            if (j) j.bu += e.quantite_ml;
        });
        activites.forEach(a => {
            const j = jours.get(cleJour(new Date(a.debut)));
            if (j) j.activites.push(a);
        });
        const aujourdhui = cleJour(new Date());
        return [...jours.values()].map(j => {
            const besoin = Sante.besoinEauMl(poids, j.activites, j.date);
            const minutes = j.activites.reduce((t, a) => t + a.duree_min, 0);
            const pct = Math.round(j.bu / besoin * 100);
            return {
                ...j,
                besoin,
                minutes,
                pct,
                suivi: j.bu > 0 || j.activites.length > 0,
                enCours: cleJour(j.date) === aujourdhui,
                // Score : l'hydratation (100 max) compte le plus, l'activité donne un bonus (30 max)
                score: Math.min(pct, 100) + Math.min(minutes, 60) / 2,
            };
        });
    }

    // ---------- Chiffres sur 30 jours ----------
    function afficherChiffres(jours) {
        const suivis = jours.filter(j => j.suivi);
        const activites = jours.flatMap(j => j.activites);
        const eauMoyenne = suivis.length ? suivis.reduce((t, j) => t + j.bu, 0) / suivis.length : 0;
        const objectifsAtteints = suivis.filter(j => j.pct >= 100).length;
        const km = activites.reduce((t, a) => t + Number(a.distance_km || 0), 0);
        const minutes = activites.reduce((t, a) => t + a.duree_min, 0);
        $("chiffres-30j").innerHTML = `
            <div class="chiffre"><span>📅 Jours suivis</span><strong>${suivis.length}</strong></div>
            <div class="chiffre"><span>💧 Eau par jour suivi</span><strong>${suivis.length ? Format.litres(eauMoyenne) : "—"}</strong></div>
            <div class="chiffre"><span>🎯 Objectifs d'eau atteints</span><strong>${objectifsAtteints}</strong></div>
            <div class="chiffre"><span>🏅 Activités</span><strong>${activites.length}</strong></div>
            <div class="chiffre"><span>⏱️ Temps actif</span><strong>${Format.duree(minutes)}</strong></div>
            <div class="chiffre"><span>📍 Distance</span><strong>${Format.km(km)}</strong></div>`;
    }

    // ---------- Meilleure journée / journée à améliorer ----------
    function resumeJournee(j) {
        const lignes = [`<li><i class="fa-solid fa-droplet"></i> ${Format.litres(j.bu)} bus sur ${Format.litres(j.besoin)} conseillés (${j.pct} %)</li>`];
        if (j.activites.length) {
            const types = [...new Set(j.activites.map(a => a.type))].map(esc).join(", ");
            lignes.push(`<li><i class="fa-solid fa-person-running"></i> ${types} · ${Format.duree(j.minutes)}</li>`);
        } else {
            lignes.push(`<li><i class="fa-solid fa-person-running"></i> Pas d'activité notée</li>`);
        }
        return `<p class="date-journee">${esc(dateLongue(j.date))}</p><ul class="detail-journee">${lignes.join("")}</ul>`;
    }

    function conseilJournee(j) {
        if (j.pct < 60) return "Ce jour-là, l'eau a manqué. Une gourde posée sur la table, bien en vue, aide souvent à y penser.";
        if (j.pct < 100) return "Il manquait un peu d'eau pour atteindre l'objectif : un grand verre en fin d'après-midi aurait suffi.";
        if (!j.activites.length) return "Une journée plus calme côté activité. Même 20 minutes de marche entre deux cours, ça compte.";
        return "Une journée bien remplie elle aussi : l'eau et l'activité étaient au rendez-vous.";
    }

    function afficherJourneesCles(jours) {
        // Seulement les journées terminées, où quelque chose a été noté
        const terminees = jours.filter(j => j.suivi && !j.enCours);
        const meilleure = $("meilleure-journee"), aAmeliorer = $("journee-a-ameliorer");
        if (terminees.length < 2) {
            const msg = `<p class="discret">Note ton eau et tes activités pendant quelques jours dans
                <a href="activite.html">Ma journée</a> : on pourra alors comparer tes journées.</p>`;
            meilleure.innerHTML = aAmeliorer.innerHTML = msg;
            return;
        }
        const tri = [...terminees].sort((a, b) => b.score - a.score);
        const top = tri[0], bas = tri[tri.length - 1];
        meilleure.innerHTML = resumeJournee(top) + `<p class="petit">C'est ta journée la plus complète du mois. Qu'est-ce qui l'a rendue plus facile ?</p>`;
        aAmeliorer.innerHTML = resumeJournee(bas) + `<p class="petit">${conseilJournee(bas)}</p>`;
    }

    // ---------- Graphique d'hydratation ----------
    function afficherGraphique(jours) {
        if (typeof Chart === "undefined") return;
        const derniers = jours.slice(0, JOURS_GRAPHIQUE).reverse();
        new Chart($("graphique-eau"), {
            type: "bar",
            data: {
                labels: derniers.map(j => j.date.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" })),
                datasets: [{
                    label: "Objectif d'eau atteint (%)",
                    data: derniers.map(j => j.suivi ? Math.min(j.pct, 150) : 0),
                    backgroundColor: derniers.map(j => j.pct >= 100 ? "#4D9477" : "#9CC9B2"),
                    borderRadius: 6,
                    maxBarThickness: 28,
                }],
            },
            options: {
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, suggestedMax: 100, ticks: { callback: v => v + " %" } },
                    x: { grid: { display: false } },
                },
            },
        });
    }

    // ---------- Historique des 7 derniers jours ----------
    function afficherHistorique(jours) {
        $("historique").innerHTML = jours.slice(0, JOURS_HISTORIQUE).map(j => {
            const infos = [`${Format.litres(j.bu)} / ${Format.litres(j.besoin)}`];
            if (j.activites.length) infos.push(`${j.activites.length} activité${j.activites.length > 1 ? "s" : ""} · ${Format.duree(j.minutes)}`);
            const titre = j.enCours ? "Aujourd'hui" : dateLongue(j.date);
            return `
                <li>
                    <div class="icone-ronde"><i class="fa-solid ${j.pct >= 100 ? "fa-check" : "fa-droplet"}"></i></div>
                    <div class="infos">
                        <strong>${esc(titre.charAt(0).toUpperCase() + titre.slice(1))}</strong>
                        <span>${j.suivi ? infos.map(esc).join(" · ") : "Rien de noté"}</span>
                        <div class="mini-jauge"><div style="width: ${Math.min(j.pct, 100)}%"></div></div>
                    </div>
                </li>`;
        }).join("");
    }

    // ---------- Rythme de vie (lecture seule) ----------
    function afficherRythme() {
        const a = profil.analyse_rythme;
        if (!a) {
            $("rythme-vue").innerHTML = `<p class="discret">${profil.rythme_vie
                ? "Tes réponses sont enregistrées, mais pas encore analysées."
                : "Tu n'as pas encore décrit ta semaine."}
                <a href="parametres.html#carte-rythme">${profil.rythme_vie ? "Lancer l'analyse" : "Le faire maintenant"}</a></p>`;
            return;
        }
        $("rythme-vue").innerHTML = `
            <div class="resultat-rythme sans-bordure">
                <p>${esc(a.resume)}</p>
                ${a.reperes?.length ? `<h3>Mes repères</h3>
                    <ul class="reperes">${a.reperes.map(r => `<li><strong>${esc(r.titre)}</strong>${esc(r.detail)}</li>`).join("")}</ul>` : ""}
                <p class="petit discret">Analyse faite par une IA le
                ${esc(new Date(profil.analyse_rythme_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }))} :
                elle peut se tromper. <a href="parametres.html#carte-rythme">Modifier mes réponses</a></p>
            </div>`;
    }

    // ---------- Démarrage ----------
    afficherEntete();
    afficherRythme();
    try {
        const jours = construireJours(await chargerDonnees());
        afficherChiffres(jours);
        afficherJourneesCles(jours);
        afficherGraphique(jours);
        afficherHistorique(jours);
    } catch (err) {
        $("chiffres-30j").innerHTML = `<p class="erreur">${esc(err.message)}</p>`;
    }
})();
