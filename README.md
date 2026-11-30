# 🥗 Nutr’IA Campus

> *"Photographier son plat au CROUS, comprendre ce qu’on mange, progresser en jouant."*

Application web mobile-first destinée aux étudiants pour analyser en un clic leur plateau repas universitaire grâce à une intelligence artificielle de vision, avec une mascotte complice et un système de gamification.

---

## 👥 L'Équipe & Rôles

* **Rajan POUNIANDY (Coordonnateur) :** Architecture globale, coordination et développement Backend (API FastAPI, logique IA Gemini, routes).
* **Maya LOUAFI (Coordonnatrice) :** Suivi du projet, coordination et structuration de la documentation / données.
* **Enzo Amable MAILLOT CADET (Producteur) :** Développement Backend (API Python/FastAPI, base de données Supabase, calculs nutritionnels).
* **Arthur PAYET (Distributeur) :** Développement Frontend (Interface Mobile-first, caméra, intégration UI/UX, déploiement Vercel).
* **Sania HASSANALY (Éditeur) :** Conception des règles de gamification (barème XP, badges), rédaction et contenus.

---

## 🛠️ Stack Technique (100 % Gratuite)

* **Backend :** Python 3 + **FastAPI** + **Uvicorn**
* **Intelligence Artificielle :** Google Gemini Vision API (modèle multimodal rapide via Google AI Studio)
* **Frontend :** HTML5 / CSS3 / JavaScript natif (Mobile-first, requêtes `fetch`)
* **Données & BDD :** Supabase (PostgreSQL) & Référentiel CIQUAL (Anses)
* **Hébergements prévus :** Vercel (Frontend) & Render / Koyeb (Backend)

---

## 🚀 Démarrage Rapide (Tester le Backend chez soi)

Suivez ce guide pas-à-pas pour lancer et tester le serveur d'API en local sur votre ordinateur.

### 1. Prérequis
* Avoir installé **Python 3.10+** et **Git**.
* Avoir une clé d'API Google Gemini gratuite (à récupérer en 1 clic sur [Google AI Studio](https://aistudio.google.com/)).

---

### 2. Cloner le projet
Dans votre terminal :
```bash
git clone git@github.com:rajanpouniandy981-droid/Nutri-IA-CAMPUS-.git
cd Nutri-IA-CAMPUS-
```

---

### 3. Créer et activer l'environnement virtuel

**Sur Windows (Git Bash) :**
```bash
python -m venv venv
source venv/Scripts/activate
```

**Sur Windows (PowerShell) :**
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```

*(Vous devez voir `(venv)` s'afficher au début de votre ligne de commande).*

---

### 4. Installer les dépendances
```bash
pip install -r backend/requirements.txt
```

---

### 5. Configurer la clé d'API (Fichier `.env`)
1. À la racine du projet (ou dans `backend/`), créez un fichier nommé **`.env`** (à partir du modèle `.env.example`).
2. Ajoutez votre clé API Google :
```text
GEMINI_API_KEY=AIzaSy...VotreCleIci
```
*(⚠️ **Important :** Ne commitez JAMAIS votre fichier `.env` sur GitHub, il contient vos accès secrets).*

---

### 6. Lancer le serveur local
Depuis la racine du projet, exécutez :
```bash
uvicorn backend.app.main:app --reload
```

Le serveur tourne désormais sur : **http://127.0.0.1:8000** 🎉

---

## 🧪 Tester l'analyse de plateau en direct (Swagger UI)

Vous n'avez pas besoin d'attendre l'interface frontend pour tester l'IA ! FastAPI intègre une documentation interactive :

1. Ouvrez votre navigateur sur : **[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)**
2. Déroulez la route verte **`POST /api/scan`**.
3. Cliquez sur le bouton **`Try it out`** en haut à droite.
4. Cliquez sur **`Choisir un fichier`** et sélectionnez une photo de plateau repas ou de plat.
5. Cliquez sur le gros bouton bleu **`Execute`**.

### 📦 Format de la réponse renvoyée au Frontend
Le serveur renvoie un objet JSON structuré prêt pour l'affichage :
```json
{
  "success": true,
  "meal_title": "Sauté mijoté, Purée & Haricots verts",
  "mascot_message": "Franchement masterclass ce plateau, t'as des bons légumes, des féculents réconfortants et même la salade pour les fibres ! Finis bien ton verre d'eau pour éviter le coup de barre en amphi à 14h. Bon app' l'artiste !",
  "foods_detected": [
    "Sauté de viande en sauce",
    "Purée de patate douce",
    "Haricots verts",
    "Salade composée",
    "Petit pain blanc"
  ],
  "estimated_calories": 710,
  "quick_verdict": "Équilibré et parfait pour carburer !"
}
```

---

## 📁 Arborescence du Projet

```text
nutria-campus/
├── .github/ISSUE_TEMPLATE/   # Modèles de tickets GitHub
├── backend/                  # API Python FastAPI (Rajan & Enzo)
│   ├── app/
│   │   ├── api/             # Routes HTTP (scan.py)
│   │   ├── models/          # Schémas de validation Pydantic (schemas.py)
│   │   ├── services/        # Logique IA Gemini (gemini_service.py)
│   │   └── main.py          # Point d'entrée de l'application
│   ├── requirements.txt     # Liste des bibliothèques Python
│   └── .env.example         # Modèle public des variables d'environnement
├── frontend/                 # Application Mobile-first (Arthur)
│   ├── assets/              # Styles CSS, images et icônes
│   ├── js/                  # Scripts JavaScript (caméra, appels API)
│   └── index.html           # Page principale
├── docs/                     # Spécifications & Règles (Maya & Sania)
│   ├── rules-gamification.md# Barème XP, règles et badges
│   └── ciqual-sample.json   # Échantillon nutritionnel CIQUAL
├── .gitignore                # Fichiers ignorés par Git (venv, .env, cache)
├── LICENSE                   # Licence MIT
└── README.md                 # Cette documentation
```

---

## 📌 Bonnes Pratiques de Travail pour l'Équipe

1. **Toujours travailler dans le venv :** Vérifiez que `(venv)` est actif avant d'installer un paquet ou de lancer Uvicorn.
2. **Ne jamais commiter de secrets :** Le fichier `.env` doit rester ignoré par Git.
3. **Mettre à jour les dépendances :** Si vous ajoutez un nouveau paquet avec `pip install`, pensez à mettre à jour le fichier :
   ```bash
   pip freeze > backend/requirements.txt
   ```
4. **Conventions de commits :**
   * `feat: ...` pour une nouvelle fonctionnalité
   * `fix: ...` pour la correction d'un bug
   * `docs: ...` pour la documentation
