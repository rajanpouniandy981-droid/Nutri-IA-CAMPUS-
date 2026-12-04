// ==========================================
// JEUX NUTRITION & BOUSSOLE LIANA (jeux.js)
// ==========================================

const scenarios = [
    {
        axis: "equilibre",
        axisLabel: "Équilibre au CROUS",
        title: "1. Le plateau avant 3h de TP d'informatique",
        context: "Il est 12h15 au CROUS. Tu enchaînes avec un TP noté de 14h à 17h et tu veux garder ton énergie jusqu'au bout. Quel plateau choisis-tu ?",
        options: [
            {
                text: "Cari poulet + Riz + Grains (lentilles) + Salade de crudités + Eau",
                score: 90,
                feedback: "<strong>Tortie :</strong> Excellent réflexe ! L'association <em>riz + grains + fibres des crudités</em> ralentit l'absorption des glucides : tu auras une énergie stable pendant tes 3 heures de code sans coup de barre à 15h."
            },
            {
                text: "Steak haché + Double portion de frites + Crème dessert chocolat + Soda",
                score: 45,
                feedback: "<strong>Tortie :</strong> Attention au pic de sucre et de graisses : ce repas va demander beaucoup d'énergie à ta digestion et risque de provoquer une grosse fatigue vers 14h30. Pense à glisser des crudités ou un fruit la prochaine fois !"
            },
            {
                text: "Juste une petite salade verte et un café pour gagner du temps",
                score: 50,
                feedback: "<strong>Tortie :</strong> C'est un peu léger pour tenir jusqu'à 17h ! Sans féculents ni protéines suffisantes, ton cerveau risque de manquer de carburant en milieu d'après-midi."
            }
        ]
    },
    {
        axis: "ecoute",
        axisLabel: "Écoute de la satiété",
        title: "2. Le signal de fin de repas",
        context: "Tu as mangé ton plat principal en 8 minutes en discutant. Tu as encore l'impression d'avoir un petit creux. Comment réagis-tu ?",
        options: [
            {
                text: "Je bois un verre d'eau et j'attends 10 minutes avant de décider si je prends un dessert.",
                score: 95,
                feedback: "<strong>Tortie :</strong> Parfait ! Ton cerveau met environ 15 à 20 minutes à recevoir le signal de satiété (la leptine). Faire une pause permet de savoir si c'est une vraie faim ou juste de la gourmandise."
            },
            {
                text: "Je fonce reprendre deux tranches de pain et un gâteau tout de suite.",
                score: 50,
                feedback: "<strong>Tortie :</strong> Manger trop vite court-circuite tes signaux internes : tu risques de te sentir lourd et ballonné 20 minutes plus tard."
            },
            {
                text: "Je me prive volontairement même si mon ventre gargouille encore après 20 minutes.",
                score: 55,
                feedback: "<strong>Tortie :</strong> Écouter son corps, c'est aussi respecter sa faim ! Si tu as encore faim après une pause, un fruit ou un laitage est tout à fait légitime."
            }
        ]
    },
    {
        axis: "critique",
        axisLabel: "Esprit critique face à l'IA",
        title: "3. L'IA face à un plat local",
        context: "Tu scannes une assiette de rougail saucisse avec du riz. L'application affiche : « Plat équilibré : 420 kcal ». Quelle est ta réaction ?",
        options: [
            {
                text: "Je me méfie : une photo 2D ne voit pas la quantité d'huile de cuisson ni le poids exact du riz caché dessous.",
                score: 95,
                feedback: "<strong>Tortie :</strong> Exactement ! L'IA est un assistant pour repérer les grandes familles d'aliments, pas une balance de laboratoire. Ton regard reste indispensable."
            },
            {
                text: "Je fais confiance à 100 % au chiffre affiché puisqu'il vient d'une IA.",
                score: 40,
                feedback: "<strong>Tortie :</strong> Piège classique ! Sur les plats mijotés ou en sauce, une photo peut sous-estimer les lipides de 30 à 40 %. Garde toujours ton esprit critique."
            }
        ]
    },
    {
        axis: "rythme",
        axisLabel: "Rythme & Hydratation",
        title: "4. Journée de cours chargée",
        context: "Tu as cours de 8h à 12h dans un amphi. Comment gères-tu ton hydratation et ton énergie sur la matinée ?",
        options: [
            {
                text: "J'ai ma gourde d'eau sur la table et je bois régulièrement par petites gorgées.",
                score: 90,
                feedback: "<strong>Tortie :</strong> Top ! Une baisse de seulement 1 à 2 % d'hydratation suffit à réduire la concentration et la mémoire en cours."
            },
            {
                text: "Je ne bois rien de la matinée et je prends une boisson énergisante à la pause de 10h.",
                score: 45,
                feedback: "<strong>Tortie :</strong> Le sucre et la caféine donnent un coup de fouet artificiel suivi d'une chute d'attention. L'eau reste ton meilleur allié sur le campus."
            }
        ]
    }
];

