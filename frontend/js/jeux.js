// ==========================================
// JEUX NUTRITION & BOUSSOLE LIANA (jeux.js)
// ==========================================

const COMPASS_AXES = [
    { key: "equilibre", label: "Équilibre PNNS", desc: "Associations légumes, féculents/grains et protéines" },
    { key: "ecoute", label: "Écoute de soi", desc: "Repérer la vraie faim, la satiété et l'énergie" },
    { key: "rythme", label: "Rythme & Mastication", desc: "Temps de repas et pause entre les cours" },
    { key: "hydratation", label: "Hydratation", desc: "Eau régulière, forte chaleur, choix des boissons" },
    { key: "critique", label: "Esprit critique IA", desc: "Repérer les biais 2D, sauces et portions cachées" },
    { key: "budget", label: "Choix & Budget Campus", desc: "S'adapter au CROUS, aux révisions et au budget" }
];

const DEFAULT_SCORES = {
    equilibre: 55,
    ecoute: 55,
    rythme: 55,
    hydratation: 55,
    critique: 55,
    budget: 55
};

let currentDifficulty = "decouverte";
let compassChart = null;

// ---------- Sauvegarde de la boussole ----------
// Connecté·e : dans le compte (profils.boussole, protégé par RLS), donc la même sur tous les appareils.
// Sans compte : dans ce navigateur seulement (localStorage).
// "precedent" = l'état au début de la dernière partie, pour comparer à soi-même (jamais aux autres).
const CLE_SCORES = "nutria_compass_v2";
const CLE_PRECEDENT = "nutria_compass_prev";
let boussole = { scores: { ...DEFAULT_SCORES }, precedent: { ...DEFAULT_SCORES } };
let compte = null; // { id, phrase } quand la boussole est gardée dans le compte

function nettoyerScores(brut) {
    const propre = { ...DEFAULT_SCORES };
    if (brut && typeof brut === "object") {
        COMPASS_AXES.forEach(({ key }) => {
            const v = Number(brut[key]);
            if (Number.isFinite(v)) propre[key] = Math.min(100, Math.max(0, Math.round(v)));
        });
    }
    return propre;
}

function lireLocal(cle) {
    try { return JSON.parse(localStorage.getItem(cle)); } catch (_) { return null; }
}

async function chargerBoussole() {
    const local = { scores: lireLocal(CLE_SCORES), precedent: lireLocal(CLE_PRECEDENT) };
    boussole = { scores: nettoyerScores(local.scores), precedent: nettoyerScores(local.precedent) };
    if (!window.Session?.configuree) return;
    const utilisateur = await Session.utilisateurConnecte();
    if (!utilisateur) return;
    const { data: profil, error } = await Session.sb.from("profils")
        .select("boussole,phrase_liana").eq("user_id", utilisateur.id).maybeSingle();
    if (error || !profil) return; // pas encore de profil (consentement) ou schéma pas à jour : on reste en local
    compte = { id: utilisateur.id, phrase: profil.phrase_liana || "" };
    if (profil.boussole?.scores) {
        boussole = { scores: nettoyerScores(profil.boussole.scores), precedent: nettoyerScores(profil.boussole.precedent) };
    } else if (local.scores) {
        await sauverBoussole(); // première connexion : on garde ce qui avait été joué sans compte
    }
    // La boussole est maintenant dans le compte : on n'en laisse pas de copie sur l'appareil
    localStorage.removeItem(CLE_SCORES);
    localStorage.removeItem(CLE_PRECEDENT);
}

async function sauverBoussole() {
    if (compte) {
        const { error } = await Session.sb.from("profils")
            .update({ boussole: { ...boussole, maj_le: new Date().toISOString() } }).eq("user_id", compte.id);
        if (!error) return;
    }
    localStorage.setItem(CLE_SCORES, JSON.stringify(boussole.scores));
    localStorage.setItem(CLE_PRECEDENT, JSON.stringify(boussole.precedent));
}

function loadCompassScores() {
    return { ...boussole.scores };
}

function loadPreviousScores() {
    return { ...boussole.precedent };
}

// Au début d'une partie : on garde une photo de la boussole pour voir le chemin parcouru
function debutPartie() {
    boussole.precedent = { ...boussole.scores };
    sauverBoussole();
}

function updateCompassAxis(axisKey, targetScore) {
    // Moyenne pondérée douce pour refléter une progression concrète sans punition
    boussole.scores[axisKey] = Math.round(boussole.scores[axisKey] * 0.4 + targetScore * 0.6);
    sauverBoussole();
}

function renderTortieFeedback(containerEl, htmlMessage) {
    containerEl.innerHTML = `
        <div class="tortie-feedback-inner">
            <img class="tortie-feedback-avatar" src="Tortue marine souriante en train de saluer.png" alt="Tortie" onerror="this.style.display='none'">
            <div>${htmlMessage}</div>
        </div>
    `;
    containerEl.style.display = "block";
}

// ==========================================
// NAVIGATION HUB / VUES
// ==========================================
function showView(viewId) {
    document.getElementById("hubSection").style.display = viewId === "hubSection" ? "block" : "none";
    document.querySelectorAll(".activity-view").forEach((el) => {
        el.style.display = el.id === viewId ? "block" : "none";
    });
}

// ==========================================
// ACTIVITÉ A : COMPOSE TON PLATEAU AU CROUS
// ==========================================
const TRAY_MISSIONS = [
    {
        id: "tp_algo",
        title: "Mission : 3h de TP d'algo à 14h 💻",
        text: "Il est 12h15 au CROUS. Tu enchaînes avec 3 heures de TP d'informatique et tu veux éviter le coup de barre de 14h.",
        focus: "energy"
    },
    {
        id: "sport",
        title: "Mission : Retour de séance de sport 🏃",
        text: "Tu sors d'une heure et demie de sport sur le campus. Tu veux bien récupérer et recharger tes réserves sans te sentir lourd.",
        focus: "recovery"
    },
    {
        id: "budget",
        title: "Mission : Fin de mois & énergie durable 🪙",
        text: "Petit budget en fin de mois, mais grosse journée de révisions à la BU : compose un plateau rassasiant et équilibré.",
        focus: "budget"
    }
];

