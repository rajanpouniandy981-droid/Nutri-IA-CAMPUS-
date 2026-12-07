// ==========================================
// ACCUEIL : panneau « Hydratation » (bouton Ajouter un verre)
// ==========================================
// Fichier séparé de app.js pour ne pas mélanger avec la logique du scan.

document.addEventListener("DOMContentLoaded", async () => {
    const panneau = document.querySelector(".hydration-panel");
    if (!panneau || !window.Eau) return;

    const VERRE_ML = 250;
    const MAX_VERRES_AFFICHES = 12;
    const BRAVO = "Objectif atteint, bravo ! 💧";
    const nombre = panneau.querySelector(".water-number strong");
    const objectif = panneau.querySelector(".water-number span");
    const jauge = panneau.querySelector(".water-progress-fill");
    const verres = panneau.querySelector(".water-glasses");
    const bouton = panneau.querySelector(".water-button");

    // Ligne d'info sous le bouton : annuler + messages
    const infos = document.createElement("p");
    infos.className = "water-infos";
    infos.innerHTML = `<button type="button" class="water-annuler" hidden>Annuler le dernier verre</button>
        <span class="water-message" role="status"></span>`;
    bouton.after(infos);
    const annuler = infos.querySelector(".water-annuler");
    const message = infos.querySelector(".water-message");

    let entrees = [];
    let objectifMl = 2000;

    function litres(ml) {
        return (ml / 1000).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    }

    function afficher() {
        const bu = Eau.total(entrees);
        nombre.textContent = litres(bu);
        objectif.textContent = `/ ${litres(objectifMl)} L`;
        jauge.style.width = Math.min(100, Math.round(bu / objectifMl * 100)) + "%";

        const nbVerres = Math.min(MAX_VERRES_AFFICHES, Math.ceil(objectifMl / VERRE_ML));
        const pleins = Math.min(nbVerres, Math.floor(bu / VERRE_ML));
        verres.innerHTML = Array.from({ length: nbVerres }, (_, i) =>
            `<div class="glass ${i < pleins ? "filled" : "empty"}"><i class="fa-solid fa-glass-water"></i></div>`).join("");
        verres.setAttribute("aria-label", `${pleins} verres sur ${nbVerres}`);

        annuler.hidden = entrees.length === 0;
        // On n'efface que le message de réussite, jamais une erreur
        if (bu >= objectifMl) message.textContent = BRAVO;
        else if (message.textContent === BRAVO) message.textContent = "";
    }

    async function charger() {
        try {
            [entrees, objectifMl] = await Promise.all([Eau.aujourdhui(), Eau.objectifMl()]);
        } catch (err) {
            message.textContent = err.message;
        }
        afficher();
    }

    bouton.addEventListener("click", async () => {
        bouton.disabled = true;
        message.textContent = "";
        try {
            entrees.unshift(await Eau.ajouter(VERRE_ML));
            afficher();
        } catch (err) {
            message.textContent = err.message;
        } finally {
            bouton.disabled = false;
        }
    });

    annuler.addEventListener("click", async () => {
        if (!entrees.length) return;
        message.textContent = "";
        try {
            await Eau.supprimer(entrees[0]);
            entrees.shift();
            afficher();
        } catch (err) {
            message.textContent = err.message;
        }
    });

    // Si la personne revient sur l'onglet (ou passe minuit), on recharge
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") charger();
    });

    await charger();
});
