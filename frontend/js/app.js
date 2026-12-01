// ==========================================
// NUTR'IA CAMPUS — VERSION LÉGÈRE (app.js)
// ==========================================

const API_URL = "https://nutri-ia-campus.onrender.com/api/scan";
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

function saveUserGoal(goal) {
    localStorage.setItem(GOAL_STORAGE_KEY, goal);
    const badgeText = document.getElementById("goal-badge-text");
    if (badgeText) badgeText.textContent = `Objectif : ${goal}`;
}

document.addEventListener("DOMContentLoaded", () => {
    saveUserGoal(getCurrentGoal());

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.capture = "environment";
    fileInput.style.display = "none";
    document.body.appendChild(fileInput);

    // Boutons scan
    document.querySelectorAll(".primary-button, .scanner-button, .nav-link").forEach(btn => {
        if (btn.innerText.toLowerCase().includes("scanner") || btn.innerText.toLowerCase().includes("analyser")) {
            btn.addEventListener("click", (e) => {
                e.preventDefault();
                fileInput.click();
            });
        }
    });

    // Bouton "Voir mes progrès" et badge d'objectif
    const progressBtn = document.getElementById("btn-progress");
    const goalBadgeBtn = document.getElementById("current-goal-badge");
    if (progressBtn) progressBtn.addEventListener("click", (e) => { e.preventDefault(); showGoalModal(); });
    if (goalBadgeBtn) goalBadgeBtn.addEventListener("click", (e) => { e.preventDefault(); showGoalModal(); });

    // Scan photo
    fileInput.addEventListener("change", async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        showModalLoading(getCurrentGoal());

        try {
            const formData = new FormData();
            formData.append("image", file);

            const response = await fetch(API_URL, {
                method: "POST",
                body: formData
            });

            if (!response.ok) throw new Error(`Erreur serveur (${response.status})`);

            const data = await response.json();
            showModalResult(data, getCurrentGoal());
            updateDashboard(data);
        } catch (error) {
            showModalError(error.message);
        } finally {
            fileInput.value = "";
        }
    });
});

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
            <p>Objectif : <strong>${goal}</strong></p>
            <div class="modal-spinner"></div>
        </div>
    `;
    overlay.classList.add("active");
}

function showModalResult(data, goal) {
    const overlay = getOrCreateModal();
    const foodsTags = (data.foods_detected || [])
        .map(f => `<span class="food-tag">${f}</span>`)
        .join("");

    document.getElementById("modal-content-area").innerHTML = `
        <span class="mascot-badge">OBJECTIF : ${goal.toUpperCase()}</span>
        <h3 class="meal-title-display">${data.meal_title || "Plateau CROUS"}</h3>
        <div class="mascot-speech-bubble">
            <p>"${data.mascot_message || "Bon appétit !"}"</p>
        </div>
        <div class="result-kpis-row">
            <div class="result-kpi-item">
                <span class="kpi-title">🔥 Calories (${data.estimated_calories || "?"} kcal)</span>
                <strong>${getCaloriesVerdict(Number(data.estimated_calories), goal)}</strong>
            </div>
            <div class="result-kpi-item">
                <span class="kpi-title">💪 Protéines</span>
                <strong>${getProteinsVerdict(data.estimated_proteins)}</strong>
            </div>
        </div>
        <div class="foods-tags-container">${foodsTags}</div>
        <button class="modal-confirm-btn" onclick="closeMascotModal()">Fermer</button>
    `;
}

function showModalError(errorMessage) {
    const overlay = getOrCreateModal();
    document.getElementById("modal-content-area").innerHTML = `
        <div class="mascot-error-box">
            <h3>Oups, petit accroc !</h3>
            <p>${errorMessage}</p>
            <button class="modal-confirm-btn" onclick="closeMascotModal()">Réessayer</button>
        </div>
    `;
}

function updateDashboard(data) {
    if (data.estimated_calories) {
        const calNumber = document.querySelector(".calorie-card .stat-number strong");
        if (calNumber) calNumber.textContent = Number(data.estimated_calories).toLocaleString("fr-FR");
        const ringNumber = document.querySelector(".ring-inner strong");
        if (ringNumber) ringNumber.textContent = Number(data.estimated_calories).toLocaleString("fr-FR");
    }
}