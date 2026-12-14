// ==========================================
// REPAS SCANNÉS : enregistrement et bilan de la journée
// ==========================================
// - Seul le résultat de l'analyse est gardé (table "repas"), jamais la photo.
// - Il faut être connecté·e et avoir accepté la version actuelle du consentement.
// - Les valeurs sont des estimations de l'IA : on parle d'équilibre, pas de compter.

window.Repas = (() => {
    const FAMILLES = [
        { id: "legumes", nom: "Légumes", idee: "quelques crudités ou un légume au prochain repas" },
        { id: "fruits", nom: "Fruits", idee: "un fruit au goûter, une banane ou une mangue par exemple" },
        { id: "feculents", nom: "Féculents", idee: "du riz, du pain ou des pâtes pour tenir jusqu'au soir" },
        { id: "proteines", nom: "Protéines", idee: "des œufs, des lentilles, du poulet ou du poisson" },
        { id: "laitiers", nom: "Produits laitiers", idee: "un yaourt ou un morceau de fromage" },
    ];

    const entier = v => (Number.isFinite(Number(v)) && v !== null && v !== "") ? Math.max(0, Math.round(Number(v))) : null;
    const texte = (v, max) => String(v ?? "").trim().slice(0, max);

    // Version du consentement qui a ajouté les repas scannés : un accord à partir de celle-ci les couvre.
    // (Une nouvelle version pour autre chose, comme la boussole, ne doit pas cacher les repas.)
    const VERSION_REPAS = "2026-12-13";

    // Connecté·e avec un consentement qui couvre les repas ? Renvoie l'utilisateur, ou un état expliquant pourquoi non.
    async function compte() {
        if (!window.Session?.configuree) return { etat: "non_connecte" };
        const utilisateur = await Session.utilisateurConnecte();
        if (!utilisateur) return { etat: "non_connecte" };
        const { data: profil, error } = await Session.sb.from("profils")
            .select("consentement_version").eq("user_id", utilisateur.id).maybeSingle();
        if (error) return { etat: "erreur", message: error.message };
        if (!profil || !(profil.consentement_version >= VERSION_REPAS)) return { etat: "consentement" };
        // Accord valable pour les repas, mais une version plus récente attend : on le signale sans rien bloquer
        const aJour = profil.consentement_version === NUTRI_CONFIG.VERSION_CONSENTEMENT;
        return { etat: "ok", utilisateur, aJour };
    }

    function ligne(analyse) {
        const groupes = Object.fromEntries(FAMILLES.map(f => [f.id, Boolean(analyse.food_groups?.[f.id])]));
        return {
            titre: texte(analyse.meal_title, 120) || "Repas",
            aliments: (analyse.foods_detected || []).map(a => texte(a, 60)).filter(Boolean).slice(0, 20),
            groupes,
            calories: entier(analyse.estimated_calories),
            proteines: entier(analyse.estimated_proteins),
            glucides: entier(analyse.estimated_carbs),
            lipides: entier(analyse.estimated_fats),
            verdict: texte(analyse.quick_verdict, 120) || null,
            message: texte(analyse.mascot_message, 600) || null,
        };
    }

    async function enregistrer(analyse) {
        const c = await compte();
        if (c.etat !== "ok") return c;
        const { data, error } = await Session.sb.from("repas").insert(ligne(analyse)).select("id").single();
        if (error) return { etat: "erreur", message: error.message };
        window.dispatchEvent(new CustomEvent("repas-ajoute"));
        return { etat: "enregistre", id: data?.id };
    }

    // L'étudiant·e a corrigé l'IA : sa version remplace l'analyse (règle 04 : elle fait foi)
    async function corriger(id, analyse) {
        const { error } = await Session.sb.from("repas").update(ligne(analyse)).eq("id", id);
        if (error) return { etat: "erreur", message: error.message };
        window.dispatchEvent(new CustomEvent("repas-ajoute"));
        return { etat: "corrige" };
    }

    // Début de la période : minuit, il y a (jours - 1) jours (1 = aujourd'hui seulement)
    function debutPeriode(jours) {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - (jours - 1));
        return d;
    }

    // Repas de la période (heure locale), du plus ancien au plus récent
    async function periode(jours = 1) {
        const c = await compte();
        if (c.etat !== "ok") return c;
        const { data, error } = await Session.sb.from("repas").select("*")
            .gte("mange_le", debutPeriode(jours).toISOString()).order("mange_le", { ascending: true });
        if (error) return { etat: "erreur", message: error.message };
        return { etat: "ok", repas: data, aJour: c.aJour };
    }
    const aujourdhui = () => periode(1);

    async function supprimer(id) {
        const { error } = await Session.sb.from("repas").delete().eq("id", id);
        if (error) throw new Error(error.message);
    }

    function bilan(repas) {
        const somme = cle => repas.reduce((t, r) => t + (r[cle] || 0), 0);
        const presentes = FAMILLES.filter(f => repas.some(r => r.groupes?.[f.id]));
        return {
            nb: repas.length,
            proteines: somme("proteines"),
            glucides: somme("glucides"),
            lipides: somme("lipides"),
            familles: FAMILLES.map(f => ({ ...f, presente: presentes.includes(f) })),
            nbFamilles: presentes.length,
        };
    }

    return { FAMILLES, enregistrer, corriger, aujourdhui, periode, debutPeriode, supprimer, bilan };
})();