const CROUS_FOODS = [
    { id: "crudites", emoji: "🥗", name: "Salade de crudités", slot: "entree", catLabel: "Entrée • Fibres", veg: 50, carb: 0, prot: 0, hydra: 15 },
    { id: "achards", emoji: "🥕", name: "Achards de légumes", slot: "entree", catLabel: "Entrée • Fibres péi", veg: 45, carb: 0, prot: 0, hydra: 10 },
    { id: "cari_poulet", emoji: "🍗", name: "Cari poulet", slot: "plat", catLabel: "Plat • Protéines", veg: 10, carb: 0, prot: 70, hydra: 0 },
    { id: "rougail_saucisse", emoji: "🍲", name: "Rougail saucisse", slot: "plat", catLabel: "Plat • Protéines & Sauce", veg: 10, carb: 0, prot: 55, hydra: 0 },
    { id: "steak_hache", emoji: "🥩", name: "Steak haché", slot: "plat", catLabel: "Plat • Protéines", veg: 0, carb: 0, prot: 70, hydra: 0 },
    { id: "riz_blanc", emoji: "🍚", name: "Riz blanc", slot: "accompagnement", catLabel: "Féculent", veg: 0, carb: 60, prot: 5, hydra: 0 },
    { id: "lentilles", emoji: "🫘", name: "Grains (Lentilles de Cilaos)", slot: "accompagnement", catLabel: "Légumineuse • Fibres + Prot", veg: 25, carb: 50, prot: 35, hydra: 0 },
    { id: "frites", emoji: "🍟", name: "Frites", slot: "accompagnement", catLabel: "Féculent frit", veg: 0, carb: 45, prot: 0, hydra: 0 },
    { id: "pomme", emoji: "🍎", name: "Pomme fraîche", slot: "dessert", catLabel: "Fruit • Fibres", veg: 35, carb: 15, prot: 0, hydra: 15 },
    { id: "yaourt", emoji: "🥛", name: "Yaourt nature", slot: "dessert", catLabel: "Laitage • Protéines", veg: 0, carb: 10, prot: 25, hydra: 10 },
    { id: "creme_choco", emoji: "🍫", name: "Crème dessert chocolat", slot: "dessert", catLabel: "Dessert sucré", veg: 0, carb: 20, prot: 5, hydra: 0 },
    { id: "eau", emoji: "💧", name: "Verre d'eau / Gourde", slot: "boisson", catLabel: "Hydratation pure", veg: 0, carb: 0, prot: 0, hydra: 85 },
    { id: "soda", emoji: "🥤", name: "Soda sucré", slot: "boisson", catLabel: "Boisson sucrée", veg: 0, carb: 25, prot: 0, hydra: 15 }
];

let currentMissionIndex = 0;
let selectedTray = { entree: null, plat: null, accompagnement: null, dessert: null, boisson: null };

function initTrayGame() {
    renderMission();
    renderFoodCounter();
    updateTrayUI();
    document.getElementById("trayFeedbackBox").style.display = "none";
}

function renderMission() {
    const m = TRAY_MISSIONS[currentMissionIndex];
    document.getElementById("trayMissionTitle").textContent = m.title;
    document.getElementById("trayMissionText").textContent = m.text;
}

function renderFoodCounter() {
    const grid = document.getElementById("foodCounterGrid");
    grid.innerHTML = "";
    const hideHints = currentDifficulty === "expert";

    CROUS_FOODS.forEach((food) => {
        const isChosen = selectedTray[food.slot]?.id === food.id;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `food-chip${isChosen ? " chosen" : ""}`;
        btn.innerHTML = `
            <span class="food-chip-emoji">${food.emoji}</span>
            <span class="food-chip-info">
                <span class="food-chip-name">${food.name}</span>
                <span class="food-chip-meta">${hideHints ? food.slot : food.catLabel}</span>
            </span>
        `;
        btn.addEventListener("click", () => toggleFoodOnTray(food));
        grid.appendChild(btn);
    });
}

function toggleFoodOnTray(food) {
    if (selectedTray[food.slot]?.id === food.id) {
        selectedTray[food.slot] = null;
    } else {
        selectedTray[food.slot] = food;
    }
    renderFoodCounter();
    updateTrayUI();
}

function updateTrayUI() {
    const slots = ["entree", "plat", "accompagnement", "dessert", "boisson"];
    let count = 0;
    let veg = 0, carb = 0, prot = 0, hydra = 0;

    slots.forEach((s) => {
        const slotEl = document.querySelector(`.tray-slot[data-slot="${s}"]`);
        const contentEl = document.getElementById(`slot-${s}`);
        const item = selectedTray[s];
        if (item) {
            count++;
            slotEl.classList.add("filled");
            contentEl.textContent = `${item.emoji} ${item.name}`;
            veg += item.veg;
            carb += item.carb;
            prot += item.prot;
            hydra += item.hydra;
        } else {
            slotEl.classList.remove("filled");
            contentEl.textContent = "Vide";
        }
    });

    const clamp = (v) => Math.min(100, v);
    const vPct = clamp(veg), cPct = clamp(carb), pPct = clamp(prot), hPct = clamp(hydra);

    document.getElementById("trayCountBadge").textContent = `${count} / 5 éléments`;
    document.getElementById("barVeg").style.width = `${vPct}%`;
    document.getElementById("pctVeg").textContent = `${vPct}%`;
    document.getElementById("barCarb").style.width = `${cPct}%`;
    document.getElementById("pctCarb").textContent = `${cPct}%`;
    document.getElementById("barProt").style.width = `${pPct}%`;
    document.getElementById("pctProt").textContent = `${pPct}%`;
    document.getElementById("barHydra").style.width = `${hPct}%`;
    document.getElementById("pctHydra").textContent = `${hPct}%`;
}

