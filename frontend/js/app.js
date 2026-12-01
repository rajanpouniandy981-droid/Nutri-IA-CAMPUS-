// ==========================================
// NUTR'IA CAMPUS — FRONTEND SCRIPT (app.js)
// ==========================================

const API_URL = "https://nutri-ia-campus.onrender.com/api/scan";

document.addEventListener("DOMContentLoaded", () => {
    // 1. Création d'un input file caché avec support caméra mobile
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.capture = "environment"; // Ouvre la caméra arrière sur smartphone
    fileInput.style.display = "none";
    document.body.appendChild(fileInput);

    // 2. Sélection de tous les boutons qui déclenchent le scan
    const scanButtons = [
        document.querySelector(".primary-button"),
        document.querySelector(".scanner-button"),
        document.querySelector('.nav-link[href="#"][data-scan]'),
        ...document.querySelectorAll(".nav-link")
    ];

    // On branche le clic sur les boutons pertinents
    scanButtons.forEach(btn => {
        if (!btn) return;
        const text = btn.innerText.toLowerCase();
        if (text.includes("scanner") || text.includes("analyser")) {
            btn.addEventListener("click", (e) => {
                e.preventDefault();
                fileInput.click();
            });
        }
    });

    // 3. Quand l'étudiant choisit ou prend une photo
    fileInput.addEventListener("change", async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        // Aperçu local de la photo (affiché à côté du résultat)
        const photoUrl = URL.createObjectURL(file);

        // Affiche la pop-up de chargement avec la mascotte
        showModalLoading();

        try {
            // Emballage de l'image dans un formulaire FormData
            const formData = new FormData();
            formData.append("image", file);

            // Appel de notre API FastAPI !
            const response = await fetch(API_URL, {
                method: "POST",
                body: formData
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.detail || `Erreur serveur (${response.status})`);
            }

            const data = await response.json();
            console.log("Données reçues de Claude :", data);

            // Affichage du résultat avec la mascotte tortue
            showModalResult(data, photoUrl);
            updateDashboard(data);

        } catch (error) {
            console.error("Erreur de scan :", error);
            showModalError(error.message);
        } finally {
            fileInput.value = ""; // Réinitialise l'input
        }
    });
});

// ==========================================
// GESTION DU MODAL (POP-UP) MASCOTTE
// ==========================================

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

        // Fermer au clic extérieur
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

function showModalLoading() {
    const overlay = getOrCreateModal();
    const content = document.getElementById("modal-content-area");
    content.innerHTML = `
        <div class="mascot-loading-box">
            <div class="turtle-avatar-circle pulsing">
                <img src="Tortue marine souriante en train de saluer.png" alt="Mascotte Tortue" onerror="this.src='https://cdn-icons-png.flaticon.com/512/2977/2977815.png'">
            </div>
            <h3>Analyse en cours...</h3>
            <p>Notre mascotte observe attentivement ton plateau CROUS ! 🔍🌱</p>
            <div class="modal-spinner"></div>
        </div>
    `;
    overlay.classList.add("active");
}

function showModalResult(data, photoUrl) {
    const overlay = getOrCreateModal();
    const content = document.getElementById("modal-content-area");

    const foodsTags = (data.foods_detected || [])
        .map(f => `<span class="food-tag"><i class="fa-solid fa-check"></i> ${f}</span>`)
        .join("");

    content.innerHTML = `
        <!-- Photo du plateau + résumé (nom, calories, verdict) -->
        <div class="scan-summary">
            ${photoUrl ? `<img class="scan-photo" src="${photoUrl}" alt="Photo de ton plateau">` : ""}
            <div class="scan-summary-info">
                <h3 class="meal-title-display">${data.meal_title || "Plateau CROUS"}</h3>
                <div class="result-kpi-item">
                    <span class="kpi-title">🔥 Énergie estimée</span>
                    <strong>${data.estimated_calories ? data.estimated_calories + " kcal" : "Non estimé"}</strong>
                </div>
                <div class="result-kpi-item">
                    <span class="kpi-title">⚖️ Verdict express</span>
                    <strong>${data.quick_verdict || "Équilibré"}</strong>
                </div>
            </div>
        </div>

        <!-- Mascotte + bulle de dialogue -->
        <div class="mascot-result-header">
            <div class="turtle-avatar-circle">
                <img src="Tortue marine souriante en train de saluer.png" alt="Mascotte Tortue" onerror="this.src='https://cdn-icons-png.flaticon.com/512/2977/2977815.png'">
            </div>
            <span class="mascot-badge">NUTRI-POTE DIT :</span>
        </div>
        <div class="mascot-speech-bubble">
            <p>"${data.mascot_message || "Bon appétit !"}"</p>
        </div>

        <!-- Liste des aliments reconnus -->
        <div class="foods-detected-section">
            <p class="foods-section-title">Aliments reconnus sur ton plateau :</p>
            <div class="foods-tags-container">
                ${foodsTags || "<span>Aucun aliment spécifique détecté</span>"}
            </div>
        </div>

        <button class="modal-confirm-btn" onclick="closeMascotModal()">
            <i class="fa-solid fa-heart"></i> Merci Nutri-Pote !
        </button>
    `;
}

function showModalError(errorMessage) {
    const overlay = getOrCreateModal();
    const content = document.getElementById("modal-content-area");
    content.innerHTML = `
        <div class="mascot-error-box">
            <div class="turtle-avatar-circle error-circle">
                <i class="fa-solid fa-triangle-exclamation"></i>
            </div>
            <h3>Oups, petit accroc !</h3>
            <p>${errorMessage}</p>
            <p class="error-tip">Vérifie que ton serveur FastAPI tourne bien sur <code>http://127.0.0.1:8000</code>.</p>
            <button class="modal-confirm-btn" onclick="closeMascotModal()">Réessayer</button>
        </div>
    `;
}

// Mise à jour des cartes du tableau de bord
function updateDashboard(data) {
    if (data.estimated_calories) {
        // Met à jour la carte calorie principale
        const calNumber = document.querySelector(".calorie-card .stat-number strong");
        if (calNumber) calNumber.textContent = data.estimated_calories.toLocaleString("fr-FR");

        // Met à jour l'anneau central
        const ringNumber = document.querySelector(".ring-inner strong");
        if (ringNumber) ringNumber.textContent = data.estimated_calories.toLocaleString("fr-FR");
    }

    // Met à jour le message d'inspiration
    const insightP = document.querySelector(".insight-box p");
    if (insightP && data.quick_verdict) {
        insightP.innerHTML = `<strong>Dernier scan :</strong> ${data.quick_verdict}`;
    }
}
