// ==========================================
// NOTIFICATIONS PUSH (abonnement du téléphone)
// ==========================================
// Sur iPhone, les notifications web ne marchent que si l'appli est ajoutée
// à l'écran d'accueil (Safari > Partager > « Sur l'écran d'accueil »), iOS 16.4+.

window.Push = (() => {
    const cfg = window.NUTRI_CONFIG;

    function estIphone() {
        return /iphone|ipad|ipod/i.test(navigator.userAgent);
    }

    function estInstallee() {
        return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    }

    function disponible() {
        return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    }

    function cleEnOctets(base64) {
        const remplissage = "=".repeat((4 - base64.length % 4) % 4);
        const brut = atob((base64 + remplissage).replace(/-/g, "+").replace(/_/g, "/"));
        return Uint8Array.from(brut, c => c.charCodeAt(0));
    }

    async function enregistrerServiceWorker() {
        if (!("serviceWorker" in navigator)) return null;
        return navigator.serviceWorker.register("sw.js");
    }

    // Renvoie "actif", "bloque", "a_installer", "indisponible" ou "inactif"
    async function etat() {
        if (estIphone() && !estInstallee()) return "a_installer";
        if (!disponible()) return "indisponible";
        if (Notification.permission === "denied") return "bloque";
        const reg = await navigator.serviceWorker.getRegistration();
        const abo = reg && await reg.pushManager.getSubscription();
        return abo ? "actif" : "inactif";
    }

    async function activer() {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") throw new Error("Tu as refusé les notifications dans ton navigateur.");

        const reg = await enregistrerServiceWorker();
        await navigator.serviceWorker.ready;
        const reponse = await fetch(`${cfg.API_BASE}/push/cle-publique`).catch(() => null);
        if (!reponse) throw new Error("Le serveur ne répond pas. Il se réveille peut-être : réessaie dans une minute.");
        if (!reponse.ok) {
            const err = await reponse.json().catch(() => ({}));
            throw new Error(err.detail || "Le serveur des notifications ne répond pas.");
        }
        const { cle } = await reponse.json();

        const abo = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: cleEnOctets(cle),
        });
        const json = abo.toJSON();
        const { error } = await Session.sb.from("push_abonnements").upsert(
            { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth },
            { onConflict: "endpoint" },
        );
        if (error) throw new Error(error.message);
    }

    async function desactiver() {
        const reg = await navigator.serviceWorker.getRegistration();
        const abo = reg && await reg.pushManager.getSubscription();
        if (!abo) return;
        await Session.sb.from("push_abonnements").delete().eq("endpoint", abo.endpoint);
        await abo.unsubscribe();
    }

    async function tester() {
        const reponse = await fetch(`${cfg.API_BASE}/push/test`, {
            method: "POST",
            headers: { Authorization: `Bearer ${await Session.jeton()}` },
        });
        if (!reponse.ok) {
            const err = await reponse.json().catch(() => ({}));
            throw new Error(err.detail || `Erreur serveur (${reponse.status})`);
        }
    }

    // Carte réutilisable : à placer dans un élément vide de la page
    async function brancherCarte(conteneur) {
        const textes = {
            actif: ["Les rappels d'hydratation sont activés sur cet appareil.", "Désactiver", true],
            inactif: ["Reçois un rappel quand tu bois trop peu, après le sport, ou si ton poids baisse vite (souvent de l'eau perdue). Jamais pendant les repas.", "Activer les rappels", true],
            bloque: ["Les notifications sont bloquées. Autorise-les dans les réglages de ton navigateur pour ce site.", null, false],
            a_installer: ["Sur iPhone : touche Partager puis « Sur l'écran d'accueil », ouvre Nutri'IA depuis l'icône, et reviens ici.", null, false],
            indisponible: ["Ton navigateur ne gère pas les notifications push.", null, false],
        };
        const rafraichir = async () => {
            const e = await etat();
            const [texte, bouton] = textes[e];
            conteneur.innerHTML = `
                <p>${texte}</p>
                <p class="erreur" role="alert"></p>
                <div class="actions-ligne">
                    ${bouton ? `<button class="bouton-principal" data-action="basculer">${bouton}</button>` : ""}
                    ${e === "actif" ? `<button class="bouton-secondaire" data-action="tester">Tester</button>` : ""}
                </div>`;
            const erreur = conteneur.querySelector(".erreur");
            conteneur.querySelector('[data-action="basculer"]')?.addEventListener("click", async ev => {
                ev.target.disabled = true;
                try { e === "actif" ? await desactiver() : await activer(); await rafraichir(); }
                catch (err) { erreur.textContent = err.message; ev.target.disabled = false; }
            });
            conteneur.querySelector('[data-action="tester"]')?.addEventListener("click", async () => {
                try { await tester(); erreur.textContent = ""; }
                catch (err) { erreur.textContent = err.message; }
            });
        };
        await rafraichir();
    }

    enregistrerServiceWorker().catch(() => {});
    return { etat, activer, desactiver, tester, brancherCarte };
})();