function validateTray() {
    const items = Object.values(selectedTray).filter(Boolean);
    const fb = document.getElementById("trayFeedbackBox");

    if (items.length < 3) {
        renderTortieFeedback(fb, "<strong>Tortie :</strong> Choisis au moins 3 éléments sur le comptoir pour composer un vrai plateau CROUS !");
        return;
    }

    const hasVeg = (selectedTray.entree?.veg > 0) || (selectedTray.accompagnement?.id === "lentilles") || (selectedTray.dessert?.id === "pomme");
    const hasWater = selectedTray.boisson?.id === "eau";
    const hasSoda = selectedTray.boisson?.id === "soda";
    const hasLentils = selectedTray.accompagnement?.id === "lentilles";
    const hasFrites = selectedTray.accompagnement?.id === "frites";
    const hasCreme = selectedTray.dessert?.id === "creme_choco";
    const hasProt = Boolean(selectedTray.plat);

    let eqScore = 50;
    if (hasVeg) eqScore += 20;
    if (hasProt) eqScore += 15;
    if (selectedTray.accompagnement) eqScore += 10;
    if (hasLentils) eqScore += 10;
    if (hasFrites && hasCreme) eqScore -= 15;
    eqScore = Math.max(35, Math.min(98, eqScore));

    const hydraScore = hasWater ? 95 : hasSoda ? 40 : 60;

    updateCompassAxis("equilibre", eqScore);
    updateCompassAxis("hydratation", hydraScore);
    if (TRAY_MISSIONS[currentMissionIndex].focus === "budget") {
        updateCompassAxis("budget", eqScore);
    }

    let message = "<strong>Tortie :</strong> ";
    if (eqScore >= 85 && hasWater) {
        message += "Superbe composition ! Ton plateau associe protéines, énergie durable et fibres, avec de l'eau pour garder les idées claires jusqu'au soir. Tu évites le coup de barre post-repas.";
    } else if (hasFrites || hasSoda || hasCreme) {
        message += "Plateau gourmand ! Par contre, l'excès de sucres rapides ou de friture risque de demander beaucoup d'énergie à ta digestion en début d'après-midi. Pense à glisser une crudité, des grains ou un verre d'eau la prochaine fois.";
    } else if (!hasVeg) {
        message += "Tu as une bonne base d'énergie, mais il manque des fibres (crudités, achards, lentilles ou fruit) pour ralentir l'absorption des glucides et te caler durablement.";
    } else {
        message += "Bon équilibre d'ensemble ! Pense juste au verre d'eau pour accompagner ton repas et faciliter ta concentration en cours.";
    }

    renderTortieFeedback(fb, message);
}

// ==========================================
// ACTIVITÉ B : DÉTECTIVE ANTI-IA
// ==========================================
const DETECTIVE_CASES = [
    {
        emoji: "🍛",
        title: "Cas 1 : Rougail saucisse + Riz blanc",
        scene: "Une barquette généreuse de rougail saucisse maison posée sur du riz blanc bien tassé dans le fond.",
        aiClaim: "« Plat simple : environ 420 kcal, faible en lipides. »",
        traps: [
            { id: "huile", text: "L'huile de cuisson et la graisse des saucisses dans la sauce sont invisibles en 2D.", isTrap: true },
            { id: "riz_tasse", text: "Le riz tassé sous la viande a un volume bien plus grand que ce que la caméra devine.", isTrap: true },
            { id: "assiette_ronde", text: "L'IA ne sait pas reconnaître si l'assiette est en carton ou en porcelaine.", isTrap: false },
            { id: "sel", text: "L'IA confond la couleur des tomates avec celle d'une salade de fruits.", isTrap: false }
        ],
        explanation: "<strong>Tortie :</strong> Bravo détective ! En 2D, une photo ne mesure ni la profondeur du riz caché sous la sauce, ni la densité d'huile de cuisson. Sur les plats mijotés péi, l'IA sous-estime très souvent les lipides et les portions réelles."
    },
    {
        emoji: "🥗",
        title: "Cas 2 : Salade César au self",
        scene: "Un grand bol de laitue avec du poulet pané, des croûtons frits, du parmesan râpé et une sauce crémeuse déjà mélangée.",
        aiClaim: "« Salade verte ultra-légère : 180 kcal, idéal régime. »",
        traps: [
            { id: "sauce", text: "La vinaigrette crémeuse enrobe les feuilles et n'est pas détectée comme source principale de lipides.", isTrap: true },
            { id: "croutons", text: "La panure du poulet et les croûtons frits ajoutent beaucoup de glucides/graisses ignorés.", isTrap: true },
            { id: "bol_profond", text: "Le fond du bol contient souvent plus d'ingrédients denses qu'il n'y paraît.", isTrap: true },
            { id: "laitue_verte", text: "La couleur verte trompe l'IA sur le taux de vitamines de la laitue.", isTrap: false }
        ],
        explanation: "<strong>Tortie :</strong> Le mot « salade » et la couleur verte piègent souvent les IA ! Une sauce riche, des croûtons et du poulet pané changent complètement le profil du plat."
    },
    {
        emoji: "🥖",
        title: "Cas 3 : Pain bouchon gratiné",
        scene: "Un demi-pain baguette garni de bouchons, fromage fondu gratiné au four et sauce soja / piment à l'intérieur.",
        aiClaim: "« Sandwich jambon-fromage classique : 310 kcal. »",
        traps: [
            { id: "cache_pain", text: "Le pain refermé cache la quantité réelle de bouchons et de sauce à l'intérieur.", isTrap: true },
            { id: "culturel", text: "L'IA entraîne ses modèles sur des sandwichs occidentaux et méconnaît les spécialités locales.", isTrap: true },
            { id: "fromage_fondu", text: "L'épaisseur du fromage gratiné est impossible à peser sur une simple photo.", isTrap: true },
            { id: "fourchette", text: "L'absence de couverts empêche l'IA de calculer la température du pain.", isTrap: false }
        ],
        explanation: "<strong>Tortie :</strong> Bien vu ! Les sandwichs fermés et les spécialités locales (pain bouchon, samoussas, carry) sont deux grands angles morts des IA entraînées majoritairement sur des plats américains ou européens."
    },
    {
        emoji: "🧃",
        title: "Cas 4 : Verre de jus de fruit orange",
        scene: "Un grand verre de nectar d'orange industriel acheté au distributeur du campus.",
        aiClaim: "« 1 portion de fruit frais pressé, riche en fibres : 90 kcal. »",
        traps: [
            { id: "fibres", text: "L'IA ne peut pas voir si le jus contient encore les fibres du fruit ou s'il s'agit d'un nectar filtré.", isTrap: true },
            { id: "sucres_ajoutes", text: "Impossible à l'œil nu de distinguer un 100 % pur jus d'une boisson aux sucres ajoutés.", isTrap: true },
            { id: "verre_transparence", text: "La transparence du verre empêche la caméra de voir la couleur orange.", isTrap: false },
            { id: "paille", text: "La présence d'une paille fausse la détection de la table.", isTrap: false }
        ],
        explanation: "<strong>Tortie :</strong> Exactement ! Deux liquides de même couleur peuvent avoir des compositions opposées (fruit entier vs nectar sucré sans fibres). L'IA ne lit pas l'étiquette à ta place !"
    }
];

