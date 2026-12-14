// ==========================================
// NUTRI'IA CAMPUS — LOGIQUE UNIFIÉE (app.js)
// ==========================================

const API_URL = (window.NUTRI_CONFIG?.API_BASE || "https://nutri-ia-campus.onrender.com/api") + "/scan";

// Échappe un texte (réponse de l'IA, message d'erreur) avant de l'insérer dans la page
const echapper = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const GOAL_STORAGE_KEY = "nutri_ia_user_goal";

const OBJECTIFS = [
    "Équilibre & forme",
    "Prise de masse",
    "Sèche",
    "Perte de poids"
];

function getCurrentGoal() {
    return localStorage.getItem(GOAL_STORAGE_KEY) || "Équilibre & forme";
}

function afficherObjectif(goal) {
    const badgeText = document.getElementById("goal-badge-text");
    if (badgeText) badgeText.textContent = `Objectif : ${goal}`;
}

// Connecté·e : l'objectif est gardé dans le compte (profils.objectif), pour que chaque compte
// ait le sien, même sur un appareil partagé. Sinon : sur cet appareil (localStorage).
async function compteObjectif() {
    if (!window.Session?.configuree) return null;
    return Session.utilisateurConnecte();
}

function saveUserGoal(goal) {
    localStorage.setItem(GOAL_STORAGE_KEY, goal);
    afficherObjectif(goal);
    compteObjectif().then(u => u && Session.sb.from("profils").update({ objectif: goal }).eq("user_id", u.id))
        .catch(() => {});
}

async function chargerObjectif() {
    afficherObjectif(getCurrentGoal());
    const u = await compteObjectif().catch(() => null);
    if (!u) return;
    const { data, error } = await Session.sb.from("profils").select("objectif").eq("user_id", u.id).maybeSingle();
    if (error || !data) return;
    if (data.objectif && OBJECTIFS.includes(data.objectif)) {
        localStorage.setItem(GOAL_STORAGE_KEY, data.objectif);
        afficherObjectif(data.objectif);
    } else {
        saveUserGoal(getCurrentGoal()); // premier passage : on garde le choix fait sur l'appareil
    }
}

// ==========================================
// ENVOI VERS L'API IA
// ==========================================

// Envoie une photo (file) ou un repas décrit par écrit (description). Renvoie true si l'analyse a réussi.
async function analyzeMealFile(file, onSuccessCallback, description = null) {
    showModalLoading(getCurrentGoal());

    try {
        // Connecté·e : on envoie le jeton pour que la protection anti-double-envoi suive le compte
        const jeton = window.Session?.configuree ? await Session.jeton().catch(() => null) : null;
        const headers = jeton ? { Authorization: `Bearer ${jeton}` } : {};
        let response;
        if (file) {
            const formData = new FormData();
            formData.append("image", file);
            response = await fetch(API_URL, { method: "POST", headers, body: formData });
        } else {
            response = await fetch(API_URL + "/texte", {
                method: "POST",
                headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({ description })
            });
        }

        if (!response.ok) {
            // On affiche le message précis du backend (ex : clé API manquante)
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.detail || `Erreur serveur (${response.status})`);
        }

        const data = await response.json();
        // Photo affichée à côté du résultat (aperçu local, rien n'est stocké)
        showModalResult(data, getCurrentGoal(), file ? URL.createObjectURL(file) : null);
        enregistrerRepas(data);

        if (typeof onSuccessCallback === "function") {
            onSuccessCallback(data);
        }
        return true;
    } catch (error) {
        showModalError(error.message);
        return false;
    }
}

