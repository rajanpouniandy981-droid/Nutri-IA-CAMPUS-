// ==========================================
// ACCUEIL : « Vue d'ensemble », « Mon équilibre » et « Mes repas »
// ==========================================
// Tout vient des repas scannés (js/repas.js), de l'eau et des activités du compte.
// On choisit la période : aujourd'hui, 7 jours ou 30 jours. Rien n'est inventé :
// sans compte ou sans repas, les cartes restent à zéro avec une explication.
// On compare chaque période à des repères, jamais à d'autres personnes (regles/05).

document.addEventListener("DOMContentLoaded", () => {
    if (!window.Repas || !document.getElementById("bilan-nb-repas")) return;

    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const REPERES = { proteines: 90, glucides: 250, lipides: 70 };
    const ICONES = ["fa-mug-hot", "fa-bowl-food", "fa-apple-whole", "fa-utensils"];
    const FONDS = ["breakfast-visual", "lunch-visual", "snack-visual", "lunch-visual"];
    const NOMS = { proteines: "protéines", glucides: "glucides", lipides: "lipides" };
    const SOUS_TITRES = {
        1: "Voici où tu en es aujourd'hui.",
        7: "Ta semaine : les 7 derniers jours, aujourd'hui compris.",
        30: "Ton mois : les 30 derniers jours, aujourd'hui compris.",
    };
    let jours = 1;

    const jourDe = iso => new Date(iso).toLocaleDateString("sv-SE"); // AAAA-MM-JJ en heure locale
    const nombre = (v, dec = 0) => v.toLocaleString("fr-FR", { maximumFractionDigits: dec });

    function jauge(id, valeur, repere) {
        $(id).textContent = nombre(valeur);
        $(id).closest(".stat-card").querySelector(".progress-fill").style.width = Math.min(100, Math.round(valeur / repere * 100)) + "%";
    }

    // Regroupe les repas par jour : [{ jour, repas: [...] }]
    function parJour(repas) {
        const map = new Map();
        repas.forEach(r => {
            const j = jourDe(r.mange_le);
            if (!map.has(j)) map.set(j, []);
            map.get(j).push(r);
        });
        return [...map.values()];
    }

    function afficherBilan(repas) {
        const jourParJour = parJour(repas);
        const nbJours = jourParJour.length;           // jours avec au moins un repas scanné
        const bilans = jourParJour.map(Repas.bilan);
        const total = Repas.bilan(repas);
        const moyenne = cle => nbJours ? bilans.reduce((t, b) => t + b[cle], 0) / nbJours : 0;

        // Carte 1 : nombre de repas
        $("bilan-nb-repas").textContent = total.nb;
        const carte1 = $("bilan-nb-repas").closest(".stat-card");
        if (jours === 1) {
            $("bilan-familles-label").textContent = "Familles d'aliments";
            $("bilan-familles").textContent = `${total.nbFamilles} / 5`;
            carte1.querySelector(".progress-fill").style.width = (total.nbFamilles / 5 * 100) + "%";
        } else {
            $("bilan-familles-label").textContent = "Jours avec un repas scanné";
            $("bilan-familles").textContent = `${nbJours} / ${jours}`;
            carte1.querySelector(".progress-fill").style.width = (nbJours / jours * 100) + "%";
        }

        // Cartes 2 à 4 : total du jour, ou moyenne par jour suivi sur la période
        ["proteines", "glucides", "lipides"].forEach(cle => {
            const id = "bilan-" + cle;
            $(id).closest(".stat-card").querySelector(".stat-label").textContent = jours === 1
                ? `Apport en ${NOMS[cle]} (estimé)`
                : `Moyenne de ${NOMS[cle]} par jour (estimée)`;
            jauge(id, jours === 1 ? total[cle] : moyenne(cle), REPERES[cle]);
        });

        // Anneau : familles du jour, ou nombre moyen de familles par jour suivi
        const familles = jours === 1 ? total.nbFamilles : moyenne("nbFamilles");
        const angle = familles / 5 * 360;
        $("anneau-familles").style.background =
            `conic-gradient(var(--jade-dark) 0deg ${angle}deg, #E9EEE6 ${angle}deg 360deg)`;
        $("bilan-anneau").textContent = nombre(familles, 1);
        $("anneau-familles").querySelector("small").textContent = jours === 1 ? "sur 5 aujourd'hui" : "sur 5 par jour, en moyenne";
        $("anneau-familles").querySelector(".ring-inner span").textContent = "FAMILLES";

        Repas.FAMILLES.forEach(f => {
            const ligne = document.querySelector(`.detail-line[data-famille="${f.id}"]`);
            const joursAvec = bilans.filter(b => b.familles.find(x => x.id === f.id).presente).length;
            const presente = jours === 1 ? total.familles.find(x => x.id === f.id).presente : joursAvec > 0;
            ligne.querySelector(".detail-dot").className = `detail-dot ${presente ? "consumed-dot" : "remaining-dot"}`;
            ligne.querySelector("strong").textContent = jours === 1
                ? (presente ? "Au menu ✓" : "Pas encore")
                : `${joursAvec} jour${joursAvec > 1 ? "s" : ""} sur ${nbJours || 0}`;
        });

        // Conseil : on propose d'ajouter, jamais de retirer (regles/05)
        let conseil;
        if (!total.nb) {
            conseil = jours === 1
                ? "Scanne ton prochain repas pour voir quelles familles d'aliments tu as déjà eues aujourd'hui."
                : "Aucun repas scanné sur cette période : scanne tes repas pour voir ton équilibre se dessiner.";
        } else if (jours === 1) {
            const manquante = total.familles.find(f => !f.presente);
            conseil = manquante
                ? `Pas encore de ${manquante.nom.toLowerCase()} aujourd'hui : pourquoi pas ${manquante.idee} ?`
                : "Les cinq familles d'aliments sont au rendez-vous aujourd'hui, bel équilibre !";
        } else {
            const plusRare = Repas.FAMILLES
                .map(f => ({ ...f, n: bilans.filter(b => b.familles.find(x => x.id === f.id).presente).length }))
                .sort((a, b) => a.n - b.n)[0];
            conseil = plusRare.n < nbJours
                ? `Sur cette période, les ${plusRare.nom.toLowerCase()} sont la famille la plus rare : pourquoi pas ${plusRare.idee} ?`
                : "Toutes les familles d'aliments étaient là chaque jour suivi : bel équilibre !";
        }
        $("bilan-conseil").textContent = conseil;
    }

    function afficherRepas(repas) {
        const liste = $("liste-repas");
        if (!repas.length) {
            liste.innerHTML = `<p class="repas-vide">${jours === 1 ? "Aucun repas scanné aujourd'hui." : "Aucun repas scanné sur cette période."}</p>`;
            return;
        }
        // Aujourd'hui : tous les repas dans l'ordre ; période : les 6 plus récents
        const affiches = jours === 1 ? repas : repas.slice(-6).reverse();
        liste.innerHTML = affiches.map((r, i) => {
            const d = new Date(r.mange_le);
            const heure = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
            const quand = jours === 1 ? heure : `${d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })} · ${heure}`;
            const n = Math.min(i, ICONES.length - 1);
            // Seuls les repas du jour peuvent être supprimés
            const duJour = jourDe(r.mange_le) === jourDe(new Date().toISOString());
            return `${i ? '<div class="meal-divider"></div>' : ""}
                <div class="meal-item">
                    <div class="meal-visual ${FONDS[n]}"><i class="fa-solid ${ICONES[n]}"></i></div>
                    <div class="meal-info">
                        <span class="meal-time">${esc(quand.toUpperCase())}</span>
                        <strong>${esc(r.titre)}</strong>
                        <span class="meal-aliments">${esc((r.aliments || []).join(", "))}</span>
                        ${r.verdict ? `<span class="meal-verdict">${esc(r.verdict)}</span>` : ""}
                    </div>
                    ${duJour ? `<button type="button" class="meal-supprimer" data-supprimer-repas="${esc(r.id)}"
                        aria-label="Supprimer le repas « ${esc(r.titre)} »" title="Supprimer ce repas">
                        <i class="fa-solid fa-trash-can"></i></button>` : ""}
                </div>`;
        }).join("") + (jours > 1 && repas.length > 6 ? `<p class="repas-vide">… et ${repas.length - 6} autres repas sur la période.</p>` : "");
    }

    // Suppression d'un repas du jour : 1er clic = « Supprimer ? », 2e clic = supprimé
    $("liste-repas").addEventListener("click", async e => {
        const bouton = e.target.closest("[data-supprimer-repas]");
        if (!bouton) return;
        if (!bouton.classList.contains("confirmer")) {
            bouton.classList.add("confirmer");
            bouton.innerHTML = '<i class="fa-solid fa-trash-can"></i> Supprimer ?';
            clearTimeout(bouton._minuteur);
            bouton._minuteur = setTimeout(() => {
                bouton.classList.remove("confirmer");
                bouton.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
            }, 4000);
            return;
        }
        clearTimeout(bouton._minuteur);
        bouton.disabled = true;
        try {
            await Repas.supprimer(bouton.dataset.supprimerRepas);
            await charger();
        } catch (err) {
            bouton.disabled = false;
            $("bilan-info").textContent = "Le repas n'a pas pu être supprimé : " + err.message;
        }
    });

    // Eau et activité sur la période (connecté·e seulement)
    async function afficherHabitudes() {
        const zone = $("bilan-habitudes");
        if (jours === 1 || !window.Session?.sb) { zone.hidden = true; return; }
        const debut = Repas.debutPeriode(jours).toISOString();
        const [eau, act] = await Promise.all([
            Session.sb.from("eau").select("quantite_ml,bu_le").gte("bu_le", debut),
            Session.sb.from("activites").select("duree_min,debut").gte("debut", debut),
        ]);
        if (eau.error || act.error) { zone.hidden = true; return; }
        const joursEau = new Set(eau.data.map(e => jourDe(e.bu_le))).size;
        const totalEau = eau.data.reduce((t, e) => t + e.quantite_ml, 0);
        const minutes = act.data.reduce((t, a) => t + a.duree_min, 0);
        const duree = minutes >= 60 ? `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}` : `${minutes} min`;
        zone.innerHTML = `
            <div><i class="fa-solid fa-glass-water"></i><span>Eau par jour suivi</span>
                <strong>${joursEau ? nombre(totalEau / joursEau / 1000, 1) + " L" : "—"}</strong></div>
            <div><i class="fa-solid fa-calendar-check"></i><span>Jours où l'eau est notée</span>
                <strong>${joursEau} / ${jours}</strong></div>
            <div><i class="fa-solid fa-person-running"></i><span>Temps d'activité</span>
                <strong>${minutes ? duree : "—"}</strong></div>
            <div><i class="fa-solid fa-medal"></i><span>Activités</span>
                <strong>${act.data.length}</strong></div>`;
        zone.hidden = false;
    }

    async function charger() {
        const info = $("bilan-info");
        $("bilan-sous-titre").textContent = SOUS_TITRES[jours];
        $("bilan-periode-label").textContent = { 1: "Aujourd'hui", 7: "7 jours", 30: "30 jours" }[jours];
        const resultat = await Repas.periode(jours);
        if (resultat.etat === "ok") {
            afficherBilan(resultat.repas);
            afficherRepas(resultat.repas);
            info.textContent = resultat.repas.length
                ? "Valeurs estimées par l'IA à partir de tes photos : ce sont des repères, pas des mesures."
                : "";
            if (!resultat.aJour) {
                info.insertAdjacentHTML("beforeend", ` Le texte du consentement a changé (Boussole LIANA) :
                    <a href="profil.html">relis-le dans Mon profil</a>.`);
            }
            afficherHabitudes().catch(() => { $("bilan-habitudes").hidden = true; });
            return;
        }
        afficherBilan([]);
        afficherRepas([]);
        $("bilan-habitudes").hidden = true;
        info.innerHTML = {
            non_connecte: `<a href="profil.html">Connecte-toi</a> pour garder tes repas scannés et voir ton bilan.`,
            consentement: `Pour garder tes repas, accepte la nouvelle version du consentement dans <a href="profil.html">Mon profil</a>.`,
        }[resultat.etat] || esc("Bilan indisponible : " + (resultat.message || "erreur inconnue"));
    }

    document.querySelectorAll(".choix-periode [data-periode]").forEach(bouton => bouton.addEventListener("click", () => {
        jours = Number(bouton.dataset.periode);
        document.querySelectorAll(".choix-periode [data-periode]").forEach(b => {
            b.classList.toggle("actif", b === bouton);
            b.setAttribute("aria-selected", String(b === bouton));
        });
        charger();
    }));
    window.addEventListener("repas-ajoute", charger);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") charger();
    });
    charger();
});
