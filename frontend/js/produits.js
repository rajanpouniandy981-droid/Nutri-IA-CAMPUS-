// ==========================================
// PRODUITS : photos d'emballage (Open Food Facts) et petits utilitaires
// ==========================================
// Open Food Facts est une base de données libre (licence ODbL, photos CC BY-SA).
// La photo est indicative : la marque vendue en magasin peut être différente.

window.Produits = (() => {
    const CLE_CACHE = "nutri_ia_photos_produits";
    const RANGEMENTS = {
        placard: { nom: "Placard", icone: "fa-box-archive" },
        frigo: { nom: "Frigo", icone: "fa-snowflake" },
        congelateur: { nom: "Congélateur", icone: "fa-icicles" },
    };

    function lireCache() {
        try { return JSON.parse(localStorage.getItem(CLE_CACHE) || "{}"); } catch (e) { return {}; }
    }

    // Renvoie l'URL d'une photo d'emballage, ou null si rien n'est trouvé
    async function photo(recherche) {
        const cle = recherche.trim().toLowerCase();
        const cache = lireCache();
        if (cle in cache) return cache[cle];
        let url = null;
        try {
            const reponse = await fetch("https://search.openfoodfacts.org/search?" + new URLSearchParams({
                q: cle, page_size: "8", fields: "product_name,image_front_small_url",
            }));
            if (reponse.ok) {
                const { hits = [] } = await reponse.json();
                url = hits.find(h => h.image_front_small_url)?.image_front_small_url || null;
            }
        } catch (e) { /* pas de réseau : on affiche une icône à la place */ }
        try {
            localStorage.setItem(CLE_CACHE, JSON.stringify({ ...lireCache(), [cle]: url }));
        } catch (e) { /* stockage plein : tant pis pour le cache */ }
        return url;
    }

    const prix = p => p == null ? "" : "≈ " + Number(p).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

    function vignette(article) {
        const esc = Format.texte;
        return article.image_url
            ? `<img src="${esc(article.image_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
            : `<i class="fa-solid fa-basket-shopping"></i>`;
    }

    return { photo, prix, vignette, RANGEMENTS };
})();