// ==========================================
// INITIALISATION AU CHARGEMENT DU DOM
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
    chargerObjectif().catch(() => {});

    // 1. Gestion de la modale d'objectifs (index.html)
    const progressBtn = document.getElementById("btn-progress");
    const goalBadgeBtn = document.getElementById("current-goal-badge");
    if (progressBtn) {
        progressBtn.addEventListener("click", (e) => {
            e.preventDefault();
            showGoalModal();
        });
    }
    if (goalBadgeBtn) {
        goalBadgeBtn.addEventListener("click", (e) => {
            e.preventDefault();
            showGoalModal();
        });
    }

    // 2. Gestion de la page dédiée Scanner (scanner.html)
    const imageInput = document.getElementById("meal-image");
    const browseButton = document.getElementById("browse-button");
    const uploadZone = document.getElementById("upload-zone");
    const uploadEmpty = document.getElementById("upload-empty");
    const uploadPreview = document.getElementById("upload-preview");
    const imagePreview = document.getElementById("image-preview");
    const fileName = document.getElementById("file-name");
    const fileSize = document.getElementById("file-size");
    const removeButton = document.getElementById("remove-image");
    const analyzeButton = document.getElementById("analyze-button");
    const scannerMessage = document.getElementById("scanner-message");

    if (imageInput && uploadZone) {
        let currentImageUrl = null;
        let selectedFile = null;
        let verrouille = false; // après une analyse réussie, on ne peut plus rien rectifier

        // Repas décrit par écrit (quand l'appareil photo n'est pas autorisé)
        const description = document.getElementById("description-repas");
        const compteur = document.getElementById("description-compteur");
        const carteEcrite = document.getElementById("repas-ecrit");
        const texteValide = () => description && description.value.trim().length >= 3;

        function majBouton() {
            if (verrouille) return;
            analyzeButton.disabled = !selectedFile && !texteValide();
            if (description) description.disabled = Boolean(selectedFile);
            if (selectedFile) scannerMessage.textContent = "Ta photo est prête. Tu peux lancer l'analyse !";
            else if (texteValide()) scannerMessage.textContent = "Ta description est prête. Tu peux lancer l'analyse !";
            else scannerMessage.textContent = "Ajoute une photo ou décris ton repas pour continuer.";
        }

        if (description) {
            description.addEventListener("input", () => {
                compteur.textContent = `${description.value.length} / 600`;
                majBouton();
            });
            // Appareil photo refusé dans le navigateur : on met la description en avant
            navigator.permissions?.query({ name: "camera" }).then(p => {
                const signaler = () => {
                    const refuse = p.state === "denied";
                    carteEcrite.classList.toggle("alerte", refuse && !verrouille);
                    if (refuse) document.getElementById("repas-ecrit-aide").textContent =
                        "L'appareil photo n'est pas autorisé : décris ce que tu as mangé, les aliments et les quantités si tu les connais.";
                };
                signaler();
                p.onchange = signaler;
            }).catch(() => {});
        }

        function verrouiller() {
            verrouille = true;
            analyzeButton.disabled = true;
            imageInput.disabled = true;
            browseButton.disabled = true;
            if (description) description.disabled = true;
            carteEcrite?.classList.remove("alerte");
            document.querySelector(".scanner-upload-column")?.classList.add("scanner-verrouille");
            scannerMessage.innerHTML = 'Analyse terminée : ce repas est enregistré tel quel et ne peut plus être modifié. '
                + '<a href="scanner.html">Analyser un autre repas</a>';
        }

        function handleImage(file) {
            // HEIC = format photo des iPhone ; le backend le convertit en JPEG.
            // Certains navigateurs ne donnent pas de type pour le HEIC : on regarde aussi l'extension.
            const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
            const estHeic = /\.(heic|heif)$/i.test(file.name);

            if (!allowedTypes.includes(file.type) && !estHeic) {
                scannerMessage.textContent = "Format non accepté. Choisis une image JPG, PNG, WEBP ou HEIC.";
                return;
            }

            if (file.size > 10 * 1024 * 1024) {
                scannerMessage.textContent = "Ton image dépasse 10 Mo. Choisis une image plus légère.";
                return;
            }

            if (currentImageUrl) {
                URL.revokeObjectURL(currentImageUrl);
            }

            if (verrouille) return;
            selectedFile = file;
            currentImageUrl = URL.createObjectURL(file);

            imagePreview.src = currentImageUrl;
            fileName.textContent = file.name;
            fileSize.textContent = (file.size / (1024 * 1024)).toFixed(2) + " Mo";

            uploadEmpty.hidden = true;
            uploadPreview.hidden = false;
            majBouton();
        }

        function resetImage() {
            if (verrouille) return;
            imageInput.value = "";
            selectedFile = null;

            if (currentImageUrl) {
                URL.revokeObjectURL(currentImageUrl);
                currentImageUrl = null;
            }

            imagePreview.src = "";
            uploadEmpty.hidden = false;
            uploadPreview.hidden = true;
            majBouton();
        }

        browseButton.addEventListener("click", () => imageInput.click());

        imageInput.addEventListener("change", () => {
            const file = imageInput.files[0];
            if (file) handleImage(file);
        });

        removeButton.addEventListener("click", resetImage);

        analyzeButton.addEventListener("click", async () => {
            if (verrouille || (!selectedFile && !texteValide())) return;
            // Pendant l'analyse, rien ne peut changer
            analyzeButton.disabled = true;
            if (description) description.disabled = true;
            const reussi = await analyzeMealFile(selectedFile, null, selectedFile ? null : description.value.trim());
            if (reussi) verrouiller();
            else majBouton(); // échec (limite, réseau…) : rien n'a été analysé, on peut corriger
        });

        // Drag & Drop
        uploadZone.addEventListener("dragover", (event) => {
            event.preventDefault();
            uploadZone.classList.add("dragging");
        });

        uploadZone.addEventListener("dragleave", () => {
            uploadZone.classList.remove("dragging");
        });

        uploadZone.addEventListener("drop", (event) => {
            event.preventDefault();
            uploadZone.classList.remove("dragging");

            const file = event.dataTransfer.files[0];
            if (file && !verrouille) {
                handleImage(file);
            }
        });
    }
});

