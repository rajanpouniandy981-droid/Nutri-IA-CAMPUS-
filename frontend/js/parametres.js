// ==========================================
// PAGE « MODIFIER MON PROFIL » : infos, rythme de vie, santé, notifications, droits RGPD
// ==========================================

(async () => {
    let { utilisateur, profil } = await Session.demarrer();
    const sb = Session.sb;
    const esc = Format.texte;
    const $ = id => document.getElementById(id);
    let pesees = [];
    let graphique = null;

    $("email-compte").textContent = `Connecté·e avec ${utilisateur.email}`;

    async function majProfil(champs) {
        const { data, error } = await sb.from("profils").update(champs).eq("user_id", utilisateur.id).select().single();
        if (error) throw error;
        profil = data;
        return data;
    }

    // ---------- Informations ----------
    const formInfos = $("form-infos");
    function remplirInfos() {
        formInfos.prenom.value = profil.prenom || "";
        formInfos.date_naissance.value = profil.date_naissance || "";
        formInfos.date_naissance.max = new Date().toLocaleDateString("sv-SE"); // AAAA-MM-JJ en heure locale
        formInfos.sexe.value = profil.sexe || "non_precise";
        formInfos.phrase_liana.value = profil.phrase_liana || "";
    }

    formInfos.addEventListener("submit", async e => {
        e.preventDefault();
        $("erreur-infos").textContent = $("succes-infos").textContent = "";
        try {
            await majProfil({
                prenom: formInfos.prenom.value.trim() || null,
                date_naissance: formInfos.date_naissance.value || null,
                sexe: formInfos.sexe.value,
                phrase_liana: formInfos.phrase_liana.value.trim().slice(0, 600) || null,
            });
            $("succes-infos").textContent = "C'est enregistré !";
        } catch (err) {
            $("erreur-infos").textContent = "Erreur : " + err.message;
        }
    });

    // ---------- Photo de profil ----------
    function afficherPhoto() {
        Avatar.remplir($("apercu-photo"), { photo: profil.photo, prenom: profil.prenom, email: utilisateur.email });
        $("retirer-photo").hidden = !profil.photo;
    }

    $("fichier-photo").addEventListener("change", async e => {
        const fichier = e.target.files[0];
        e.target.value = "";
        if (!fichier) return;
        $("erreur-photo").textContent = "";
        try {
            await majProfil({ photo: await Avatar.reduire(fichier) });
            afficherPhoto();
        } catch (err) {
            $("erreur-photo").textContent = /column|schema/i.test(err.message)
                ? "La photo ne peut pas encore être enregistrée : la base de données doit être mise à jour."
                : err.message;
        }
    });

    $("retirer-photo").addEventListener("click", async () => {
        $("erreur-photo").textContent = "";
        try {
            await majProfil({ photo: null });
            afficherPhoto();
        } catch (err) {
            $("erreur-photo").textContent = "Erreur : " + err.message;
        }
    });

    // ---------- Rythme de vie ----------
    const formRythme = $("form-rythme");
    const CHAMPS_RYTHME = ["semaine", "deplacements", "repas", "energie", "gouts", "pas_aimes", "envies"];

    function lireReponses() {
        return Object.fromEntries(CHAMPS_RYTHME.map(c => [c, formRythme[c].value.trim()]));
    }

    function remplirRythme() {
        const reponses = profil.rythme_vie || {};
        CHAMPS_RYTHME.forEach(c => { formRythme[c].value = reponses[c] || ""; });
        afficherAnalyse();
    }

    function afficherAnalyse() {
        const zone = $("resultat-rythme");
        const a = profil.analyse_rythme;
        zone.hidden = !a;
        if (!a) return;
        const date = new Date(profil.analyse_rythme_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
        zone.className = "resultat-rythme";
        zone.innerHTML = `
            <h3>Ce que j'ai compris de ta semaine</h3>
            <p>${esc(a.resume)}</p>
            ${a.besoins?.length ? `<h3>Tes besoins</h3><ul>${a.besoins.map(b => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}
            ${a.reperes?.length ? `<h3>Des repères pour cette semaine</h3>
                <ul class="reperes">${a.reperes.map(r => `<li><strong>${esc(r.titre)}</strong>${esc(r.detail)}</li>`).join("")}</ul>` : ""}
            ${a.orientation ? `<div class="note-bienveillante">${esc(a.orientation)}</div>` : ""}
            <p class="petit discret">Analyse du ${esc(date)}, faite par une IA à partir de tes réponses : elle peut
            se tromper ou mal comprendre. Ce sont des repères, pas un régime ni un avis médical. Si quelque chose
            ne te ressemble pas, corrige tes réponses et relance l'analyse.</p>`;
    }

    async function enregistrerRythme(avecAnalyse) {
        $("erreur-rythme").textContent = $("succes-rythme").textContent = "";
        const reponses = lireReponses();
        const boutons = formRythme.querySelectorAll("button");
        boutons.forEach(b => { b.disabled = true; });
        try {
            if (!avecAnalyse) {
                await majProfil({ rythme_vie: reponses });
                $("succes-rythme").textContent = "Tes réponses sont enregistrées.";
                return;
            }
            $("succes-rythme").textContent = "Analyse en cours, ça prend une vingtaine de secondes…";
            const reponse = await fetch(`${NUTRI_CONFIG.API_BASE}/profil/analyse`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${await Session.jeton()}` },
                body: JSON.stringify({ reponses }),
            }).catch(() => null);
            if (!reponse) throw new Error("Le serveur ne répond pas. Il se réveille peut-être : réessaie dans une minute.");
            if (!reponse.ok) {
                const err = await reponse.json().catch(() => ({}));
                throw new Error(err.detail || `Erreur serveur (${reponse.status})`);
            }
            const analyse = await reponse.json();
            await majProfil({ rythme_vie: reponses, analyse_rythme: analyse, analyse_rythme_at: new Date().toISOString() });
            $("succes-rythme").textContent = "";
            afficherAnalyse();
            $("resultat-rythme").scrollIntoView({ behavior: "smooth", block: "start" });
        } catch (err) {
            $("succes-rythme").textContent = "";
            $("erreur-rythme").textContent = err.message;
        } finally {
            boutons.forEach(b => { b.disabled = false; });
        }
    }

    formRythme.addEventListener("submit", e => {
        e.preventDefault();
        enregistrerRythme(true);
    });
    $("enregistrer-rythme").addEventListener("click", () => enregistrerRythme(false));
    $("effacer-rythme").addEventListener("click", async () => {
        if (!confirm("Effacer tes réponses et l'analyse ?")) return;
        try {
            await majProfil({ rythme_vie: null, analyse_rythme: null, analyse_rythme_at: null });
            remplirRythme();
            $("succes-rythme").textContent = "Tes réponses ont été effacées.";
        } catch (err) {
            $("erreur-rythme").textContent = "Erreur : " + err.message;
        }
    });

    // ---------- Santé ----------
    async function chargerPesees() {
        const { data } = await sb.from("pesees").select("*").order("mesure_le", { ascending: true });
        pesees = data || [];
    }

    function dernierPoids() {
        return pesees.length ? Number(pesees[pesees.length - 1].poids_kg) : null;
    }

    function afficherSante() {
        const zone = $("sante-contenu");
        $("ligne-retrait-sante").hidden = !profil.consentement_sante_at;

        if (!profil.consentement_sante_at) {
            $("carte-poids").hidden = true;
            zone.innerHTML = `
                <p>Pour enregistrer ton <strong>poids</strong> et ta <strong>taille</strong> et calculer ton <strong>IMC</strong>,
                ton accord est nécessaire : ce sont des données de santé.</p>
                <p class="discret petit">Elles servent uniquement à personnaliser la quantité d'eau conseillée et à estimer
                les calories de tes activités. Tu pourras retirer ton accord quand tu veux.</p>
                <button class="bouton-principal" id="activer-sante">J'accepte, activer le suivi santé</button>`;
            $("activer-sante").addEventListener("click", async () => {
                await majProfil({ consentement_sante_at: new Date().toISOString() });
                afficherTout();
            });
            return;
        }

        const poids = dernierPoids();
        const valeurImc = Sante.imc(poids, profil.taille_cm);
        const age = Sante.age(profil.date_naissance);
        const blocImc = !profil.afficher_imc ? `<p class="discret petit">IMC masqué.</p>`
            : valeurImc == null ? `<p class="discret petit">Renseigne ta taille et ton poids pour voir ton IMC.</p>`
            : `
                <div><span class="discret petit">Mon IMC</span>
                    <div class="imc-valeur">${valeurImc.toLocaleString("fr-FR")}</div>
                    <p class="petit">${Sante.repereImc(valeurImc)}${age !== null && age < 18 ? " (pour les moins de 18 ans, ce repère adulte ne s'applique pas)" : ""}.</p>
                </div>
                <div class="note-bienveillante">
                    L'IMC est un repère statistique : il ne tient compte ni des muscles, ni de la morphologie, et il ne dit rien
                    de ta valeur. Pour toute question sur ton corps ou ton alimentation, tu peux en parler au service de santé
                    universitaire ou à <a href="https://www.filsantejeunes.com" target="_blank" rel="noopener">Fil Santé Jeunes</a>
                    (0 800 235 236, gratuit et anonyme).
                </div>`;

        zone.innerHTML = `
            <form class="formulaire" id="form-sante">
                <div class="ligne-champs">
                    <label>Taille (cm)
                        <input type="number" name="taille_cm" min="100" max="250" step="0.5" inputmode="decimal" value="${profil.taille_cm ?? ""}">
                    </label>
                    <label>Poids du jour (kg)
                        <input type="number" name="poids_kg" min="25" max="300" step="0.1" inputmode="decimal" placeholder="${poids ?? ""}">
                    </label>
                </div>
                <p class="erreur" id="erreur-sante" role="alert"></p>
                <p class="succes" id="succes-sante"></p>
                <button class="bouton-principal" type="submit">Enregistrer</button>
            </form>
            <div class="chiffres" style="grid-template-columns: 1fr 1fr; margin: 14px 0">
                <div class="chiffre"><span>⚖️ Dernier poids</span><strong>${poids ? Format.nombre(poids) + " kg" : "—"}</strong></div>
                <div class="chiffre"><span>💧 Eau conseillée / jour</span><strong>${Format.litres(Sante.besoinEauMl(poids, []))}</strong></div>
            </div>
            ${blocImc}
            <form class="formulaire" style="margin-top: 12px">
                <label class="interrupteur"><span>Afficher mon IMC</span>
                    <input type="checkbox" id="afficher-imc" ${profil.afficher_imc ? "checked" : ""}>
                </label>
            </form>`;

        $("afficher-imc").addEventListener("change", async e => {
            await majProfil({ afficher_imc: e.target.checked });
            afficherSante();
        });

        $("form-sante").addEventListener("submit", async e => {
            e.preventDefault();
            const f = e.target;
            $("erreur-sante").textContent = $("succes-sante").textContent = "";
            try {
                const taille = f.taille_cm.value ? Number(f.taille_cm.value) : null;
                if (taille !== Number(profil.taille_cm ?? null)) await majProfil({ taille_cm: taille });
                if (f.poids_kg.value) {
                    const { error } = await sb.from("pesees").insert({ poids_kg: Number(f.poids_kg.value) });
                    if (error) throw error;
                    await chargerPesees();
                }
                afficherTout();
                $("succes-sante").textContent = "C'est enregistré !";
            } catch (err) {
                $("erreur-sante").textContent = "Erreur : " + err.message;
            }
        });

        afficherCourbe();
    }

    function afficherCourbe() {
        $("carte-poids").hidden = pesees.length === 0;
        if (!pesees.length) return;

        const liste = [...pesees].reverse();
        $("liste-pesees").innerHTML = liste.map(p => `
            <li>
                <div class="icone-ronde"><i class="fa-solid fa-weight-scale"></i></div>
                <div class="infos"><strong>${Format.nombre(Number(p.poids_kg))} kg</strong>
                    <span>${esc(new Date(p.mesure_le).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }))}</span></div>
                <button class="supprimer" data-pesee="${p.id}" aria-label="Supprimer cette pesée"><i class="fa-solid fa-trash"></i></button>
            </li>`).join("");
        $("liste-pesees").querySelectorAll("[data-pesee]").forEach(btn => btn.addEventListener("click", async () => {
            if (!confirm("Supprimer cette pesée ?")) return;
            await sb.from("pesees").delete().eq("id", Number(btn.dataset.pesee));
            await chargerPesees();
            afficherTout();
        }));

        if (typeof Chart === "undefined") return;
        if (graphique) graphique.destroy();
        graphique = new Chart($("graphique-poids"), {
            type: "line",
            data: {
                labels: pesees.map(p => new Date(p.mesure_le).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })),
                datasets: [{
                    label: "Poids (kg)",
                    data: pesees.map(p => Number(p.poids_kg)),
                    borderColor: "#4D9477",
                    backgroundColor: "rgba(77, 148, 119, 0.12)",
                    fill: true,
                    tension: 0.3,
                    pointRadius: 4,
                }],
            },
            options: {
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { x: { grid: { display: false } } },
            },
        });
    }

    // ---------- Notifications ----------
    $("notifications-actives").addEventListener("change", async e => {
        await majProfil({ notifications_actives: e.target.checked });
    });

    // ---------- Tracés GPS (accord séparé) ----------
    $("accord-trace").addEventListener("change", async e => {
        $("erreur-trace").textContent = "";
        if (!e.target.checked && !confirm("Retirer ton accord ? Tous tes tracés GPS seront effacés.")) {
            e.target.checked = true;
            return;
        }
        try {
            await majProfil({ consentement_trace_at: e.target.checked ? new Date().toISOString() : null });
            afficherConsentement();
        } catch (err) {
            e.target.checked = !e.target.checked;
            $("erreur-trace").textContent = /column|schema/i.test(err.message)
                ? "Pas encore disponible : la base de données doit être mise à jour."
                : "Erreur : " + err.message;
        }
    });

    // ---------- Droits RGPD ----------
    function afficherConsentement() {
        const date = d => new Date(d).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
        $("info-consentement").innerHTML = `Accord donné le ${esc(date(profil.consentement_at))}
            (version ${esc(profil.consentement_version)}).
            ${profil.consentement_sante_at ? `Accord santé donné le ${esc(date(profil.consentement_sante_at))}.` : "Pas d'accord santé."}
            ${profil.consentement_trace_at ? `Accord pour les tracés GPS donné le ${esc(date(profil.consentement_trace_at))}.` : "Pas d'accord pour les tracés GPS."}`;
    }

    function message(texte, erreur = false) {
        $("erreur-droits").textContent = erreur ? texte : "";
        $("succes-droits").textContent = erreur ? "" : texte;
    }

    $("exporter").addEventListener("click", async () => {
        const tables = ["profils", "pesees", "activites", "eau", "push_abonnements", "courses", "repas"];
        const resultats = await Promise.all(tables.map(t => sb.from(t).select("*")));
        const erreur = resultats.find(r => r.error);
        if (erreur) return message("Erreur : " + erreur.error.message, true);
        const exportJson = {
            exporte_le: new Date().toISOString(),
            compte: { id: utilisateur.id, email: utilisateur.email, cree_le: utilisateur.created_at },
            ...Object.fromEntries(tables.map((t, i) => [t, resultats[i].data])),
        };
        const lien = document.createElement("a");
        lien.href = URL.createObjectURL(new Blob([JSON.stringify(exportJson, null, 2)], { type: "application/json" }));
        lien.download = `mes-donnees-nutri-ia-${new Date().toLocaleDateString("sv-SE")}.json`;
        // Firefox/Safari : le lien doit être dans la page, et l'URL rester valide le temps du téléchargement
        document.body.appendChild(lien);
        lien.click();
        lien.remove();
        setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
        message("Fichier téléchargé.");
    });

    $("retirer-sante").addEventListener("click", async () => {
        if (!confirm("Retirer ton accord ? Ton poids, ta taille et ton historique de pesées seront effacés.")) return;
        try {
            const { error } = await sb.from("pesees").delete().eq("user_id", utilisateur.id);
            if (error) throw error;
            await majProfil({ consentement_sante_at: null, taille_cm: null });
            pesees = [];
            afficherTout();
            message("Accord retiré et données de santé effacées.");
        } catch (err) {
            message("Erreur : " + err.message, true);
        }
    });

    $("effacer-activite").addEventListener("click", async () => {
        if (!confirm("Effacer toutes tes activités, ton historique d'eau et tes repas scannés ? C'est définitif.")) return;
        const r = await Promise.all([
            sb.from("activites").delete().eq("user_id", utilisateur.id),
            sb.from("eau").delete().eq("user_id", utilisateur.id),
            sb.from("repas").delete().eq("user_id", utilisateur.id),
        ]);
        const erreur = r.find(x => x.error);
        message(erreur ? "Erreur : " + erreur.error.message : "Activités, historique d'eau et repas effacés.", !!erreur);
    });

    $("supprimer-compte").addEventListener("click", async () => {
        const saisie = prompt("Cette action supprime ton compte et TOUTES tes données, sans retour possible.\nÉcris SUPPRIMER pour confirmer :");
        if (saisie !== "SUPPRIMER") return;
        try {
            await Push.desactiver().catch(() => {});
            const reponse = await fetch(`${NUTRI_CONFIG.API_BASE}/compte`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${await Session.jeton()}` },
            });
            if (!reponse.ok) throw new Error((await reponse.json().catch(() => ({}))).detail || `Erreur ${reponse.status}`);
            await sb.auth.signOut();
            // Rien de ce compte ne doit rester sur l'appareil
            ["nutri_ia_user_goal", "nutria_compass_v2", "nutria_compass_prev", "nutri_ia_eau"].forEach(c => localStorage.removeItem(c));
            alert("Ton compte et toutes tes données ont été supprimés. À bientôt !");
            location.href = "index.html";
        } catch (err) {
            message("Erreur : " + err.message, true);
        }
    });

    $("deconnexion").addEventListener("click", Session.deconnexion);

    // ---------- Démarrage ----------
    function afficherTout() {
        afficherPhoto();
        remplirInfos();
        remplirRythme();
        afficherSante();
        afficherConsentement();
        $("notifications-actives").checked = profil.notifications_actives;
        $("accord-trace").checked = Boolean(profil.consentement_trace_at);
    }

    if (profil.consentement_sante_at) await chargerPesees();
    afficherTout();
    Push.brancherCarte($("carte-push"));
})();