let detectiveIndex = 0;

function initDetectiveGame() {
    detectiveIndex = 0;
    loadDetectiveCase();
}

function loadDetectiveCase() {
    const c = DETECTIVE_CASES[detectiveIndex];
    document.getElementById("detectiveStepBadge").textContent = `Cas ${detectiveIndex + 1} / ${DETECTIVE_CASES.length}`;
    document.getElementById("detectiveTitle").textContent = c.title;
    document.getElementById("detectiveEmoji").textContent = c.emoji;
    document.getElementById("detectiveScene").textContent = c.scene;
    document.getElementById("detectiveAiClaim").textContent = c.aiClaim;
    document.getElementById("detectiveFeedbackBox").style.display = "none";
    document.getElementById("validateDetectiveBtn").style.display = "inline-block";
    document.getElementById("nextDetectiveBtn").style.display = "none";

    const trapCount = c.traps.filter((t) => t.isTrap).length;
    document.getElementById("detectiveInstruction").textContent =
        currentDifficulty === "expert"
            ? "Coche les vrais angles morts que l'IA a ratés :"
            : `Coche les ${trapCount} vrais angles morts que l'IA a ratés :`;

    const container = document.getElementById("detectiveTrapsContainer");
    container.innerHTML = "";
    c.traps.forEach((t) => {
        const label = document.createElement("label");
        label.className = "trap-option";
        label.innerHTML = `
            <input type="checkbox" value="${t.id}" data-trap="${t.isTrap}">
            <span>${t.text}</span>
        `;
        container.appendChild(label);
    });
}

function validateDetectiveCase() {
    const c = DETECTIVE_CASES[detectiveIndex];
    const inputs = [...document.querySelectorAll("#detectiveTrapsContainer input")];
    const checked = inputs.filter((i) => i.checked);

    if (checked.length === 0) {
        renderTortieFeedback(document.getElementById("detectiveFeedbackBox"), "<strong>Tortie :</strong> Coche au moins une piste avant de valider ton enquête !");
        return;
    }

    let goodPicks = 0;
    let totalTraps = c.traps.filter((t) => t.isTrap).length;
    let falseAlarms = 0;

    inputs.forEach((inp) => {
        inp.disabled = true;
        const isTrap = inp.dataset.trap === "true";
        const parent = inp.closest(".trap-option");
        if (isTrap && inp.checked) {
            goodPicks++;
            parent.classList.add("correct-trap");
        } else if (isTrap && !inp.checked) {
            parent.classList.add("missed-trap");
        } else if (!isTrap && inp.checked) {
            falseAlarms++;
        }
    });

    const caseScore = Math.max(40, Math.min(98, Math.round((goodPicks / totalTraps) * 100 - falseAlarms * 15)));
    updateCompassAxis("critique", caseScore);

    renderTortieFeedback(document.getElementById("detectiveFeedbackBox"), c.explanation);
    document.getElementById("validateDetectiveBtn").style.display = "none";
    const nextBtn = document.getElementById("nextDetectiveBtn");
    nextBtn.textContent = detectiveIndex < DETECTIVE_CASES.length - 1 ? "Cas suivant →" : "Voir ma Boussole LIANA 🧭";
    nextBtn.style.display = "inline-block";
}