// ==========================================
// MODALE OBJECTIFS & RÉSULTATS IA
// ==========================================

function showGoalModal() {
    const overlay = getOrCreateModal();
    const content = document.getElementById("modal-content-area");
    const current = getCurrentGoal();

    const buttonsHTML = OBJECTIFS.map(obj => `
        <button type="button" class="goal-option-card ${obj === current ? "selected" : ""}" data-goal="${obj}">
            <strong>${obj}</strong>
        </button>
    `).join("");

    content.innerHTML = `
        <h3>Quel est ton objectif ?</h3>
        <div class="goals-list">${buttonsHTML}</div>
        <button type="button" class="modal-confirm-btn" onclick="closeMascotModal()">Valider</button>
    `;

    content.querySelectorAll(".goal-option-card").forEach(btn => {
        btn.addEventListener("click", () => {
            content.querySelectorAll(".goal-option-card").forEach(b => b.classList.remove("selected"));
            btn.classList.add("selected");
            saveUserGoal(btn.dataset.goal);
        });
    });

    overlay.classList.add("active");
}

function getCaloriesVerdict(cal, goal) {
    if (!cal) return "À vérifier";
    if (goal === "Prise de masse") {
        if (cal < 650) return "Pas assez de calories ⚠️";
        if (cal > 1100) return "Trop de calories 🔺";
        return "Assez de calories ✅";
    }
    if (goal === "Sèche" || goal === "Perte de poids") {
        if (cal < 350) return "Pas assez de calories ⚠️";
        if (cal > 650) return "Trop de calories 🔺";
        return "Assez de calories ✅";
    }
    if (cal < 500) return "Pas assez de calories ⚠️";
    if (cal > 850) return "Trop de calories 🔺";
    return "Assez de calories ✅";
}

function getProteinsVerdict(prot) {
    if (prot === undefined || prot === null) return "À vérifier";
    return Number(prot) >= 25 ? `Assez (${prot}g) ✅` : `Pas assez (${prot}g) ⚠️`;
}

