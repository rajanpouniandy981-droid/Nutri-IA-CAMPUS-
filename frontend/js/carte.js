// ==========================================
// CARTE DES SORTIES GPS (Leaflet + fond OpenStreetMap)
// ==========================================
// - Pendant la sortie : le tracé s'affiche en direct (il reste sur le téléphone).
// - À l'enregistrement : seulement si la personne a donné l'accord dédié, et sans les
//   200 premiers et derniers mètres, pour ne pas montrer où elle habite.

window.Carte = (() => {
    const ZONE_PRIVEE_M = 200;
    const ECART_MIN_M = 8;        // un point tous les 8 m au moins : tracé léger
    const POINTS_MAX = 3000;
    const VERT = "#2F7D5B";

    function distanceMetres([lat1, lon1], [lat2, lon2]) {
        const R = 6371000, rad = x => x * Math.PI / 180;
        const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(h));
    }

    const arrondir = ([lat, lon]) => [Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5];

    // Ajoute un point au tracé s'il est assez loin du précédent
    function ajouterPoint(trace, lat, lon) {
        const p = arrondir([lat, lon]);
        const dernier = trace[trace.length - 1];
        if (!dernier || distanceMetres(dernier, p) >= ECART_MIN_M) trace.push(p);
        return trace;
    }

    // Retire les 200 premiers et derniers mètres ; renvoie null si la sortie est trop courte
    function versionPrivee(trace) {
        if (!trace || trace.length < 2) return null;
        const cumul = [0];
        for (let i = 1; i < trace.length; i++) cumul.push(cumul[i - 1] + distanceMetres(trace[i - 1], trace[i]));
        const total = cumul[cumul.length - 1];
        if (total < ZONE_PRIVEE_M * 2 + 100) return null;
        let garde = trace.filter((_, i) => cumul[i] >= ZONE_PRIVEE_M && cumul[i] <= total - ZONE_PRIVEE_M);
        if (garde.length > POINTS_MAX) {
            const pas = garde.length / POINTS_MAX;
            garde = Array.from({ length: POINTS_MAX }, (_, i) => garde[Math.floor(i * pas)]);
        }
        return garde.length >= 2 ? garde : null;
    }

    function disponible() {
        return typeof window.L !== "undefined";
    }

    // Crée une carte dans un élément ; renvoie { carte, ligne } ou null si Leaflet n'a pas chargé
    function creer(el) {
        if (!disponible()) return null;
        const carte = L.map(el, { zoomControl: true, attributionControl: true });
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        }).addTo(carte);
        const ligne = L.polyline([], { color: VERT, weight: 5, opacity: 0.9 }).addTo(carte);
        carte.setView([-21.115, 55.536], 10); // La Réunion, en attendant le premier point
        return { carte, ligne };
    }

    // Affiche un tracé complet (historique) avec un point de départ et d'arrivée
    function afficherTrace(el, trace) {
        const c = creer(el);
        if (!c || !trace?.length) return c;
        c.ligne.setLatLngs(trace);
        L.circleMarker(trace[0], { radius: 6, color: VERT, fillColor: "#FFFFFF", fillOpacity: 1, weight: 3 }).addTo(c.carte);
        L.circleMarker(trace[trace.length - 1], { radius: 6, color: VERT, fillColor: VERT, fillOpacity: 1, weight: 3 }).addTo(c.carte);
        c.carte.fitBounds(c.ligne.getBounds(), { padding: [20, 20] });
        return c;
    }

    return { ajouterPoint, versionPrivee, creer, afficherTrace, disponible };
})();