// ==========================================
// ACTIVITÉ C : BANQUE DE 22 SITUATIONS RÉELLES (REPLAYABLE)
// ==========================================
const SITUATIONS_BANK = [
    {
        axis: "equilibre",
        title: "Plateau express avant un CM de 2h",
        context: "Il est 12h20 au CROUS de Saint-Denis/Tampon et ton cours reprend à 13h30. Qu'assembles-tu ?",
        options: [
            { text: "Cari poisson + Riz + Grains + Crudités + Eau", score: 95, feedback: "<strong>Tortie :</strong> Top ! Fibres, protéines et glucides lents pour tenir tout l'après-midi sans coup de barre." },
            { text: "Barquette de frites + Beignet chocolat + Soda", score: 45, feedback: "<strong>Tortie :</strong> Gare au coup de fatigue de 14h30 ! Les sucres rapides et graisses frites pèsent sur l'attention." }
        ]
    },
    {
        axis: "ecoute",
        title: "Signal de satiété en 8 minutes",
        context: "Tu as avalé ton assiette en 8 minutes en scrollant sur ton téléphone. Tu as encore un léger vide. Que fais-tu ?",
        options: [
            { text: "Je bois un verre d'eau et je discute 10 minutes avec mes potes avant de décider.", score: 95, feedback: "<strong>Tortie :</strong> Parfait ! Il faut 15 à 20 minutes au cerveau pour capter le signal de satiété." },
            { text: "Je file reprendre du pain et une crème dessert immédiatement.", score: 50, feedback: "<strong>Tortie :</strong> Manger vite court-circuite ton ressenti réel et donne souvent une sensation de lourdeur après coup." }
        ]
    },
    {
        axis: "hydratation",
        title: "Forte chaleur en amphi l'après-midi",
        context: "Il fait 31°C dehors et l'amphi n'est pas climatisé. Tu sens ta concentration baisser à 15h.",
        options: [
            { text: "Je bois régulièrement de l'eau à ma gourde par petites gorgées.", score: 95, feedback: "<strong>Tortie :</strong> Une déshydratation même légère (1-2 %) diminue la mémoire et la vigilance en cours." },
            { text: "J'attends d'avoir très soif le soir, ou je prends un soda glacé.", score: 45, feedback: "<strong>Tortie :</strong> La soif est déjà un signal tardif ! Le soda glacé rafraîchit sur le coup mais donne vite encore plus soif." }
        ]
    },
    {
        axis: "rythme",
        title: "Mastication entre deux TD",
        context: "Tu n'as que 25 minutes pour déjeuner entre deux TD. Comment gères-tu ton repas ?",
        options: [
            { text: "Je pose mon téléphone, je prends une portion adaptée et je mâche calmement.", score: 90, feedback: "<strong>Tortie :</strong> Mâcher correctement lance la digestion dès la bouche et évite les ballonnements pendant le TD suivant." },
            { text: "J'engloutis un gros plat très vite tout en révisant mes fiches.", score: 50, feedback: "<strong>Tortie :</strong> Le stress + la vitesse bloquent le confort digestif. Même 15 minutes au calme valent mieux que 15 minutes pressées." }
        ]
    },
    {
        axis: "budget",
        title: "Fin de mois & révisions à la BU",
        context: "Ton budget est serré cette semaine et tu passes la journée à la BU.",
        options: [
            { text: "Je mise sur du riz + lentilles (ou œufs/thon) + une banane ou pomme de saison.", score: 95, feedback: "<strong>Tortie :</strong> Économique, local et ultra-complet : riz + lentilles forment des protéines complètes à tout petit prix !" },
            { text: "Je saute le déjeuner et j'achète des biscuits au distributeur à 16h.", score: 40, feedback: "<strong>Tortie :</strong> Les distributeurs coûtent cher au kilo et créent des montagnes russes d'énergie." }
        ]
    },
    {
        axis: "critique",
        title: "Photo sombre d'un plat en sauce",
        context: "Tu photographies ton carry dans une salle peu éclairée. L'IA indique 260 kcal seulement.",
        options: [
            { text: "Je sais que le manque de lumière et la sauce trompent l'algorithme, je garde du recul.", score: 95, feedback: "<strong>Tortie :</strong> Excellent esprit critique ! L'éclairage et les sauces faussent toujours les estimations visuelles." },
            { text: "Je note 260 kcal dans mon suivi comme une vérité exacte.", score: 45, feedback: "<strong>Tortie :</strong> L'IA donne une tendance, jamais une mesure de laboratoire." }
        ]
    },
    {
        axis: "ecoute",
        title: "Envie sucrée devant les séries le soir",
        context: "Il est 22h devant une série. Tu as envie de chocolat alors que tu as bien dîné à 20h.",
        options: [
            { text: "J'identifie que c'est une envie plaisir : j'en prends 2 carrés en pleine conscience sans culpabiliser.", score: 95, feedback: "<strong>Tortie :</strong> Savoir distinguer faim physique et plaisir conscient évite les frustrations et les excès !" },
            { text: "Je mange toute la tablette machinalement ou je me l'interdis totalement avec frustration.", score: 50, feedback: "<strong>Tortie :</strong> Ni l'excès automatique ni l'interdit strict n'aident sur la durée : le plaisir dosé est ton allié." }
        ]
    },
    {
        axis: "hydratation",
        title: "Café en chaîne avant un partiel",
        context: "Pour réviser un partiel, tu as déjà bu 3 cafés depuis 8h du matin et zéro verre d'eau.",
        options: [
            { text: "Je passe à l'eau ou à une tisane fraîche pour éviter nervosité et déshydratation.", score: 90, feedback: "<strong>Tortie :</strong> Trop de caféine augmente le stress avant un examen ; l'eau stabilise ta concentration." },
            { text: "Je reprends un 4e café ou une boisson énergisante.", score: 40, feedback: "<strong>Tortie :</strong> Attention aux palpitations et au crash d'énergie juste au moment du partiel !" }
        ]
    },
    {
        axis: "equilibre",
        title: "Envie d'un fast-food avec les potes",
        context: "Tes amis proposent un burger-frites le vendredi midi pour fêter la fin des examens.",
        options: [
            { text: "J'y vais avec plaisir et je rééquilibre naturellement le dîner avec légumes et fruit.", score: 95, feedback: "<strong>Tortie :</strong> L'équilibre se construit sur la semaine, pas sur un seul repas ! Profite avec tes potes sans culpabilité." },
            { text: "Je refuse d'y aller par peur des calories ou je saute le repas du soir pour me punir.", score: 50, feedback: "<strong>Tortie :</strong> Sauter un repas pour « compenser » crée de la frustration. Mieux vaut écouter sa faim le soir." }
        ]
    },
    {
        axis: "rythme",
        title: "Petit-déjeuner inexistant à 7h",
        context: "À 7h du matin avant le bus, tu n'as pas du tout faim. Que fais-tu ?",
        options: [
            { text: "Je ne me force pas, j'emporte un fruit et une poignée d'amandes/yaourt pour la pause de 10h.", score: 95, feedback: "<strong>Tortie :</strong> Super écoute de ton corps ! Respecter son appétit matinal tout en prévoyant une collation évite la fringale de 11h." },
            { text: "Je me force à avaler un gros petit-déjeuner qui me donne la nausée, ou je ne prévois rien jusqu'à 13h.", score: 50, feedback: "<strong>Tortie :</strong> Ni se forcer ni se retrouver sans rien à 10h30 n'est confortable. Une petite collation dans le sac règle tout !" }
        ]
    },
    {
        axis: "budget",
        title: "Courses étudiantes sans gaspillage",
        context: "Tu fais tes courses pour la semaine en résidence universitaire avec un petit frigo.",
        options: [
            { text: "J'achète des légumes surgelés nature, des œufs, des légumineuses et des fruits locaux de saison.", score: 95, feedback: "<strong>Tortie :</strong> Les légumes surgelés nature gardent leurs vitamines, ne pourrissent pas et coûtent bien moins cher !" },
            { text: "Je prends uniquement des plats préparés industriels micro-ondables.", score: 45, feedback: "<strong>Tortie :</strong> Pratiques parfois, mais très salés, chers à la portion et peu rassasiants." }
        ]
    },
    {
        axis: "critique",
        title: "L'IA oublie la boisson",
        context: "Sur ta photo de plateau, le verre de jus/soda est coupé sur le bord : l'IA ne le compte pas.",
        options: [
            { text: "Je garde en tête que les boissons sucrées comptent aussi dans mon énergie du repas.", score: 90, feedback: "<strong>Tortie :</strong> Bien remarqué ! Ce qui sort du cadre photo existe quand même dans ton assiette." },
            { text: "Si ce n'est pas sur la photo, ça ne compte pas.", score: 40, feedback: "<strong>Tortie :</strong> Petit biais classique ! L'objectif est de te comprendre toi, pas de tricher avec l'appli." }
        ]
    },
    {
        axis: "hydratation",
        title: "Sortie rando / plage le week-end",
        context: "Tu pars marcher au soleil le dimanche matin avec des amis.",
        options: [
            { text: "Je prends au moins 1,5 L d'eau dans mon sac et je bois avant d'avoir soif.", score: 95, feedback: "<strong>Tortie :</strong> Indispensable sous le soleil réunionnais ! Anticiper la soif protège tes muscles et ton énergie." },
            { text: "Je prends juste une petite canette sucrée pour le trajet.", score: 40, feedback: "<strong>Tortie :</strong> Insuffisant à l'effort et au chaud : le sucre accentue la déshydratation." }
        ]
    },
    {
        axis: "ecoute",
        title: "Coup de barre après le déjeuner",
        context: "Trois jours de suite, tu as envie de dormir en cours à 14h juste après le CROUS.",
        options: [
            { text: "J'observe ce que j'ai mangé ces midis-là (trop gras/sucré ou trop copieux ?) pour ajuster demain.", score: 95, feedback: "<strong>Tortie :</strong> C'est exactement ça la compétence Corps : relier tes sensations réelles à la composition de ton assiette !" },
            { text: "Je me dis que c'est normal et je double le café.", score: 50, feedback: "<strong>Tortie :</strong> Le sommeil après manger est souvent un signal digestif utile à écouter." }
        ]
    },
    {
        axis: "equilibre",
        title: "Végétarien occasionnel au CROUS",
        context: "Aujourd'hui tu n'as pas envie de viande au self. Comment assures-tu tes protéines ?",
        options: [
            { text: "J'associe riz + lentilles/haricots rouges, ou je prends un plat à base d'œuf/fromage + légumes.", score: 95, feedback: "<strong>Tortie :</strong> Céréales + légumineuses (comme le riz-grains péi !) offrent des protéines complètes." },
            { text: "Je prends juste des pâtes nature au beurre.", score: 50, feedback: "<strong>Tortie :</strong> Tu risques d'avoir faim dès 15h sans légumineuses, œufs ou légumes." }
        ]
    },
    {
        axis: "rythme",
        title: "Grignotage tardif pendant les révisions",
        context: "Il est 23h30, tu révises encore et ton ventre commence à gargouiller légèrement.",
        options: [
            { text: "Si c'est une vraie faim, je prends un yaourt ou un fruit léger plutôt que des chips.", score: 90, feedback: "<strong>Tortie :</strong> Répondre à une vraie faim tardive par quelque chose de léger respecte ton corps et ton sommeil." },
            { text: "Je commande un gros menu fast-food ou j'ouvre un paquet de chips entier.", score: 45, feedback: "<strong>Tortie :</strong> Trop gras à minuit, cela perturbe la qualité du sommeil récupérateur dont ton cerveau a besoin." }
        ]
    },
    {
        axis: "budget",
        title: "Panier anti-gaspi sur le campus",
        context: "Une association étudiante propose des fruits et légumes locaux un peu mûrs à prix mini.",
        options: [
            { text: "J'en profite pour faire une compote, une poêlée ou un smoothie maison sans sucre ajouté.", score: 95, feedback: "<strong>Tortie :</strong> Malin, écologique et super bon pour la santé !" },
            { text: "Je préfère ne rien prendre car ils ne sont pas parfaits visuellement.", score: 50, feedback: "<strong>Tortie :</strong> Les fruits bien mûrs sont souvent les plus parfumés et parfaits pour cuisiner à petit prix." }
        ]
    },
    {
        axis: "critique",
        title: "Confiance excessive dans un score",
        context: "Une application met un score « 95/100 » à un plat ultra-transformé allégé en gras mais plein d'additifs.",
        options: [
            { text: "Je regarde la liste d'ingrédients : un aliment simple et peu transformé reste souvent meilleur.", score: 95, feedback: "<strong>Tortie :</strong> Bravo ! Un chiffre automatique ne remplace jamais ton bon sens sur la qualité des aliments." },
            { text: "Si l'algo dit 95/100, c'est forcément parfait.", score: 45, feedback: "<strong>Tortie :</strong> Les scores simplifient parfois trop la réalité nutritionnelle." }
        ]
    },
    {
        axis: "hydratation",
        title: "Eau gazeuse vs boisson aromatisée",
        context: "Tu veux changer de l'eau plate au self du CROUS.",
        options: [
            { text: "Je prends de l'eau gazeuse ou j'ajoute une rondelle de citron/menthe dans ma gourde.", score: 95, feedback: "<strong>Tortie :</strong> Zéro sucre ajouté, 100 % rafraîchissant !" },
            { text: "Je prends une eau aromatisée sucrée en pensant que c'est comme de l'eau.", score: 50, feedback: "<strong>Tortie :</strong> Beaucoup d'eaux aromatisées contiennent autant de sucre qu'un demi-soda !" }
        ]
    },
    {
        axis: "ecoute",
        title: "Assiette trop grande au restaurant",
        context: "On te sert une très grosse assiette le midi et tu sens à 75 % du plat que tu n'as plus faim.",
        options: [
            { text: "J'arrête de manger, et si possible je demande une boîte pour le garder pour ce soir.", score: 95, feedback: "<strong>Tortie :</strong> Respecter sa satiété sans gaspiller, c'est le niveau Maître Tortie !" },
            { text: "Je me force à tout finir pour ne pas laisser dans l'assiette, même si j'ai mal au ventre.", score: 50, feedback: "<strong>Tortie :</strong> Écouter sa limite évite l'inconfort digestif ; garder le reste pour plus tard évite le gâchis." }
        ]
    },
    {
        axis: "equilibre",
        title: "Goûter avant le sport de 18h",
        context: "Il est 16h30 et tu vas courir ou faire du basket à 18h.",
        options: [
            { text: "Une banane + quelques noix/amandes ou un morceau de pain : digeste et énergétique.", score: 95, feedback: "<strong>Tortie :</strong> Parfait ! Facile à digérer avant l'effort tout en donnant du vrai carburant." },
            { text: "Un gros burger ou rien du tout depuis midi.", score: 45, feedback: "<strong>Tortie :</strong> Trop lourd juste avant le sport ou risque d'hypoglycémie !" }
        ]
    },
    {
        axis: "rythme",
        title: "Dîner juste avant de dormir",
        context: "Tu rentres tard à 22h15 et tu vas te coucher à 22h45.",
        options: [
            { text: "Je privilégie un dîner simple et digeste (soupe/légumes, œuf ou yaourt, un peu de féculent).", score: 90, feedback: "<strong>Tortie :</strong> Ton corps dort beaucoup mieux quand il n'a pas un repas très lourd à digérer la nuit." },
            { text: "Je mange un gros repas très épicé et gras juste avant de m'allonger.", score: 45, feedback: "<strong>Tortie :</strong> Attention aux réveils nocturnes et aux reflux." }
        ]
    }
];

