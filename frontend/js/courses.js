// ==========================================
// PAGE « MES COURSES » : liste proposée par l'IA, tri façon swipe
// ==========================================
// Gauche = j'achète (va dans « Ma liste à acheter »), droite = je passe.
// On peut aussi ajouter ses propres produits à la liste.
// Une fois les courses faites, la liste est rangée dans « Ma réserve ».

(async () => {
    const { profil } = await Session.demarrer();
    const sb = Session.sb;
    const esc = Format.texte;
    const $ = id => document.getElementById(id);

    const SEUIL_SWIPE = 90; // pixels à glisser pour valider
    const etat = { proposes: [], aAcheter: [], budget: Number(profil.budget_courses) || null };

    const form = $("form-budget");
    if (etat.budget) form.budget.value = etat.budget;

    // ---------- Chargement ----------
    async function charger() {
        const { data, error } = await sb.from("courses").select("*")
            .in("statut", ["propose", "a_acheter"]).order("id", { ascending: true });
        if (error) throw new Error("Impossible de charger tes courses : " + error.message);
        etat.proposes = data.filter(a => a.statut === "propose");
        etat.aAcheter = data.filter(a => a.statut === "a_acheter");
    }

    // ---------- Demander une liste à l'IA ----------
    form.addEventListener("submit", async e => {
        e.preventDefault();
        $("erreur-budget").textContent = $("succes-budget").textContent = "";
        const budget = Number(form.budget.value), jours = Number(form.jours.value);
        const bouton = $("preparer");
        bouton.disabled = true;
        $("succes-budget").textContent = "L'IA prépare ta liste, ça prend une vingtaine de secondes…";
        try {
            await sb.from("profils").update({ budget_courses: budget }).eq("user_id", profil.user_id);
            etat.budget = budget;
            const reponse = await fetch(`${NUTRI_CONFIG.API_BASE}/courses/proposer`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${await Session.jeton()}` },
                body: JSON.stringify({ budget, jours }),
            }).catch(() => null);
            if (!reponse) throw new Error("Le serveur ne répond pas. Il se réveille peut-être : réessaie dans une minute.");
            if (!reponse.ok) {
                const err = await reponse.json().catch(() => ({}));
                throw new Error(err.detail || `Erreur serveur (${reponse.status})`);
            }
            const { articles, conseil, repas = [] } = await reponse.json();
            // On remplace les anciennes propositions non triées
            await sb.from("courses").delete().in("statut", ["propose", "ecarte"]);
            const { data, error } = await sb.from("courses")
                .insert(articles.map(a => ({ ...a, statut: "propose" }))).select();
            if (error) throw error;
            etat.proposes = data;
            $("succes-budget").textContent = "";
            enregistrerIdees({ conseil, repas });
            afficherIdees();
            afficherTout();
            $("zone-swipe").scrollIntoView({ behavior: "smooth", block: "start" });
        } catch (err) {
            $("succes-budget").textContent = "";
            $("erreur-budget").textContent = err.message;
        } finally {
            bouton.disabled = false;
        }
    });

    // ---------- Photos ----------
    async function completerPhoto(article) {
        if (article.image_url || article.photoCherchee) return;
        article.photoCherchee = true;
        const url = await Produits.photo(article.recherche || article.nom);
        if (!url) return;
        article.image_url = url;
        document.querySelectorAll(`[data-photo="${article.id}"]`).forEach(el => { el.innerHTML = Produits.vignette(article); });
        sb.from("courses").update({ image_url: url }).eq("id", article.id).then(() => {});
    }

    // ---------- Pile de cartes ----------
    function carte(article) {
        return `
            <article class="carte-produit" data-id="${article.id}">
                <div class="etiquette garder">J'achète</div>
                <div class="etiquette passer">Je passe</div>
                <div class="photo-produit" data-photo="${article.id}">${Produits.vignette(article)}</div>
                <div class="infos-produit">
                    <p class="rayon">${esc(article.rayon || "")}</p>
                    <h2>${esc(article.nom)}</h2>
                    <p class="quantite-prix"><span>${esc(article.quantite || "")}</span>
                        <strong>${Produits.prix(article.prix_estime)}</strong></p>
                    <p class="raison">${esc(article.raison || "")}</p>
                    <p class="rangement"><i class="fa-solid ${Produits.RANGEMENTS[article.rangement]?.icone}"></i>
                        ${Produits.RANGEMENTS[article.rangement]?.nom}</p>
                </div>
            </article>`;
    }

    function afficherPile() {
        const pile = $("pile");
        const enAttente = etat.proposes;
        $("zone-swipe").hidden = !enAttente.length && !etat.aAcheter.length;
        $("bouton-garder").disabled = $("bouton-passer").disabled = !enAttente.length;
        if (!enAttente.length) {
            pile.innerHTML = `<div class="pile-vide"><i class="fa-solid fa-circle-check"></i>
                <p>Tu as trié tous les produits proposés.</p>
                <p class="petit discret">Ta liste est juste en dessous. Pour une autre liste, change ton budget et relance.</p></div>`;
            return;
        }
        // On affiche les deux premières cartes : celle du dessus et celle d'en dessous
        pile.innerHTML = enAttente.slice(0, 2).reverse().map(carte).join("");
        enAttente.slice(0, 3).forEach(completerPhoto);
        activerGlisser(pile.lastElementChild);
    }

    function activerGlisser(el) {
        let depart = null, dx = 0;
        el.addEventListener("pointerdown", e => {
            depart = e.clientX;
            el.setPointerCapture(e.pointerId);
            el.classList.add("glisse");
        });
        el.addEventListener("pointermove", e => {
            if (depart === null) return;
            dx = e.clientX - depart;
            el.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
            el.classList.toggle("vers-garder", dx < -30);
            el.classList.toggle("vers-passer", dx > 30);
        });
        const relacher = () => {
            if (depart === null) return;
            depart = null;
            el.classList.remove("glisse");
            if (dx <= -SEUIL_SWIPE) decider(true);
            else if (dx >= SEUIL_SWIPE) decider(false);
            else {
                el.style.transform = "";
                el.classList.remove("vers-garder", "vers-passer");
            }
            dx = 0;
        };
        el.addEventListener("pointerup", relacher);
        el.addEventListener("pointercancel", relacher);
    }

    let enCours = false;
    async function decider(garder) {
        const article = etat.proposes[0];
        if (!article || enCours) return;
        enCours = true;
        const el = $("pile").lastElementChild;
        el.classList.add(garder ? "vers-garder" : "vers-passer", "sortie");
        el.style.transform = `translateX(${garder ? -600 : 600}px) rotate(${garder ? -25 : 25}deg)`;
        const statut = garder ? "a_acheter" : "ecarte";
        const { error } = await sb.from("courses").update({ statut }).eq("id", article.id);
        await new Promise(r => setTimeout(r, 220));
        enCours = false;
        if (error) {
            el.style.transform = "";
            el.classList.remove("sortie", "vers-garder", "vers-passer");
            $("erreur-budget").textContent = "Erreur : " + error.message;
            return;
        }
        etat.proposes.shift();
        if (garder) etat.aAcheter.push({ ...article, statut });
        afficherTout();
    }

    $("bouton-garder").addEventListener("click", () => decider(true));
    $("bouton-passer").addEventListener("click", () => decider(false));
    document.addEventListener("keydown", e => {
        if (e.target.closest("input, select, textarea")) return;
        if (e.key === "ArrowLeft") decider(true);
        if (e.key === "ArrowRight") decider(false);
    });

    // ---------- Budget ----------
    function total() {
        return etat.aAcheter.reduce((t, a) => t + Number(a.prix_estime || 0), 0);
    }

    function afficherBudget() {
        const t = total(), b = etat.budget;
        const euros = v => v.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
        $("texte-budget").innerHTML = b
            ? `Dans ta liste : <strong>${euros(t)}</strong> sur ${euros(b)}` + (t > b ? ` · <span class="depasse">${euros(t - b)} au-dessus de ton budget</span>` : "")
            : `Dans ta liste : <strong>${euros(t)}</strong>`;
        $("jauge-budget").style.width = b ? Math.min(100, t / b * 100) + "%" : "0%";
        $("jauge-budget").classList.toggle("depasse", Boolean(b && t > b));
    }

    // ---------- Liste à acheter ----------
    function afficherListe() {
        const liste = $("liste-a-acheter");
        $("actions-liste").hidden = !etat.aAcheter.length;
        if (!etat.aAcheter.length) {
            liste.innerHTML = `<li class="vide">Rien pour l'instant. Glisse un produit vers la gauche pour l'ajouter.</li>`;
            $("total-liste").textContent = "";
            return;
        }
        const tri = [...etat.aAcheter].sort((a, b) => (a.rayon || "").localeCompare(b.rayon || ""));
        liste.innerHTML = tri.map(a => `
            <li>
                <div class="vignette" data-photo="${a.id}">${Produits.vignette(a)}</div>
                <div class="infos"><strong>${esc(a.nom)}</strong>
                    <span>${[a.quantite, a.rayon].filter(Boolean).map(esc).join(" · ")}</span></div>
                <span class="prix">${Produits.prix(a.prix_estime)}</span>
                <button class="supprimer" data-retirer="${a.id}" aria-label="Retirer ${esc(a.nom)} de la liste"><i class="fa-solid fa-xmark"></i></button>
            </li>`).join("");
        tri.forEach(completerPhoto);
        $("total-liste").innerHTML = `Total estimé : <strong>${total().toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}</strong>`;
        liste.querySelectorAll("[data-retirer]").forEach(btn => btn.addEventListener("click", async () => {
            const id = Number(btn.dataset.retirer);
            const { error } = await sb.from("courses").update({ statut: "ecarte" }).eq("id", id);
            if (!error) {
                etat.aAcheter = etat.aAcheter.filter(a => a.id !== id);
                afficherTout();
            }
        }));
    }

    // ---------- Ajouter un produit à la main ----------
    $("form-ajout-liste").addEventListener("submit", async e => {
        e.preventDefault();
        const f = e.target;
        let nom = f.nom.value.trim();
        if (!nom) return;
        nom = nom[0].toUpperCase() + nom.slice(1);
        const prix = f.prix.value === "" ? null : Number(f.prix.value);
        const { data, error } = await sb.from("courses").insert({
            nom, recherche: nom, rangement: f.rangement.value, prix_estime: prix, statut: "a_acheter",
        }).select().single();
        if (error) {
            $("erreur-budget").textContent = "Erreur : " + error.message;
            return;
        }
        etat.aAcheter.push(data);
        f.nom.value = f.prix.value = "";
        $("succes-liste").textContent = "";
        afficherTout();
    });

    // ---------- Idées de repas (gardées sur cet appareil jusqu'à la prochaine liste) ----------
    const CLE_IDEES = "nutri_ia_idees_repas";
    function enregistrerIdees(idees) {
        try { localStorage.setItem(CLE_IDEES, JSON.stringify(idees)); } catch (e) { /* tant pis */ }
    }
    function afficherIdees() {
        let idees = {};
        try { idees = JSON.parse(localStorage.getItem(CLE_IDEES) || "{}"); } catch (e) { /* rien */ }
        const { conseil = "", repas = [] } = idees;
        $("conseil-courses").textContent = conseil;
        $("conseil-courses").hidden = !conseil;
        $("carte-repas").hidden = !repas.length;
        const pastilles = (noms, classe) => noms.map(n => `<span class="pastille ${classe}">${esc(n)}</span>`).join("");
        $("repas").innerHTML = repas.map(r => `
            <article class="idee-repas">
                <h3>${esc(r.titre)}</h3>
                <p>${esc(r.detail)}</p>
                ${r.deja_chez_toi.length ? `<p class="petit discret">Déjà chez toi</p><div class="pastilles">${pastilles(r.deja_chez_toi, "chez-toi")}</div>` : ""}
                ${r.a_acheter.length ? `<p class="petit discret">À acheter</p><div class="pastilles">${pastilles(r.a_acheter, "a-acheter")}</div>` : ""}
            </article>`).join("");
    }

    $("ranger").addEventListener("click", async () => {
        const ids = etat.aAcheter.map(a => a.id);
        if (!ids.length) return;
        const { error } = await sb.from("courses")
            .update({ statut: "en_reserve", range_le: new Date().toISOString() }).in("id", ids);
        if (error) {
            $("succes-liste").textContent = "";
            $("erreur-budget").textContent = "Erreur : " + error.message;
            return;
        }
        etat.aAcheter = [];
        afficherTout();
        $("succes-liste").innerHTML = `C'est rangé ! <a href="reserve.html">Voir ma réserve</a>`;
    });

    function afficherTout() {
        afficherPile();
        afficherBudget();
        afficherListe();
    }

    // ---------- Démarrage ----------
    try {
        await charger();
    } catch (err) {
        $("erreur-budget").textContent = err.message;
    }
    afficherIdees();
    afficherTout();
})();
