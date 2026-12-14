// ==========================================
// PHOTO DE PROFIL : réduction de l'image et affichage dans les avatars
// ==========================================
// La photo est réduite dans le navigateur (256 × 256, JPEG) avant d'être envoyée :
// on ne garde jamais l'original, et ses métadonnées (lieu, appareil...) disparaissent.

window.Avatar = (() => {
    const TAILLE = 256;

    // Fichier image -> "data:image/jpeg;base64,..." carré, centré, recadré
    async function reduire(fichier) {
        if (!fichier.type.startsWith("image/")) throw new Error("Choisis une image (JPG, PNG ou WEBP).");
        if (fichier.size > 15 * 1024 * 1024) throw new Error("Cette image est trop lourde (15 Mo maximum).");
        const url = URL.createObjectURL(fichier);
        try {
            const img = await new Promise((ok, ko) => {
                const i = new Image();
                i.onload = () => ok(i);
                i.onerror = () => ko(new Error("Cette image ne peut pas être lue. Essaie une photo en JPG ou PNG."));
                i.src = url;
            });
            const cote = Math.min(img.naturalWidth, img.naturalHeight);
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = TAILLE;
            canvas.getContext("2d").drawImage(img,
                (img.naturalWidth - cote) / 2, (img.naturalHeight - cote) / 2, cote, cote, 0, 0, TAILLE, TAILLE);
            for (const qualite of [0.85, 0.7, 0.5]) {
                const donnees = canvas.toDataURL("image/jpeg", qualite);
                if (donnees.length <= 140000) return donnees;
            }
            throw new Error("Cette image est trop détaillée. Essaie une autre photo.");
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    // Remplit un élément .avatar : la photo si elle existe, sinon l'initiale
    function remplir(el, { photo, prenom, email } = {}) {
        el.textContent = "";
        el.classList.toggle("avec-photo", Boolean(photo));
        if (photo && photo.startsWith("data:image/jpeg;base64,")) {
            const img = document.createElement("img");
            img.src = photo;
            img.alt = "";
            el.appendChild(img);
        } else {
            el.textContent = (prenom?.trim() || email || "?").charAt(0).toUpperCase();
        }
    }

    // Avatars de l'en-tête (accueil, scanner, jeux) : photo ou initiale de la personne connectée
    async function remplirEntete() {
        const avatars = document.querySelectorAll(".avatar:not(#avatar)");
        if (!avatars.length || !window.Session?.configuree) return;
        const utilisateur = await Session.utilisateurConnecte();
        if (!utilisateur) return;
        const { data } = await Session.sb.from("profils").select("prenom,photo").eq("user_id", utilisateur.id).maybeSingle();
        avatars.forEach(el => remplir(el, { ...(data || {}), email: utilisateur.email }));
        const bonjour = document.querySelector(".topbar-profile strong");
        if (bonjour && data?.prenom?.trim()) bonjour.textContent = `Bonjour ${data.prenom.trim()} !`;
    }

    document.addEventListener("DOMContentLoaded", () => { remplirEntete().catch(() => {}); });

    return { reduire, remplir };
})();