let currentSituationsRun = [];
let sitIndex = 0;

function initSituationsGame() {
    // Tirage aléatoire de 6 situations uniques (Fisher-Yates)
    const pool = [...SITUATIONS_BANK];
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    currentSituationsRun = pool.slice(0, 6);
    sitIndex = 0;
    loadSituation();
}

function loadSituation() {
    const s = currentSituationsRun[sitIndex];
    document.getElementById("sitStepBadge").textContent = `Situation ${sitIndex + 1} / ${currentSituationsRun.length}`;
    document.getElementById("sitTitle").textContent = s.title;
    document.getElementById("sitContext").textContent = s.context;
    document.getElementById("sitFeedbackBox").style.display = "none";
    document.getElementById("sitNextBtn").style.display = "none";

    const container = document.getElementById("sitChoicesContainer");
    container.innerHTML = "";
    s.options.forEach((opt) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "choice-btn";
        btn.textContent = opt.text;
        btn.addEventListener("click", () => selectSituationChoice(btn, s.axis, opt));
        container.appendChild(btn);
    });
}

function selectSituationChoice(selectedBtn, axis, option) {
    document.querySelectorAll("#sitChoicesContainer .choice-btn").forEach((b) => {
        b.disabled = true;
        b.classList.remove("selected");
    });
    selectedBtn.classList.add("selected");

    updateCompassAxis(axis, option.score);
    renderTortieFeedback(document.getElementById("sitFeedbackBox"), option.feedback);

    const nextBtn = document.getElementById("sitNextBtn");
    nextBtn.textContent = sitIndex < currentSituationsRun.length - 1
        ? "Situation suivante →"
        : "Découvrir ma Boussole LIANA 🧭";
    nextBtn.style.display = "inline-block";
}

