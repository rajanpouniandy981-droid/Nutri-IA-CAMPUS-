// ==========================================
// PAGE « MA NUTRITION » (design de Sania) : remplie avec les vraies données du compte
// ==========================================
// - Repas scannés (js/repas.js) : familles d'aliments, nutriments estimés, évolution sur 7 ou 30 jours
// - Eau (js/eau.js) : même verre que l'accueil et « Ma journée »
// Règle de l'équipe (regles/05) : pas d'objectif de calories ni de « kcal restantes ».
// On montre l'équilibre (familles d'aliments) ; les chiffres sont des estimations et des repères.

document.addEventListener("DOMContentLoaded", () => {
    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const nombre = (v, dec = 0) => Number(v).toLocaleString("fr-FR", { maximumFractionDigits: dec });
    const jourDe = iso => new Date(iso).toLocaleDateString("sv-SE"); // AAAA-MM-JJ en heure locale
    const REPERES = { proteines: 90, glucides: 250, lipides: 70 };
    const VERRE_ML = 250;

    let graphiqueDonut = null, graphiqueJours = null;
    let repas30 = [];

    $("today-date").textContent = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

    // ---------- Bilan du jour ----------
    function afficherJour(repasJour) {
        const b = Repas.bilan(repasJour);
        const pct = Math.round(b.nbFamilles / 5 * 100);
        $("nb-repas").textContent = b.nb;
        $("nb-familles").textContent = `${b.nbFamilles} / 5`;
        $("familles-barre").style.width = pct + "%";
        $("anneau-pourcent").innerHTML = `${pct}<span>%</span>`;
        $("anneau-equilibre").style.background =
            `conic-gradient(#E8A66A 0% ${pct}%, rgba(255,255,255,0.13) ${pct}% 100%)`;
        const presentes = b.familles.filter(f => f.presente).map(f => f.nom.toLowerCase());
        $("familles-liste").textContent = presentes.length ? "Au menu : " + presentes.join(", ") : "Aucune famille pour l'instant";
        const kcal = repasJour.reduce((t, r) => t + (r.calories || 0), 0);
        $("kcal-estimees").textContent = kcal ? `≈ ${nombre(kcal)} kcal estimées` : "—";

        // Nutriments : total du jour comparé à un repère (pas un objectif)
        ["proteines", "glucides", "lipides"].forEach(cle => {
            $("val-" + cle).textContent = nombre(b[cle]);
            $("barre-" + cle).style.width = Math.min(100, Math.round(b[cle] / REPERES[cle] * 100)) + "%";
        });
        const vegetal = repasJour.filter(r => r.groupes?.legumes || r.groupes?.fruits).length;
        $("val-vegetal").textContent = vegetal;
        $("barre-vegetal").style.width = (b.nb ? Math.round(vegetal / b.nb * 100) : 0) + "%";

        // Répartition de l'énergie : protéines et glucides 4 kcal/g, lipides 9 kcal/g
        const energie = { proteines: b.proteines * 4, glucides: b.glucides * 4, lipides: b.lipides * 9 };
        const total = energie.proteines + energie.glucides + energie.lipides;
        ["proteines", "glucides", "lipides"].forEach(cle => {
            $("part-" + cle).textContent = total ? Math.round(energie[cle] / total * 100) + " %" : "—";
        });
        $("donut-centre").textContent = kcal ? nombre(kcal) : "—";
        if (typeof Chart !== "undefined") {
            graphiqueDonut?.destroy();
            graphiqueDonut = new Chart($("macroChart"), {
                type: "doughnut",
                data: {
                    labels: ["Protéines", "Glucides", "Lipides"],
                    datasets: [{
                        data: total ? [energie.proteines, energie.glucides, energie.lipides].map(v => Math.round(v / total * 100)) : [1],
                        backgroundColor: total ? ["#A58BC4", "#E8B75D", "#DE8F82"] : ["#EEF0E9"],
                        borderWidth: 0, hoverOffset: total ? 7 : 0, spacing: total ? 4 : 0, borderRadius: 5,
                    }],
                },
                options: {
                    responsive: true, maintainAspectRatio: false, cutout: "76%",
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            enabled: Boolean(total), backgroundColor: "#173F32", padding: 12, cornerRadius: 9,
                            callbacks: { label: c => ` ${c.label} : ${c.raw} %` },
                        },
                    },
                },
            });
        }

        // Conseil : on propose d'ajouter, jamais de retirer (regles/05)
        const manquante = b.familles.find(f => !f.presente);
        if (!b.nb) {
            $("conseil-titre").textContent = "Un équilibre qui se construit petit à petit.";
            $("conseil-texte").textContent = "Scanne ton prochain repas pour voir quelles familles d'aliments tu as déjà eues aujourd'hui.";
        } else if (manquante) {
            $("conseil-titre").textContent = `Et si tu ajoutais des ${manquante.nom.toLowerCase()} ?`;
            $("conseil-texte").textContent = `Pas encore de ${manquante.nom.toLowerCase()} aujourd'hui : pourquoi pas ${manquante.idee} ?`;
        } else {
            $("conseil-titre").textContent = "Les cinq familles sont au rendez-vous !";
            $("conseil-texte").textContent = "Légumes, fruits, féculents, protéines et produits laitiers : bel équilibre aujourd'hui.";
        }

        $("resume-repas").textContent = b.nb;
        $("resume-familles").textContent = `${b.nbFamilles} / 5`;
    }

    // ---------- Évolution sur 7 ou 30 jours : nombre de familles par jour ----------
    function afficherEvolution(jours) {
        const debut = Repas.debutPeriode(jours);
        const parJour = new Map();
        for (let i = 0; i < jours; i++) {
            const d = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + i);
            parJour.set(d.toLocaleDateString("sv-SE"), { date: d, repas: [] });
        }
        repas30.forEach(r => parJour.get(jourDe(r.mange_le))?.repas.push(r));
        const lignes = [...parJour.values()];
        const valeurs = lignes.map(l => l.repas.length ? Repas.bilan(l.repas).nbFamilles : null);
        const suivis = valeurs.filter(v => v !== null);
        $("moyenne-periode").textContent = suivis.length
            ? `Moyenne : ${nombre(suivis.reduce((t, v) => t + v, 0) / suivis.length, 1)} / 5 (${suivis.length} jour${suivis.length > 1 ? "s" : ""} suivi${suivis.length > 1 ? "s" : ""})`
            : "Moyenne : —";
        if (typeof Chart === "undefined") return;
        graphiqueJours?.destroy();
        graphiqueJours = new Chart($("weeklyChart"), {
            type: "line",
            data: {
                labels: lignes.map(l => jours === 7
                    ? l.date.toLocaleDateString("fr-FR", { weekday: "short" })
                    : l.date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })),
                datasets: [{
                    label: "Familles d'aliments",
                    data: valeurs,
                    spanGaps: true,
                    borderColor: "#4D9477",
                    backgroundColor: "rgba(77,148,119,0.12)",
                    borderWidth: 3, fill: true, tension: 0.4,
                    pointRadius: jours === 7 ? 4 : 2, pointHoverRadius: 6,
                    pointBackgroundColor: "#FFFFFF", pointBorderColor: "#4D9477", pointBorderWidth: 2,
                }],
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: { backgroundColor: "#173F32", padding: 11, callbacks: { label: c => ` ${c.raw} famille${c.raw > 1 ? "s" : ""} sur 5` } },
                },
                scales: {
                    x: { grid: { display: false }, border: { display: false },
                         ticks: { color: "#879187", font: { family: "DM Sans", size: 10 }, maxTicksLimit: jours === 7 ? 7 : 8 } },
                    y: { min: 0, max: 5, border: { display: false }, grid: { color: "#EEF0E9" },
                         ticks: { stepSize: 1, color: "#879187", font: { family: "DM Sans", size: 9 } } },
                },
            },
        });
    }

    // ---------- Activité du jour ----------
    async function afficherActivite() {
        if (!window.Session?.configuree || !(await Session.utilisateurConnecte())) return;
        const minuit = new Date(); minuit.setHours(0, 0, 0, 0);
        const { data, error } = await Session.sb.from("activites").select("duree_min").gte("debut", minuit.toISOString());
        if (error) return;
        const minutes = data.reduce((t, a) => t + a.duree_min, 0);
        $("resume-activite").textContent = minutes
            ? (minutes >= 60 ? `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}` : `${minutes} min`)
            : "Pas encore";
    }

    async function chargerRepas() {
        const info = $("nutrition-info");
        const r = await Repas.periode(30);
        if (r.etat !== "ok") {
            repas30 = [];
            info.innerHTML = {
                non_connecte: `<a href="profil.html">Connecte-toi</a> pour voir ta nutrition à partir de tes repas scannés.`,
                consentement: `Pour voir tes repas, accepte le consentement dans <a href="profil.html">Mon profil</a>.`,
            }[r.etat] || esc("Nutrition indisponible : " + (r.message || "erreur inconnue"));
        } else {
            repas30 = r.repas;
            info.textContent = repas30.length
                ? "Valeurs estimées par l'IA à partir de tes photos : ce sont des repères, pas des mesures."
                : "Aucun repas scanné ces 30 derniers jours : scanne ton prochain plateau pour remplir cette page.";
        }
        const aujourdhui = jourDe(new Date());
        afficherJour(repas30.filter(x => jourDe(x.mange_le) === aujourdhui));
        afficherEvolution(Number($("chart-period").value));
    }

    // ---------- Eau (même module que l'accueil) ----------
    let entreesEau = [], objectifEau = 2000;
    const litres = ml => (ml / 1000).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 2 });

    function afficherEau() {
        const bu = Eau.total(entreesEau);
        const pct = Math.min(100, Math.round(bu / objectifEau * 100));
        $("water-count").innerHTML = `${litres(bu)} <small>L</small>`;
        $("water-goal").textContent = `sur ${litres(objectifEau)} L conseillés`;
        $("water-progress-fill").style.width = pct + "%";
        document.querySelector(".water-fill").style.height = pct + "%";
        $("water-percentage").textContent = `${pct} % de ton objectif`;
        $("remove-water").disabled = !entreesEau.length;
    }

    async function chargerEau() {
        try {
            [entreesEau, objectifEau] = await Promise.all([Eau.aujourdhui(), Eau.objectifMl()]);
        } catch (err) {
            $("water-percentage").textContent = err.message;
        }
        afficherEau();
    }

    $("add-water").addEventListener("click", async () => {
        $("add-water").disabled = true;
        try {
            entreesEau.unshift(await Eau.ajouter(VERRE_ML));
            afficherEau();
        } catch (err) {
            $("water-percentage").textContent = err.message;
        } finally {
            $("add-water").disabled = false;
        }
    });

    $("remove-water").addEventListener("click", async () => {
        if (!entreesEau.length) return;
        try {
            await Eau.supprimer(entreesEau[0]);
            entreesEau.shift();
            afficherEau();
        } catch (err) {
            $("water-percentage").textContent = err.message;
        }
    });

    $("chart-period").addEventListener("change", () => afficherEvolution(Number($("chart-period").value)));

    function toutCharger() {
        chargerRepas().catch(err => { $("nutrition-info").textContent = "Nutrition indisponible : " + err.message; });
        chargerEau();
        afficherActivite().catch(() => {});
    }
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") toutCharger();
    });
    toutCharger();
});
