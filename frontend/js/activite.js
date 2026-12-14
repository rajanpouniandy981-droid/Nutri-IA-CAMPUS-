// ==========================================
// PAGE « MA JOURNÉE » : eau, activités, GPS, historique
// ==========================================

(async () => {
    const { utilisateur, profil } = await Session.demarrer();
    const sb = Session.sb;
    const esc = Format.texte;
    const $ = id => document.getElementById(id);

    const etat = {
        poids: null,               // dernier poids connu (si consentement santé)
        activitesJour: [],
        eauJour: [],
        periode: "jour",
        reference: new Date(),     // date qui sert de repère pour la période affichée
        graphique: null,
    };

    // ---------- Outils de dates (heure locale du téléphone) ----------
    const debutJour = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const ajouterJours = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

    function bornesPeriode(periode, ref) {
        if (periode === "jour") {
            const debut = debutJour(ref);
            return [debut, ajouterJours(debut, 1)];
        }
        if (periode === "semaine") {
            const decalage = (ref.getDay() + 6) % 7; // lundi = 0
            const debut = ajouterJours(debutJour(ref), -decalage);
            return [debut, ajouterJours(debut, 7)];
        }
        const debut = new Date(ref.getFullYear(), ref.getMonth(), 1);
        return [debut, new Date(ref.getFullYear(), ref.getMonth() + 1, 1)];
    }

    function libellePeriode(periode, [debut, fin]) {
        const opts = { day: "numeric", month: "long" };
        if (periode === "jour") {
            return debut.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
        }
        if (periode === "semaine") {
            return `Du ${debut.toLocaleDateString("fr-FR", opts)} au ${ajouterJours(fin, -1).toLocaleDateString("fr-FR", opts)}`;
        }
        return debut.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    }

    function versChampLocal(date) {
        const p = n => String(n).padStart(2, "0");
        return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
    }

    // ---------- Chargement des données ----------
    async function chargerPoids() {
        if (!profil.consentement_sante_at) return;
        const { data } = await sb.from("pesees").select("poids_kg")
            .order("mesure_le", { ascending: false }).limit(1);
        etat.poids = data?.[0] ? Number(data[0].poids_kg) : null;
    }

    async function chargerActivites(debut, fin) {
        const { data, error } = await sb.from("activites").select("*")
            .gte("debut", debut.toISOString()).lt("debut", fin.toISOString())
            .order("debut", { ascending: false });
        if (error) throw error;
        return data;
    }

    async function chargerJour() {
        const [debut, fin] = bornesPeriode("jour", new Date());
        etat.activitesJour = await chargerActivites(debut, fin);
        try {
            etat.eauJour = await Eau.aujourdhui();
        } catch (err) {
            $("erreur-eau").textContent = err.message;
            etat.eauJour = [];
        }
    }

    // ---------- Hydratation ----------
    function afficherEau() {
        const bu = Eau.total(etat.eauJour);
        const besoin = Sante.besoinEauMl(etat.poids, etat.activitesJour);
        const effort = etat.activitesJour.reduce((t, a) => t + Sante.eauApresEffortMl(a.intensite, a.duree_min), 0);
        $("eau-bue").textContent = Format.litres(bu);
        $("eau-besoin").textContent = Format.litres(besoin);
        const pct = Math.min(100, Math.round(bu / besoin * 100));
        $("jauge-eau").style.width = pct + "%";
        $("jauge-eau").parentElement.setAttribute("aria-valuenow", pct);

        const details = [etat.poids ? `calculé pour ${Format.nombre(etat.poids)} kg` : "valeur moyenne (ajoute ton poids dans « Modifier mon profil » pour personnaliser)"];
        if (effort) details.push(`+ ${Format.litres(effort)} pour tes activités`);
        if ([10, 11, 0, 1, 2, 3].includes(new Date().getMonth())) details.push("+ 0,3 L pour la saison chaude");
        $("eau-detail").textContent = "Objectif " + details.join(", ") + ".";
    }

    document.querySelectorAll("[data-eau]").forEach(btn => btn.addEventListener("click", async () => {
        $("erreur-eau").textContent = "";
        btn.disabled = true;
        try {
            etat.eauJour.unshift(await Eau.ajouter(Number(btn.dataset.eau)));
            afficherEau();
        } catch (err) {
            $("erreur-eau").textContent = err.message;
        } finally {
            btn.disabled = false;
        }
    }));

    $("annuler-eau").addEventListener("click", async () => {
        const dernier = etat.eauJour[0];
        if (!dernier) return;
        $("erreur-eau").textContent = "";
        try {
            await Eau.supprimer(dernier);
            etat.eauJour.shift();
            afficherEau();
        } catch (err) {
            $("erreur-eau").textContent = err.message;
        }
    });

    // ---------- Chiffres ----------
    function totaux(activites) {
        return activites.reduce((t, a) => ({
            calories: t.calories + (a.calories || 0),
            km: t.km + Number(a.distance_km || 0),
            minutes: t.minutes + a.duree_min,
            nombre: t.nombre + 1,
        }), { calories: 0, km: 0, minutes: 0, nombre: 0 });
    }

    function blocChiffres(t) {
        return `
            <div class="chiffre"><span>🔥 Dépensé</span><strong>${t.calories ? Format.nombre(t.calories) + " kcal" : "—"}</strong></div>
            <div class="chiffre"><span>📍 Distance</span><strong>${Format.km(t.km)}</strong></div>
            <div class="chiffre"><span>⏱️ Durée</span><strong>${Format.duree(t.minutes)}</strong></div>
            <div class="chiffre"><span>🏅 Activités</span><strong>${t.nombre}</strong></div>`;
    }

    function afficherJour() {
        $("chiffres-jour").innerHTML = blocChiffres(totaux(etat.activitesJour));
        $("note-calories").textContent = etat.poids
            ? "Calories estimées avec les valeurs de référence du Compendium des activités physiques : c'est un ordre de grandeur."
            : "Ajoute ton poids dans « Modifier mon profil » pour estimer les calories dépensées.";
    }

    // ---------- Formulaire d'activité ----------
    const form = $("form-activite");
    const optionsActivites = Sante.ACTIVITES.map(a => `<option value="${esc(a.id)}">${esc(a.id)}</option>`).join("");
    form.type.innerHTML = optionsActivites;
    $("gps-type").innerHTML = Sante.ACTIVITES.filter(a => a.distance)
        .map(a => `<option value="${esc(a.id)}">${esc(a.id)}</option>`).join("");
    $("gps-type").value = "Course à pied";

    function reinitialiserFormulaire() {
        form.reset();
        form.debut.value = versChampLocal(new Date(Date.now() - 30 * 60000));
        form.duree_min.value = 30;
        form.source.value = "manuel";
        majChampsFormulaire();
    }

    function majChampsFormulaire() {
        const a = Sante.activite(form.type.value);
        form.querySelector('[data-champ="distance"]').hidden = !a.distance;
        form.querySelector('[data-champ="denivele"]').hidden = !a.denivele;
        const duree = Number(form.duree_min.value);
        const kcal = Sante.calories(a.id, etat.poids, duree, form.intensite.value);
        const eau = Sante.eauApresEffortMl(form.intensite.value, duree);
        $("apercu-activite").textContent = duree
            ? `${kcal ? `≈ ${Format.nombre(kcal)} kcal dépensées · ` : ""}pense à boire environ ${Format.nombre(eau)} mL en plus.`
            : "";
    }

    form.addEventListener("input", majChampsFormulaire);

    form.addEventListener("submit", async e => {
        e.preventDefault();
        $("erreur-activite").textContent = "";
        $("succes-activite").textContent = "";
        const a = Sante.activite(form.type.value);
        const duree = Number(form.duree_min.value);
        const ligne = {
            type: a.id,
            debut: new Date(form.debut.value).toISOString(),
            duree_min: duree,
            distance_km: a.distance && form.distance_km.value ? Number(form.distance_km.value) : null,
            denivele_m: a.denivele && form.denivele_m.value ? Number(form.denivele_m.value) : null,
            intensite: form.intensite.value,
            calories: Sante.calories(a.id, etat.poids, duree, form.intensite.value),
            source: form.source.value,
        };
        // Tracé : seulement pour une sortie GPS, avec l'accord dédié, sans le début ni la fin
        const tracePrivee = ligne.source === "gps" && profil.consentement_trace_at ? Carte.versionPrivee(traceEnAttente) : null;
        if (tracePrivee) ligne.trace = tracePrivee;
        if (new Date(ligne.debut) > new Date()) {
            $("erreur-activite").textContent = "La date de début est dans le futur.";
            return;
        }
        const bouton = form.querySelector('button[type="submit"]');
        bouton.disabled = true;
        const { error } = await sb.from("activites").insert(ligne);
        bouton.disabled = false;
        if (error) {
            $("erreur-activite").textContent = "Erreur : " + error.message;
            return;
        }
        traceEnAttente = null;
        $("succes-activite").textContent = `${tracePrivee ? "Activité et tracé enregistrés" : "Activité enregistrée"} ! Bois environ ${Format.nombre(Sante.eauApresEffortMl(ligne.intensite, duree))} mL dans l'heure 💧`;
        reinitialiserFormulaire();
        await toutRafraichir();
    });

    // ---------- Suivi GPS ----------
    const gps = { suivi: null, actif: false, debut: null, tempsMs: 0, repriseA: null, metres: 0, dernier: null, verrou: null, minuteur: null,
        trace: [], carte: null };
    let traceEnAttente = null; // tracé de la dernière sortie terminée, gardé jusqu'à l'enregistrement du formulaire

    // ---------- Accord pour garder le tracé (séparé, facultatif) ----------
    function afficherAccordTrace() {
        $("accord-trace").hidden = Carte.disponible() === false;
        $("garder-trace").checked = Boolean(profil.consentement_trace_at);
    }

    $("garder-trace").addEventListener("change", async e => {
        const valeur = e.target.checked ? new Date().toISOString() : null;
        if (!valeur && !confirm("Retirer ton accord ? Tous les tracés déjà enregistrés seront effacés.")) {
            e.target.checked = true;
            return;
        }
        const { error } = await sb.from("profils").update({ consentement_trace_at: valeur }).eq("user_id", utilisateur.id);
        if (error) {
            e.target.checked = !e.target.checked;
            $("gps-erreur").textContent = /column|schema/i.test(error.message)
                ? "Le tracé ne peut pas encore être gardé : la base de données doit être mise à jour."
                : "Erreur : " + error.message;
            return;
        }
        profil.consentement_trace_at = valeur;
        if (!valeur) await toutRafraichir();
    });

    function distanceMetres(a, b) {
        const R = 6371000, rad = x => x * Math.PI / 180;
        const dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude);
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(h));
    }

    function tempsEcouleMs() {
        return gps.tempsMs + (gps.actif && gps.repriseA ? Date.now() - gps.repriseA : 0);
    }

    function afficherGps() {
        const s = Math.floor(tempsEcouleMs() / 1000);
        const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
        $("gps-temps").textContent = (h ? `${h}:` : "") + `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
        const km = gps.metres / 1000;
        $("gps-distance").textContent = km.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const heures = s / 3600;
        $("gps-vitesse").textContent = (heures > 0 ? km / heures : 0).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    }

    function surPosition(pos) {
        const c = pos.coords;
        if (!gps.actif || c.accuracy > 35) return; // point trop imprécis : on l'ignore
        if (gps.dernier) {
            const d = distanceMetres(gps.dernier.coords, c);
            const secondes = (pos.timestamp - gps.dernier.timestamp) / 1000;
            // On ignore les micro-sauts (bruit GPS) et les sauts impossibles (> 108 km/h)
            if (d < 3 || (secondes > 0 && d / secondes > 30)) return;
            gps.metres += d;
        }
        gps.dernier = pos;
        Carte.ajouterPoint(gps.trace, c.latitude, c.longitude);
        if (gps.carte) {
            gps.carte.ligne.setLatLngs(gps.trace);
            gps.carte.carte.setView([c.latitude, c.longitude], Math.max(gps.carte.carte.getZoom(), 16));
        }
        $("gps-statut").textContent = `Enregistrement… précision ${Math.round(c.accuracy)} m`;
    }

    function surErreurGps(err) {
        const messages = {
            1: "Tu as refusé l'accès à ta position. Autorise-la dans les réglages du navigateur.",
            2: "Position introuvable : va à découvert, loin des bâtiments.",
            3: "Le GPS met du temps à répondre…",
        };
        $("gps-erreur").textContent = messages[err.code] || err.message;
    }

    async function garderEcranAllume() {
        try { gps.verrou = await navigator.wakeLock?.request("screen"); } catch (e) { /* non supporté */ }
    }

    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && gps.actif) garderEcranAllume();
    });

    function boutonsGps(enCours) {
        $("gps-demarrer").hidden = enCours;
        $("gps-pause").hidden = !enCours;
        $("gps-terminer").hidden = !enCours;
        $("gps-type").disabled = enCours;
    }

    $("gps-demarrer").addEventListener("click", () => {
        if (!("geolocation" in navigator)) {
            $("gps-erreur").textContent = "Ton appareil ne permet pas la géolocalisation.";
            return;
        }
        $("gps-erreur").textContent = "";
        Object.assign(gps, { actif: true, debut: new Date(), tempsMs: 0, repriseA: Date.now(), metres: 0, dernier: null, trace: [] });
        traceEnAttente = null;
        $("gps-carte").hidden = false;
        if (!gps.carte) gps.carte = Carte.creer($("gps-carte"));
        gps.carte?.ligne.setLatLngs([]);
        setTimeout(() => gps.carte?.carte.invalidateSize(), 50);
        gps.suivi = navigator.geolocation.watchPosition(surPosition, surErreurGps,
            { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
        gps.minuteur = setInterval(afficherGps, 1000);
        garderEcranAllume();
        $("gps-statut").textContent = "Recherche du signal GPS…";
        $("gps-statut").classList.add("enregistre");
        boutonsGps(true);
    });

    $("gps-pause").addEventListener("click", () => {
        if (gps.actif) {
            gps.tempsMs += Date.now() - gps.repriseA;
            gps.actif = false;
            gps.dernier = null; // pas de distance comptée pendant la pause
            $("gps-pause").innerHTML = '<i class="fa-solid fa-play"></i> Reprendre';
            $("gps-statut").textContent = "En pause";
            $("gps-statut").classList.remove("enregistre");
        } else {
            gps.actif = true;
            gps.repriseA = Date.now();
            $("gps-statut").textContent = "Enregistrement…";
            $("gps-pause").innerHTML = '<i class="fa-solid fa-pause"></i> Pause';
            $("gps-statut").classList.add("enregistre");
        }
    });

    $("gps-terminer").addEventListener("click", () => {
        if (gps.actif) gps.tempsMs += Date.now() - gps.repriseA;
        gps.actif = false;
        navigator.geolocation.clearWatch(gps.suivi);
        clearInterval(gps.minuteur);
        gps.verrou?.release().catch(() => {});
        afficherGps();
        boutonsGps(false);
        $("gps-pause").innerHTML = '<i class="fa-solid fa-pause"></i> Pause';
        $("gps-statut").classList.remove("enregistre");

        // On pré-remplit le formulaire : la personne vérifie et choisit l'intensité
        form.type.value = $("gps-type").value;
        form.debut.value = versChampLocal(gps.debut);
        form.duree_min.value = Math.max(1, Math.round(gps.tempsMs / 60000));
        form.distance_km.value = (gps.metres / 1000).toFixed(2);
        form.source.value = "gps";
        traceEnAttente = gps.trace.length >= 2 ? [...gps.trace] : null;
        if (gps.carte && traceEnAttente) gps.carte.carte.fitBounds(gps.carte.ligne.getBounds(), { padding: [20, 20] });
        majChampsFormulaire();
        $("gps-statut").textContent = "Sortie terminée : vérifie les infos dans « Ajouter une activité » puis enregistre.";
        form.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    // Évite de perdre une sortie en cours en quittant la page
    window.addEventListener("beforeunload", e => {
        if (!$("gps-terminer").hidden) e.preventDefault();
    });

    // ---------- Historique ----------
    async function afficherHistorique() {
        const bornes = bornesPeriode(etat.periode, etat.reference);
        $("libelle-periode").textContent = libellePeriode(etat.periode, bornes);
        $("periode-suivante").disabled = bornes[1] > new Date();

        const activites = await chargerActivites(...bornes);
        $("chiffres-periode").innerHTML = blocChiffres(totaux(activites));
        afficherListe(activites);
        afficherGraphique(activites, bornes);
    }

    function afficherListe(activites) {
        const liste = $("liste-activites");
        if (!activites.length) {
            liste.innerHTML = '<li class="vide">Aucune activité sur cette période.</li>';
            return;
        }
        liste.innerHTML = activites.map(a => {
            const quand = new Date(a.debut).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
            const infos = [Format.duree(a.duree_min)];
            if (a.distance_km) infos.push(Format.km(a.distance_km));
            if (a.denivele_m) infos.push(`${Format.nombre(a.denivele_m)} m D+`);
            if (a.calories) infos.push(`${Format.nombre(a.calories)} kcal`);
            if (a.source === "gps") infos.push("GPS");
            return `
                <li class="${a.trace ? "avec-carte" : ""}">
                    <div class="icone-ronde"><i class="fa-solid ${Sante.activite(a.type).icone}"></i></div>
                    <div class="infos">
                        <strong>${esc(a.type)}</strong>
                        <span>${esc(quand)} · ${infos.map(esc).join(" · ")}</span>
                    </div>
                    ${a.trace ? `<button class="bouton-carte" data-carte="${a.id}" aria-expanded="false"><i class="fa-solid fa-map-location-dot"></i> Carte</button>` : ""}
                    <button class="supprimer" data-supprimer="${a.id}" aria-label="Supprimer cette activité"><i class="fa-solid fa-trash"></i></button>
                    ${a.trace ? `<div class="carte-historique" id="carte-${a.id}" hidden></div>` : ""}
                </li>`;
        }).join("");
        liste.querySelectorAll("[data-carte]").forEach(btn => btn.addEventListener("click", () => {
            const zone = $("carte-" + btn.dataset.carte);
            zone.hidden = !zone.hidden;
            btn.setAttribute("aria-expanded", String(!zone.hidden));
            if (!zone.hidden && !zone.dataset.prete) {
                const a = activites.find(x => x.id === Number(btn.dataset.carte));
                Carte.afficherTrace(zone, a.trace);
                zone.dataset.prete = "1";
            }
        }));
        liste.querySelectorAll("[data-supprimer]").forEach(btn => btn.addEventListener("click", async () => {
            if (!confirm("Supprimer cette activité ?")) return;
            await sb.from("activites").delete().eq("id", Number(btn.dataset.supprimer));
            await toutRafraichir();
        }));
    }

    function afficherGraphique(activites, [debut, fin]) {
        const zone = $("zone-graphique");
        if (etat.periode === "jour" || typeof Chart === "undefined") {
            zone.hidden = true;
            return;
        }
        zone.hidden = false;
        const jours = [];
        for (let d = debut; d < fin; d = ajouterJours(d, 1)) jours.push(d);
        const parJour = jours.map(j => totaux(activites.filter(a => debutJour(new Date(a.debut)).getTime() === j.getTime())));
        const avecCalories = parJour.some(t => t.calories > 0);

        const donnees = {
            labels: jours.map(j => etat.periode === "semaine"
                ? j.toLocaleDateString("fr-FR", { weekday: "short" })
                : String(j.getDate())),
            datasets: [{
                label: avecCalories ? "Calories dépensées (kcal)" : "Minutes d'activité",
                data: parJour.map(t => avecCalories ? t.calories : t.minutes),
                backgroundColor: "#4D9477",
                borderRadius: 6,
                maxBarThickness: 36,
            }],
        };
        if (etat.graphique) etat.graphique.destroy();
        etat.graphique = new Chart($("graphique"), {
            type: "bar",
            data: donnees,
            options: {
                maintainAspectRatio: false,
                plugins: { legend: { display: true, labels: { boxWidth: 12 } } },
                scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false } } },
            },
        });
    }

    $("onglets-periode").querySelectorAll(".onglet").forEach(btn => btn.addEventListener("click", () => {
        etat.periode = btn.dataset.periode;
        etat.reference = new Date();
        $("onglets-periode").querySelectorAll(".onglet").forEach(b => b.classList.toggle("actif", b === btn));
        afficherHistorique();
    }));

    function decaler(sens) {
        const r = etat.reference;
        etat.reference = etat.periode === "jour" ? ajouterJours(r, sens)
            : etat.periode === "semaine" ? ajouterJours(r, 7 * sens)
            : new Date(r.getFullYear(), r.getMonth() + sens, 1);
        afficherHistorique();
    }

    $("periode-precedente").addEventListener("click", () => decaler(-1));
    $("periode-suivante").addEventListener("click", () => decaler(1));

    // ---------- Démarrage ----------
    async function toutRafraichir() {
        await chargerJour();
        afficherEau();
        afficherJour();
        await afficherHistorique();
    }

    $("date-du-jour").textContent = (profil.prenom ? `Salut ${profil.prenom} ! ` : "")
        + new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    await chargerPoids();
    afficherAccordTrace();
    reinitialiserFormulaire();
    await toutRafraichir();
    Push.brancherCarte($("carte-push"));
})();