// ==========================================
// BOUSSOLE LIANA 6 AXES + DOUBLE TRACÉ
// ==========================================
function getDescriptiveLevel(score) {
    if (score >= 82) return "Autonome & Stratège 🌿";
    if (score >= 65) return "En bonne voie 🌱";
    return "À explorer avec Tortie 🐢";
}

function showCompassView() {
    showView("compassView");
    const scores = loadCompassScores();
    const prevScores = loadPreviousScores();

    const phrase = document.getElementById("phraseLiana");
    phrase.hidden = !compte?.phrase;
    if (compte?.phrase) {
        phrase.innerHTML = `<strong>Ma phrase LIANA</strong><p></p>`;
        phrase.querySelector("p").textContent = compte.phrase;
    }
    document.getElementById("compassSauvegarde").innerHTML = compte
        ? "Ta boussole est gardée dans ton compte : tu la retrouves sur tous tes appareils."
        : `Sans compte, ta boussole reste sur cet appareil. <a href="profil.html">Connecte-toi</a> pour la garder et ajouter ta phrase LIANA.`;

    const summaryDiv = document.getElementById("levelsSummary");
    summaryDiv.innerHTML = COMPASS_AXES.map((ax) => `
        <div class="axis-item">
            <strong>${ax.label}</strong>
            <span class="axis-level">${getDescriptiveLevel(scores[ax.key])}</span>
            <span class="axis-desc">${ax.desc}</span>
        </div>
    `).join("");

    // Trouver l'axe à explorer en priorité avec bienveillance
    let lowestAxis = COMPASS_AXES[0];
    COMPASS_AXES.forEach((ax) => {
        if (scores[ax.key] < scores[lowestAxis.key]) lowestAxis = ax;
    });

    renderTortieFeedback(
        document.getElementById("compassTortieAdvice"),
        `<strong>Tortie :</strong> Voici ton miroir du moment ! Tu es particulièrement à l'aise sur tes points forts, et si tu veux continuer à explorer en douceur, jette un œil à l'axe <strong>« ${lowestAxis.label} »</strong> lors de ton prochain passage au CROUS.`
    );

    const ctx = document.getElementById("lianaCompass").getContext("2d");
    if (compassChart) {
        compassChart.destroy();
    }
    compassChart = new Chart(ctx, {
        type: "radar",
        data: {
            labels: COMPASS_AXES.map((a) => a.label),
            datasets: [
                {
                    label: "Profil actuel",
                    data: COMPASS_AXES.map((a) => scores[a.key]),
                    backgroundColor: "rgba(83, 158, 121, 0.28)",
                    borderColor: "#143d29",
                    pointBackgroundColor: "#143d29",
                    borderWidth: 2.5
                },
                {
                    label: "Bilan précédent / Repère",
                    data: COMPASS_AXES.map((a) => prevScores[a.key]),
                    backgroundColor: "rgba(203, 228, 211, 0.15)",
                    borderColor: "#539e79",
                    borderDash: [5, 5],
                    pointBackgroundColor: "#539e79",
                    borderWidth: 1.8
                }
            ]
        },
        options: {
            scales: {
                r: {
                    min: 0,
                    max: 100,
                    ticks: { display: false }
                }
            },
            plugins: {
                legend: {
                    display: true,
                    position: "bottom",
                    labels: {
                        boxWidth: 12,
                        color: "#143d29",
                        font: { size: 12, weight: "600" }
                    }
                }
            }
        }
    });
}

