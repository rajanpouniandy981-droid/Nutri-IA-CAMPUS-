// ==========================================
// CALCULS SANTÉ (IMC, eau, calories)
// ==========================================
// Même formule d'eau que backend/app/services/sante.py : si on modifie l'une,
// on modifie l'autre.
// Sources : OMS (IMC), EFSA 2010 (eau), ACSM (pertes à l'effort),
// Compendium of Physical Activities 2024 (valeurs MET).

window.Sante = (() => {
    const ML_PAR_KG = 33;
    const EAU_PAR_DEFAUT_ML = 2000;
    const EAU_PAR_HEURE_ML = { legere: 400, moderee: 600, intense: 800 };
    const BONUS_SAISON_CHAUDE_ML = 300;
    const MOIS_SAISON_CHAUDE = [10, 11, 0, 1, 2, 3]; // novembre à avril (0 = janvier)
    const COEF_INTENSITE = { legere: 0.8, moderee: 1, intense: 1.2 };

    // MET = dépense d'énergie par rapport au repos. distance : on peut saisir des km.
    const ACTIVITES = [
        { id: "Marche", icone: "fa-person-walking", met: 3.5, distance: true },
        { id: "Randonnée", icone: "fa-person-hiking", met: 6.0, distance: true, denivele: true },
        { id: "Trail", icone: "fa-mountain", met: 9.0, distance: true, denivele: true },
        { id: "Course à pied", icone: "fa-person-running", met: 9.8, distance: true },
        { id: "Vélo", icone: "fa-person-biking", met: 7.5, distance: true, denivele: true },
        { id: "VTT", icone: "fa-bicycle", met: 8.5, distance: true, denivele: true },
        { id: "Natation", icone: "fa-person-swimming", met: 7.0, distance: true },
        { id: "Surf", icone: "fa-water", met: 3.0 },
        { id: "Bodyboard", icone: "fa-water", met: 4.0 },
        { id: "Stand up paddle", icone: "fa-water", met: 6.0, distance: true },
        { id: "Kayak", icone: "fa-sailboat", met: 5.0, distance: true },
        { id: "Plongée / snorkeling", icone: "fa-fish", met: 5.0 },
        { id: "Canyoning", icone: "fa-mountain-sun", met: 6.0 },
        { id: "Escalade", icone: "fa-hands", met: 8.0 },
        { id: "Football", icone: "fa-futbol", met: 7.0 },
        { id: "Basket", icone: "fa-basketball", met: 6.5 },
        { id: "Volley", icone: "fa-volleyball", met: 4.0 },
        { id: "Handball", icone: "fa-hand", met: 8.0 },
        { id: "Tennis", icone: "fa-table-tennis-paddle-ball", met: 7.3 },
        { id: "Badminton", icone: "fa-table-tennis-paddle-ball", met: 5.5 },
        { id: "Musculation", icone: "fa-dumbbell", met: 5.0 },
        { id: "Boxe / sports de combat", icone: "fa-hand-fist", met: 7.8 },
        { id: "Danse (maloya, séga…)", icone: "fa-music", met: 5.0 },
        { id: "Yoga / étirements", icone: "fa-spa", met: 2.5 },
        { id: "Autre activité", icone: "fa-heart-pulse", met: 5.0, distance: true },
    ];

    function activite(id) {
        return ACTIVITES.find(a => a.id === id) || ACTIVITES[ACTIVITES.length - 1];
    }

    function imc(poidsKg, tailleCm) {
        if (!poidsKg || !tailleCm) return null;
        const m = tailleCm / 100;
        return Math.round((poidsKg / (m * m)) * 10) / 10;
    }

    // Catégories de l'OMS, affichées comme un simple repère statistique
    function repereImc(valeur) {
        if (valeur == null) return "";
        if (valeur < 18.5) return "en dessous de la plage de référence OMS (18,5 à 25)";
        if (valeur < 25) return "dans la plage de référence OMS (18,5 à 25)";
        return "au-dessus de la plage de référence OMS (18,5 à 25)";
    }

    function besoinEauMl(poidsKg, activites = [], date = new Date()) {
        const base = poidsKg
            ? Math.min(Math.max(poidsKg * ML_PAR_KG, 1500), 3500)
            : EAU_PAR_DEFAUT_ML;
        const effort = activites.reduce(
            (total, a) => total + (EAU_PAR_HEURE_ML[a.intensite] || 600) * a.duree_min / 60, 0);
        const chaleur = MOIS_SAISON_CHAUDE.includes(date.getMonth()) ? BONUS_SAISON_CHAUDE_ML : 0;
        return Math.round((base + effort + chaleur) / 50) * 50;
    }

    function eauApresEffortMl(intensite, dureeMin) {
        return Math.round((EAU_PAR_HEURE_ML[intensite] || 600) * dureeMin / 60 / 50) * 50;
    }

    // kcal = MET × poids (kg) × durée (h). Sans poids, on ne devine pas.
    function calories(typeId, poidsKg, dureeMin, intensite) {
        if (!poidsKg || !dureeMin) return null;
        const met = activite(typeId).met * (COEF_INTENSITE[intensite] || 1);
        return Math.round(met * poidsKg * dureeMin / 60);
    }

    function age(dateNaissance) {
        if (!dateNaissance) return null;
        const n = new Date(dateNaissance), auj = new Date();
        let a = auj.getFullYear() - n.getFullYear();
        if (auj < new Date(auj.getFullYear(), n.getMonth(), n.getDate())) a--;
        return a;
    }

    return { ACTIVITES, activite, imc, repereImc, besoinEauMl, eauApresEffortMl, calories, age };
})();

// Petits utilitaires d'affichage partagés
window.Format = {
    litres: ml => (ml / 1000).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " L",
    km: km => Number(km).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " km",
    duree: min => min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}` : `${min} min`,
    nombre: n => Number(n).toLocaleString("fr-FR"),
    // Échappe le texte saisi par l'utilisateur avant de l'insérer dans la page
    texte: s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
};
