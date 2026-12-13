// ==========================================
// ACCUEIL : « Vue d'ensemble », « Mon équilibre » et « Mes repas »
// ==========================================
// Tout vient des repas scannés aujourd'hui (js/repas.js). Rien n'est inventé :
// sans compte ou sans repas, les cartes restent à zéro avec une explication.

document.addEventListener("DOMContentLoaded", () => {
    if (!window.Repas || !document.getElementById("bilan-nb-repas")) return;

    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const REPERES = { proteines: 90, glucides: 250, lipides: 70 };
    const ICONES = ["fa-mug-hot", "fa-bowl-food", "fa-apple-whole", "fa-utensils"];
    const FONDS = ["breakfast-visual", "lunch-visual", "snack-visual", "lunch-visual"];

    function jauge(idNombre, valeur, repere) {
        const carte = $(idNombre).closest(".stat-card");
        $(idNombre).textContent = valeur.toLocaleString("fr-FR");
        carte.querySelector(".progress-fill").style.width = Math.min(100, Math.round(valeur / repere * 100)) + "%";
    }

    function afficherBilan(b) {
        $("bilan-nb-repas").textContent = b.nb;
        $("bilan-familles").textContent = `${b.nbFamilles} / 5`;
        $("bilan-nb-repas").closest(".stat-card").querySelector(".progress-fill").style.width = (b.nbFamilles / 5 * 100) + "%";
        jauge("bilan-proteines", b.proteines, REPERES.proteines);
        jauge("bilan-glucides", b.glucides, REPERES.glucides);
        jauge("bilan-lipides", b.lipides, REPERES.lipides);

        // Anneau : une part par famille présente
        const angle = b.nbFamilles / 5 * 360;
        $("anneau-familles").style.background =
            `conic-gradient(var(--jade-dark) 0deg ${angle}deg, #E9EEE6 ${angle}deg 360deg)`;
        $("bilan-anneau").textContent = b.nbFamilles;
        b.familles.forEach(f => {
            const ligne = document.querySelector(`.detail-line[data-famille="${f.id}"]`);
            ligne.querySelector(".detail-dot").className = `detail-dot ${f.presente ? "consumed-dot" : "remaining-dot"}`;
            ligne.querySelector("strong").textContent = f.presente ? "Au menu ✓" : "Pas encore";
        });

        // Conseil : on propose d'ajouter, jamais de retirer (regles/05)
        const manquante = b.familles.find(f => !f.presente);
        $("bilan-conseil").textContent = b.nb === 0
            ? "Scanne ton prochain repas pour voir quelles familles d'aliments tu as déjà eues aujourd'hui."
            : manquante
                ? `Pas encore de ${manquante.nom.toLowerCase()} aujourd'hui : pourquoi pas ${manquante.idee} ?`
                : "Les cinq familles d'aliments sont au rendez-vous aujourd'hui, bel équilibre !";
    }

    function afficherRepas(repas) {
        const liste = $("liste-repas");
        if (!repas.length) {
            liste.innerHTML = `<p class="repas-vide">Aucun repas scanné aujourd'hui.</p>`;
            return;
        }
        liste.innerHTML = repas.map((r, i) => {
            const heure = new Date(r.mange_le).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
            const n = Math.min(i, ICONES.length - 1);
            return `${i ? '<div class="meal-divider"></div>' : ""}
                <div class="meal-item">
                    <div class="meal-visual ${FONDS[n]}"><i class="fa-solid ${ICONES[n]}"></i></div>
                    <div class="meal-info">
                        <span class="meal-time">${heure} · REPAS SCANNÉ</span>
                        <strong>${esc(r.titre)}</strong>
                        <span class="meal-aliments">${esc((r.aliments || []).join(", "))}</span>
                        ${r.verdict ? `<span class="meal-verdict">${esc(r.verdict)}</span>` : ""}
                    </div>
                </div>`;
        }).join("");
    }

    async function charger() {
        const info = $("bilan-info");
        const resultat = await Repas.aujourdhui();
        const vide = Repas.bilan([]);
        if (resultat.etat === "ok") {
            afficherBilan(Repas.bilan(resultat.repas));
            afficherRepas(resultat.repas);
            info.textContent = resultat.repas.length
                ? "Valeurs estimées par l'IA à partir de tes photos : ce sont des repères, pas des mesures."
                : "";
            return;
        }
        afficherBilan(vide);
        afficherRepas([]);
        info.innerHTML = {
            non_connecte: `<a href="profil.html">Connecte-toi</a> pour garder tes repas scannés et voir ton bilan du jour.`,
            consentement: `Pour garder tes repas, accepte la nouvelle version du consentement dans <a href="profil.html">Mon profil</a>.`,
        }[resultat.etat] || esc("Bilan indisponible : " + (resultat.message || "erreur inconnue"));
    }

    window.addEventListener("repas-ajoute", charger);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") charger();
    });
    charger();
});