// ==========================================
// INITIALISATION DES ÉVÉNEMENTS
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    chargerBoussole().catch(() => {});

    // Sélecteur de difficulté
    document.querySelectorAll(".diff-pill").forEach((pill) => {
        pill.addEventListener("click", () => {
            document.querySelectorAll(".diff-pill").forEach((p) => p.classList.remove("active"));
            pill.classList.add("active");
            currentDifficulty = pill.dataset.diff;
        });
    });

    // Boutons d'activités
    document.querySelectorAll(".activity-tile").forEach((tile) => {
        tile.addEventListener("click", () => {
            const act = tile.dataset.activity;
            debutPartie();
            if (act === "tray") {
                showView("trayView");
                initTrayGame();
            } else if (act === "detective") {
                showView("detectiveView");
                initDetectiveGame();
            } else if (act === "situations") {
                showView("situationsView");
                initSituationsGame();
            }
        });
    });

    // Bouton Boussole directe
    document.getElementById("openCompassBtn").addEventListener("click", showCompassView);

    // Boutons retour au hub
    document.querySelectorAll("[data-back]").forEach((btn) => {
        btn.addEventListener("click", () => showView("hubSection"));
    });

    // Activité A : interactions plateau
    document.getElementById("newTrayMissionBtn").addEventListener("click", () => {
        currentMissionIndex = (currentMissionIndex + 1) % TRAY_MISSIONS.length;
        renderMission();
    });

    document.querySelectorAll(".tray-slot").forEach((slotEl) => {
        slotEl.addEventListener("click", () => {
            const s = slotEl.dataset.slot;
            if (selectedTray[s]) {
                selectedTray[s] = null;
                renderFoodCounter();
                updateTrayUI();
            }
        });
    });

    document.getElementById("resetTrayBtn").addEventListener("click", () => {
        selectedTray = { entree: null, plat: null, accompagnement: null, dessert: null, boisson: null };
        renderFoodCounter();
        updateTrayUI();
        document.getElementById("trayFeedbackBox").style.display = "none";
    });

    document.getElementById("validateTrayBtn").addEventListener("click", validateTray);

    // Activité B : Détective
    document.getElementById("validateDetectiveBtn").addEventListener("click", validateDetectiveCase);
    document.getElementById("nextDetectiveBtn").addEventListener("click", () => {
        detectiveIndex++;
        if (detectiveIndex < DETECTIVE_CASES.length) {
            loadDetectiveCase();
        } else {
            showCompassView();
        }
    });

    // Activité C : Situations
    document.getElementById("sitNextBtn").addEventListener("click", () => {
        sitIndex++;
        if (sitIndex < currentSituationsRun.length) {
            loadSituation();
        } else {
            showCompassView();
        }
    });

    // Réinitialiser la boussole
    document.getElementById("resetCompassBtn").addEventListener("click", () => {
        boussole = { scores: { ...DEFAULT_SCORES }, precedent: { ...DEFAULT_SCORES } };
        sauverBoussole();
        showCompassView();
    });
});
