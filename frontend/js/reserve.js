// ==========================================
// PAGE « MA RÉSERVE » : ce que l'étudiant a chez lui (placard, frigo, congélateur)
// ==========================================

(async () => {
    await Session.demarrer();
    const sb = Session.sb;
    const esc = Format.texte;
    const $ = id => document.getElementById(id);
    let produits = [];

    async function charger() {
        const { data, error } = await sb.from("courses").select("*")
            .eq("statut", "en_reserve").order("range_le", { ascending: false });
        if (error) throw new Error("Impossible de charger ta réserve : " + error.message);
        produits = data;
    }

    async function completerPhoto(p) {
        if (p.image_url || p.photoCherchee) return;
        p.photoCherchee = true;
        const url = await Produits.photo(p.recherche || p.nom);
        if (!url) return;
        p.image_url = url;
        document.querySelectorAll(`[data-photo="${p.id}"]`).forEach(el => { el.innerHTML = Produits.vignette(p); });
        sb.from("courses").update({ image_url: url }).eq("id", p.id).then(() => {});
    }

    function afficher() {
        $("reserve").innerHTML = Object.entries(Produits.RANGEMENTS).map(([cle, r]) => {
            const ici = produits.filter(p => p.rangement === cle);
            const lignes = ici.length ? ici.map(p => `
                <li>
                    <div class="vignette" data-photo="${p.id}">${Produits.vignette(p)}</div>
                    <div class="infos"><strong>${esc(p.nom)}</strong>
                        <input class="champ-quantite" data-quantite="${p.id}" value="${esc(p.quantite || "")}" maxlength="40"
                            placeholder="Quantité (ex. : 1 kg, 3 restants…)" aria-label="Quantité de ${esc(p.nom)}">
                        <span>${p.range_le ? "depuis le " + new Date(p.range_le).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : ""}</span></div>
                    <select class="champ-rangement" data-deplacer="${p.id}" aria-label="Où est rangé ${esc(p.nom)}">
                        ${Object.entries(Produits.RANGEMENTS).map(([k, v]) => `<option value="${k}"${k === p.rangement ? " selected" : ""}>${v.nom}</option>`).join("")}
                    </select>
                    <button class="bouton-secondaire petit-bouton" data-fini="${p.id}">Fini</button>
                </li>`).join("")
                : `<li class="vide">Rien ici pour l'instant.</li>`;
            return `
                <section class="carte">
                    <h2><i class="fa-solid ${r.icone}"></i> ${r.nom} <span class="compteur">${ici.length}</span></h2>
                    <ul class="liste liste-courses">${lignes}</ul>
                </section>`;
        }).join("");
        produits.forEach(completerPhoto);
        $("reserve").querySelectorAll("[data-quantite]").forEach(champ => champ.addEventListener("change", async () => {
            const p = produits.find(x => x.id === Number(champ.dataset.quantite));
            const quantite = champ.value.trim() || null;
            const { error } = await sb.from("courses").update({ quantite }).eq("id", p.id);
            if (error) { champ.value = p.quantite || ""; return; }
            p.quantite = quantite;
            champ.classList.add("enregistre");
            setTimeout(() => champ.classList.remove("enregistre"), 1200);
        }));
        $("reserve").querySelectorAll("[data-deplacer]").forEach(choix => choix.addEventListener("change", async () => {
            const p = produits.find(x => x.id === Number(choix.dataset.deplacer));
            const { error } = await sb.from("courses").update({ rangement: choix.value }).eq("id", p.id);
            if (error) { choix.value = p.rangement; return; }
            p.rangement = choix.value;
            afficher();
        }));
        $("reserve").querySelectorAll("[data-fini]").forEach(btn => btn.addEventListener("click", async () => {
            const id = Number(btn.dataset.fini);
            btn.disabled = true;
            const { error } = await sb.from("courses").delete().eq("id", id);
            if (error) { btn.disabled = false; return; }
            produits = produits.filter(p => p.id !== id);
            afficher();
        }));
    }

    $("form-reserve").addEventListener("submit", async e => {
        e.preventDefault();
        const f = e.target;
        $("erreur-reserve").textContent = "";
        const noms = [...new Set(f.nom.value.split(",").map(n => n.trim()).filter(Boolean))]
            .map(n => (n[0].toUpperCase() + n.slice(1)).slice(0, 80)).slice(0, 30);
        if (!noms.length) return;
        const maintenant = new Date().toISOString();
        const { data, error } = await sb.from("courses").insert(noms.map(nom => ({
            nom, recherche: nom, rangement: f.rangement.value, statut: "en_reserve", range_le: maintenant,
        }))).select();
        if (error) {
            $("erreur-reserve").textContent = "Erreur : " + error.message;
            return;
        }
        produits.unshift(...data);
        f.nom.value = "";
        afficher();
    });

    try {
        await charger();
    } catch (err) {
        $("erreur-reserve").textContent = err.message;
    }
    afficher();
})();
