// ==========================================
// EAU BUE : un seul module pour l'accueil et « Ma journée »
// ==========================================
// - Connecté·e : l'eau est enregistrée dans Supabase (table "eau").
// - Pas connecté·e (ou Supabase pas encore configuré) : elle est gardée sur
//   le téléphone (localStorage) et transférée dans le compte à la connexion.

window.Eau = (() => {
    const CLE_LOCALE = "nutri_ia_eau";
    const JOURS_GARDES = 31;

    function debutJour(d = new Date()) {
        return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }

    // ---------- Stockage local (toujours protégé : navigation privée, etc.) ----------
    function lireLocal() {
        try {
            const toutes = JSON.parse(localStorage.getItem(CLE_LOCALE) || "[]");
            const limite = Date.now() - JOURS_GARDES * 86400000;
            return Array.isArray(toutes) ? toutes.filter(e => new Date(e.bu_le).getTime() > limite) : [];
        } catch (e) {
            return [];
        }
    }

    function ecrireLocal(entrees) {
        try {
            localStorage.setItem(CLE_LOCALE, JSON.stringify(entrees));
        } catch (e) { /* stockage indisponible : l'appli continue sans mémoriser */ }
    }

    function duJour(entrees) {
        const debut = debutJour().getTime();
        return entrees
            .filter(e => new Date(e.bu_le).getTime() >= debut)
            .sort((a, b) => new Date(b.bu_le) - new Date(a.bu_le));
    }

    // ---------- Choix du stockage ----------
    async function utilisateur() {
        return window.Session ? Session.utilisateurConnecte() : null;
    }

    // Transfère l'eau notée hors connexion vers le compte (une seule fois).
    // Le verrou évite d'envoyer deux fois les mêmes verres si deux chargements se croisent.
    let synchroEnCours = null;
    function synchroniser() {
        synchroEnCours ??= transferer().finally(() => { synchroEnCours = null; });
        return synchroEnCours;
    }

    async function transferer() {
        const u = await utilisateur();
        const locales = lireLocal();
        if (!u || !locales.length) return;
        const { error } = await Session.sb.from("eau").insert(
            locales.map(e => ({ quantite_ml: e.quantite_ml, bu_le: e.bu_le })));
        if (!error) ecrireLocal([]);
    }

    async function aujourdhui() {
        const u = await utilisateur();
        if (!u) return duJour(lireLocal());
        await synchroniser();
        const debut = debutJour(), fin = new Date(debut.getTime() + 86400000);
        const { data, error } = await Session.sb.from("eau").select("*")
            .gte("bu_le", debut.toISOString()).lt("bu_le", fin.toISOString())
            .order("bu_le", { ascending: false });
        if (error) throw new Error("Impossible de charger ton eau : " + error.message);
        return data;
    }

    async function ajouter(quantiteMl) {
        const entree = { quantite_ml: quantiteMl, bu_le: new Date().toISOString() };
        const u = await utilisateur();
        if (!u) {
            const ligne = { id: "local-" + Date.now(), ...entree };
            ecrireLocal([...lireLocal(), ligne]);
            return ligne;
        }
        const { data, error } = await Session.sb.from("eau").insert(entree).select().single();
        if (error) throw new Error("Le verre n'a pas pu être enregistré : " + error.message);
        return data;
    }

    async function supprimer(entree) {
        if (String(entree.id).startsWith("local-")) {
            ecrireLocal(lireLocal().filter(e => e.id !== entree.id));
            return;
        }
        const { error } = await Session.sb.from("eau").delete().eq("id", entree.id);
        if (error) throw new Error("Impossible d'annuler : " + error.message);
    }

    // Objectif du jour : personnalisé si connecté·e (poids + activités du jour)
    async function objectifMl() {
        const u = await utilisateur();
        if (!u) return Sante.besoinEauMl(null, []);
        const debut = debutJour();
        const [profil, pesee, activites] = await Promise.all([
            Session.sb.from("profils").select("consentement_sante_at").eq("user_id", u.id).maybeSingle(),
            Session.sb.from("pesees").select("poids_kg").order("mesure_le", { ascending: false }).limit(1),
            Session.sb.from("activites").select("intensite,duree_min").gte("debut", debut.toISOString()),
        ]);
        const poids = profil.data?.consentement_sante_at && pesee.data?.[0] ? Number(pesee.data[0].poids_kg) : null;
        return Sante.besoinEauMl(poids, activites.data || []);
    }

    const total = entrees => entrees.reduce((t, e) => t + e.quantite_ml, 0);

    return { aujourdhui, ajouter, supprimer, objectifMl, total, synchroniser };
})();