let currentStep = 0;
let userScores = { equilibre: 50, ecoute: 50, critique: 50, rythme: 50 };
let compassChart = null;

function loadScenario() {
    const s = scenarios[currentStep];
    document.getElementById("stepBadge").textContent = `Mise en situation ${currentStep + 1} / ${scenarios.length}`;
    document.getElementById("questionTitle").textContent = s.title;
    document.getElementById("scenarioText").textContent = s.context;
    document.getElementById("feedbackBox").style.display = "none";
    document.getElementById("nextBtn").style.display = "none";

    const container = document.getElementById("choicesContainer");
    container.innerHTML = "";

    s.options.forEach((opt) => {
        const btn = document.createElement("button");
        btn.className = "choice-btn";
        btn.textContent = opt.text;
        btn.addEventListener("click", () => selectChoice(btn, opt));
        container.appendChild(btn);
    });
}

function selectChoice(selectedBtn, option) {
    const buttons = document.querySelectorAll(".choice-btn");
    buttons.forEach((b) => {
        b.disabled = true;
        b.classList.remove("selected");
    });
    selectedBtn.classList.add("selected");

    const currentAxis = scenarios[currentStep].axis;
    userScores[currentAxis] = option.score;

    const fb = document.getElementById("feedbackBox");
    fb.innerHTML = `
        <div class="tortie-feedback-inner">
            <img class="tortie-feedback-avatar" src="Tortue marine souriante en train de saluer.png" alt="Tortie" onerror="this.style.display='none'">
            <div>${option.feedback}</div>
        </div>
    `;
    fb.style.display = "block";

    const nextBtn = document.getElementById("nextBtn");
    nextBtn.textContent = currentStep < scenarios.length - 1
        ? "Situation suivante →"
        : "Découvrir ma Boussole LIANA 🧭";
    nextBtn.style.display = "inline-block";
}

function nextScenario() {
    currentStep++;
    if (currentStep < scenarios.length) {
        loadScenario();
    } else {
        showCompass();
    }
}

function getLevelName(score) {
    if (score >= 85) return "Autonome & À l'écoute 🌿";
    if (score >= 60) return "En bonne voie 🌱";
    return "À explorer avec Tortie 🐢";
}

function showCompass() {
    document.getElementById("quizCard").style.display = "none";
    document.getElementById("resultCard").style.display = "block";

    localStorage.setItem("nutria_compass", JSON.stringify(userScores));

    const summaryDiv = document.getElementById("levelsSummary");
    summaryDiv.innerHTML = scenarios.map((s) => `
        <div class="axis-item">
            <strong>${s.axisLabel}</strong><br>
            <span class="axis-level">${getLevelName(userScores[s.axis])}</span>
        </div>
    `).join("");

    const ctx = document.getElementById("lianaCompass").getContext("2d");
    if (compassChart) {
        compassChart.destroy();
    }
    compassChart = new Chart(ctx, {
        type: "radar",
        data: {
            labels: ["Équilibre CROUS", "Écoute satiété", "Esprit critique IA", "Rythme & Eau"],
            datasets: [{
                data: [userScores.equilibre, userScores.ecoute, userScores.critique, userScores.rythme],
                backgroundColor: "rgba(83, 158, 121, 0.25)",
                borderColor: "#143d29",
                pointBackgroundColor: "#143d29",
                borderWidth: 2
            }]
        },
        options: {
            scales: { r: { min: 0, max: 100, ticks: { display: false } } },
            plugins: { legend: { display: false } }
        }
    });
}

function restartGame() {
    currentStep = 0;
    userScores = { equilibre: 50, ecoute: 50, critique: 50, rythme: 50 };
    document.getElementById("resultCard").style.display = "none";
    document.getElementById("quizCard").style.display = "block";
    loadScenario();
}

document.addEventListener("DOMContentLoaded", loadScenario);
