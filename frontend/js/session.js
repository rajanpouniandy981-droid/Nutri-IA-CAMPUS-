// ==========================================
// SESSION : connexion Supabase + consentement RGPD
// ==========================================
// Utilisation dans une page :
//   const { utilisateur, profil } = await Session.demarrer();
// Si la personne n'est pas connectée ou n'a pas encore donné son consentement,
// on affiche l'écran correspondant et la promesse attend.

window.Session = (() => {
    const cfg = window.NUTRI_CONFIG;
    // Tant que config.js contient les valeurs d'exemple, la connexion ne peut pas marcher
    const configuree = !/votre-projet|votre_cle/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY)
        && Boolean(window.supabase);
    const sb = configuree ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
    const esc = Format.texte;

    function ecran() {
        return document.getElementById("ecran-session");
    }

    function afficherContenu(visible) {
        document.getElementById("contenu").hidden = !visible;
        ecran().hidden = visible;
    }

    function formulaireConnexion(resoudre) {
        afficherContenu(false);
        ecran().innerHTML = `
            <div class="carte-session">
                <img class="mascotte-session" src="Tortue marine souriante en train de saluer.png" alt="">
                <h1>Ton espace Nutri'IA</h1>
                <p class="discret">Connecte-toi pour suivre ton hydratation et tes activités.</p>
                <div class="onglets" role="tablist">
                    <button type="button" class="onglet actif" data-mode="connexion">Connexion</button>
                    <button type="button" class="onglet" data-mode="inscription">Créer un compte</button>
                </div>
                <form id="form-session" class="formulaire">
                    <label>Adresse e-mail
                        <input type="email" name="email" required autocomplete="email">
                    </label>
                    <label>Mot de passe
                        <input type="password" name="mdp" required minlength="8" autocomplete="current-password">
                    </label>
                    <p class="discret petit" id="accord-cgu" hidden>En créant un compte, tu acceptes les
                        <a href="cgu.html" target="_blank">conditions d'utilisation</a>.</p>
                    <p class="erreur" id="erreur-session" role="alert"></p>
                    <button class="bouton-principal" type="submit">Se connecter</button>
                </form>
                <p class="discret petit">
                    <a href="confidentialite.html">Comment tes données sont protégées</a> ·
                    <a href="cgu.html">Conditions d'utilisation</a>
                </p>
            </div>`;

        let mode = "connexion";
        const form = document.getElementById("form-session");
        const erreur = document.getElementById("erreur-session");
        ecran().querySelectorAll(".onglet").forEach(btn => btn.addEventListener("click", () => {
            mode = btn.dataset.mode;
            ecran().querySelectorAll(".onglet").forEach(b => b.classList.toggle("actif", b === btn));
            form.querySelector("button").textContent = mode === "connexion" ? "Se connecter" : "Créer mon compte";
            form.mdp.autocomplete = mode === "connexion" ? "current-password" : "new-password";
            document.getElementById("accord-cgu").hidden = mode === "connexion";
            erreur.textContent = "";
        }));

        form.addEventListener("submit", async e => {
            e.preventDefault();
            erreur.textContent = "";
            const email = form.email.value.trim(), password = form.mdp.value;
            const bouton = form.querySelector("button");
            bouton.disabled = true;
            let data, error;
            try {
                ({ data, error } = mode === "connexion"
                    ? await sb.auth.signInWithPassword({ email, password })
                    : await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href } }));
            } catch (err) {
                error = err;
            }
            bouton.disabled = false;
            if (error) {
                erreur.textContent = traduireErreur(error.message);
                return;
            }
            if (!data.session) {
                erreur.textContent = "Compte créé ! Clique sur le lien reçu par e-mail pour l'activer, puis connecte-toi.";
                return;
            }
            resoudre(await verifierProfil(data.session.user));
        });
    }

    function ecranNonConfigure() {
        afficherContenu(false);
        ecran().innerHTML = `
            <div class="carte-session">
                <img class="mascotte-session" src="Tortue marine souriante en train de saluer.png" alt="">
                <h1>Connexion bientôt disponible</h1>
                <p>Les comptes ne sont pas encore activés sur cette version de Nutri'IA.</p>
                <p class="discret petit">Pour l'équipe : renseigner <code>SUPABASE_URL</code> et
                <code>SUPABASE_ANON_KEY</code> dans <code>frontend/js/config.js</code>
                (voir <code>docs/mise-en-place-profil-activite.md</code>).</p>
                <a class="bouton-principal" href="index.html">Retour à l'accueil</a>
            </div>`;
    }

    function traduireErreur(msg) {
        if (/failed to fetch|networkerror|load failed/i.test(msg)) return "Impossible de joindre le serveur. Vérifie ta connexion internet et réessaie.";
        if (/rate limit|too many/i.test(msg)) return "Trop d'essais d'affilée. Attends une minute avant de réessayer.";
        if (/signup.*disabled/i.test(msg)) return "Les inscriptions sont désactivées pour le moment.";
        if (/invalid login/i.test(msg)) return "E-mail ou mot de passe incorrect.";
        if (/already registered/i.test(msg)) return "Un compte existe déjà avec cet e-mail.";
        if (/password/i.test(msg)) return "Le mot de passe doit faire au moins 8 caractères.";
        if (/email not confirmed/i.test(msg)) return "Confirme d'abord ton e-mail avec le lien reçu.";
        return "Erreur : " + msg;
    }

    // Consentement explicite : RGPD art. 7 (libre, éclairé, prouvable) et art. 9 (santé)
    function formulaireConsentement(utilisateur, resoudre, profilExistant) {
        afficherContenu(false);
        ecran().innerHTML = `
            <div class="carte-session large">
                <h1>Avant de commencer</h1>
                <p>Nutri'IA enregistre des informations sur toi. Tu choisis ce que tu acceptes :</p>
                <form id="form-consentement" class="formulaire">
                    <label class="case">
                        <input type="checkbox" name="general" required>
                        <span><strong>Obligatoire.</strong> J'accepte que Nutri'IA enregistre mon compte, mes activités sportives,
                        l'eau que je bois, les repas que je scanne (le résultat de l'analyse, jamais la photo),
                        mes listes de courses et ma réserve, ma Boussole LIANA (et ma phrase LIANA si je la donne), ainsi que les réponses que je choisis
                        de donner sur mon rythme de vie, pour me faire des conseils, comme expliqué dans la
                        <a href="confidentialite.html" target="_blank">politique de confidentialité</a>.</span>
                    </label>
                    <label class="case">
                        <input type="checkbox" name="age" required>
                        <span><strong>Obligatoire.</strong> J'ai 15 ans ou plus.</span>
                    </label>
                    <label class="case">
                        <input type="checkbox" name="sante">
                        <span><strong>Facultatif.</strong> J'accepte que mon <strong>poids</strong>, ma <strong>taille</strong>
                        et mon <strong>IMC</strong> (données de santé) soient enregistrés pour personnaliser l'eau
                        conseillée et estimer les calories. Sans cet accord, l'appli marche avec des valeurs moyennes.</span>
                    </label>
                    ${profilExistant?.phrase_liana ? "" : `
                    <label><span>Ta phrase LIANA <span class="discret">(facultatif)</span></span>
                        <textarea name="phrase_liana" rows="3" maxlength="600"
                            placeholder="Ex. : mes singularités dominantes sont l'Intuition hors norme, la Pensée divergente et le Phénix."></textarea>
                        <span class="aide">Recopie la phrase de ton test de singularité sur la plateforme LIANA.
                        Elle accompagne ta Boussole LIANA. Tu pourras la changer dans « Mon profil ».</span>
                    </label>`}
                    <p class="discret petit">Tu peux changer d'avis à tout moment dans « Mon profil » (bouton « Modifier »), où tu peux aussi
                    exporter ou supprimer toutes tes données.</p>
                    <p class="erreur" id="erreur-consentement" role="alert"></p>
                    <button class="bouton-principal" type="submit">Continuer</button>
                    <button class="bouton-lien" type="button" id="refuser">Je refuse et je me déconnecte</button>
                </form>
            </div>`;

        document.getElementById("refuser").addEventListener("click", deconnexion);
        document.getElementById("form-consentement").addEventListener("submit", async e => {
            e.preventDefault();
            const form = e.target;
            const maintenant = new Date().toISOString();
            const ligne = {
                user_id: utilisateur.id,
                consentement_version: cfg.VERSION_CONSENTEMENT,
                consentement_at: maintenant,
                consentement_sante_at: form.sante.checked ? maintenant : null,
            };
            const phrase = form.phrase_liana?.value.trim().slice(0, 600);
            if (phrase) ligne.phrase_liana = phrase;
            const { data, error } = await sb.from("profils").upsert(ligne).select().single();
            if (error) {
                document.getElementById("erreur-consentement").textContent = "Erreur : " + error.message;
                return;
            }
            // Retrait du consentement santé lors d'une nouvelle version : on efface les pesées
            if (!form.sante.checked && profilExistant?.consentement_sante_at) {
                await sb.from("pesees").delete().eq("user_id", utilisateur.id);
            }
            afficherContenu(true);
            resoudre({ utilisateur, profil: data });
        });
    }

    async function verifierProfil(utilisateur) {
        const { data: profil } = await sb.from("profils").select("*").eq("user_id", utilisateur.id).maybeSingle();
        if (profil && profil.consentement_version === cfg.VERSION_CONSENTEMENT) {
            afficherContenu(true);
            return { utilisateur, profil };
        }
        return new Promise(resoudre => formulaireConsentement(utilisateur, resoudre, profil));
    }

    async function demarrer() {
        if (!configuree) {
            ecranNonConfigure();
            return new Promise(() => {}); // la page attend : rien à afficher sans compte
        }
        const { data } = await sb.auth.getSession();
        if (data.session) return verifierProfil(data.session.user);
        return new Promise(resoudre => formulaireConnexion(resoudre));
    }

    // Utilisateur connecté ou null, sans afficher d'écran (pour l'accueil)
    async function utilisateurConnecte() {
        if (!configuree) return null;
        try {
            const { data } = await sb.auth.getSession();
            return data.session?.user || null;
        } catch (e) {
            return null;
        }
    }

    async function jeton() {
        if (!configuree) return null;
        const { data } = await sb.auth.getSession();
        return data.session?.access_token;
    }

    async function deconnexion() {
        if (sb) await sb.auth.signOut();
        location.reload();
    }

    return { sb, configuree, demarrer, utilisateurConnecte, jeton, deconnexion, esc };
})();
