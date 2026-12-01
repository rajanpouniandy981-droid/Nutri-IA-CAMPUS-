// ==========================================
// SERVICE WORKER : reçoit les notifications push, même appli fermée
// ==========================================

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("push", event => {
    let donnees = { titre: "Nutri'IA", message: "Pense à boire un verre d'eau 💧", lien: "activite.html" };
    try {
        donnees = { ...donnees, ...event.data.json() };
    } catch (e) { /* message vide ou texte brut : on garde le message par défaut */ }

    event.waitUntil(self.registration.showNotification(donnees.titre, {
        body: donnees.message,
        icon: "assets/icones/icone-192.png",
        badge: "assets/icones/icone-192.png",
        tag: "hydratation",          // remplace la notification précédente au lieu d'empiler
        data: { lien: donnees.lien },
    }));
});

self.addEventListener("notificationclick", event => {
    event.notification.close();
    const lien = new URL(event.notification.data?.lien || "activite.html", self.registration.scope).href;
    event.waitUntil((async () => {
        const fenetres = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        const ouverte = fenetres.find(f => f.url === lien);
        return ouverte ? ouverte.focus() : self.clients.openWindow(lien);
    })());
});