function getOrCreateModal() {
    let overlay = document.getElementById("mascot-modal-overlay");
    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "mascot-modal-overlay";
        overlay.className = "mascot-overlay";
        overlay.innerHTML = `
            <div class="mascot-modal-card">
                <button class="modal-close-btn" onclick="closeMascotModal()">&times;</button>
                <div id="modal-content-area"></div>
            </div>
        `;
        document.body.appendChild(overlay);
        overlay.addEventListener("click", (e) => {
            if (e.target === overlay) closeMascotModal();
        });
    }
    return overlay;
}

window.closeMascotModal = function() {
    const overlay = document.getElementById("mascot-modal-overlay");
    if (overlay) overlay.classList.remove("active");
};

function showModalLoading(goal) {
    const overlay = getOrCreateModal();
    document.getElementById("modal-content-area").innerHTML = `
        <div class="mascot-loading-box">
            <h3>Analyse en cours...</h3>
            <p>Objectif : <strong>${echapper(goal)}</strong></p>
            <div class="modal-spinner"></div>
        </div>
    `;
    overlay.classList.add("active");
}

function showModalResult(data, goal, photoUrl) {
    const overlay = getOrCreateModal();
    const foodsTags = (data.foods_detected || [])
        .map(f => `<span class="food-tag">${echapper(f)}</span>`)
        .join("");

    document.getElementById("modal-content-area").innerHTML = `
        <span class="mascot-badge">OBJECTIF : ${echapper(goal.toUpperCase())}</span>
        <!-- Photo du plateau à côté du nom du plat et des notes -->
        <div class="scan-summary">
            ${photoUrl ? `<img class="scan-photo" src="${photoUrl}" alt="Photo de ton plateau">` : ""}
            <div class="scan-summary-info">
                <h3 class="meal-title-display">${echapper(data.meal_title || "Plateau CROUS")}</h3>
                <div class="result-kpi-item">
                    <span class="kpi-title">🔥 Calories (${echapper(data.estimated_calories || "?")} kcal)</span>
                    <strong>${getCaloriesVerdict(Number(data.estimated_calories), goal)}</strong>
                </div>
                <div class="result-kpi-item">
                    <span class="kpi-title">💪 Protéines</span>
                    <strong>${getProteinsVerdict(data.estimated_proteins)}</strong>
                </div>
            </div>
        </div>
        <div class="mascot-speech-bubble">
            <p>"${echapper(data.mascot_message || "Bon appétit !")}"</p>
        </div>
        <div class="foods-tags-container">${foodsTags}</div>
        <p class="scan-enregistrement" id="scan-enregistrement" role="status"></p>
        <button class="modal-confirm-btn" onclick="closeMascotModal()">Fermer</button>
    `;
}

function showModalError(errorMessage) {
    const overlay = getOrCreateModal();
    document.getElementById("modal-content-area").innerHTML = `
        <div class="mascot-error-box">
            <h3>Oups, petit accroc !</h3>
            <p>${echapper(errorMessage)}</p>
            <button class="modal-confirm-btn" onclick="closeMascotModal()">Réessayer</button>
        </div>
    `;
}

// Garde le résultat de l'analyse (jamais la photo) dans le journal de la personne connectée
async function enregistrerRepas(data) {
    const zone = document.getElementById("scan-enregistrement");
    if (!zone || !window.Repas) return;
    zone.textContent = "Enregistrement dans ton journal…";
    const r = await Repas.enregistrer(data).catch(err => ({ etat: "erreur", message: err.message }));
    zone.innerHTML = {
        enregistre: `✅ Repas ajouté à ton journal du jour. <a href="index.html">Voir mon bilan</a>`,
        non_connecte: `Ce repas n'est pas gardé : <a href="profil.html">connecte-toi</a> pour suivre tes repas.`,
        consentement: `Pour garder tes repas, accepte la nouvelle version du consentement dans <a href="profil.html">Mon profil</a>.`,
    }[r.etat] || echapper("Le repas n'a pas pu être enregistré : " + (r.message || "erreur inconnue"));
}
