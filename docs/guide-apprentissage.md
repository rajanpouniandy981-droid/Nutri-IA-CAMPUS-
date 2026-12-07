# 🎓 Le Grand Guide d'Apprentissage — Nutr’IA Campus
> **Auteur :** Rajan POUNIANDY (Coordonnateur & Développeur Backend)  
> **Projet :** Nutr’IA Campus (SAÉ Universitaire)  
> **Objectif du document :** Fiche de révision exhaustive retraçant toutes les notions, le vocabulaire technique, les outils et l'architecture maîtrisés depuis le début du projet.

---

```mermaid
flowchart LR
    subgraph Client["📱 CLIENT (Arthur & Utilisateurs)"]
        A["Navigateur / Smartphone<br>HTML / CSS / JS"]
    end

    subgraph HostingFront["☁️ HÉBERGEMENT FRONTEND"]
        V["Vercel<br>(CDN mondial 24h/24)"]
    end

    subgraph HostingBack["☁️ HÉBERGEMENT BACKEND"]
        R["Render<br>(Serveur Linux Python)"]
        F["FastAPI + Uvicorn<br>(Routes HTTP & Logique)"]
    end

    subgraph AI["🧠 INTELLIGENCE ARTIFICIELLE"]
        G["Google Gemini API<br>(Vision Multimodale)"]
    end

    A -->|1. Visite le site| V
    A -->|2. Envoie photo (fetch POST)| R
    R --> F
    F -->|3. Analyse l'assiette| G
    G -->|4. JSON structuré (Mascotte)| F
    F -->|5. Réponse JSON| A
```

---

## 🧭 1. Le Point de Départ & La Vue d'Ensemble

Au lancement du projet, tu partais de **zéro connaissance en développement web**. Aujourd'hui, tu as conçu et déployé une application connectée à une IA de pointe en production dans le Cloud.

### La séparation fondamentale : Frontend vs Backend

| Domaine | Qu'est-ce que c'est ? | Qui s'en occupe ? | Outils utilisés | Rôle dans Nutr'IA Campus |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend** *(La vitrine)* | Tout ce que l'utilisateur voit et touche sur son écran (boutons, animations, couleurs, caméra). | Arthur (avec ton aide) | HTML5, CSS3, JavaScript | Affiche le tableau de bord, déclenche l'appareil photo, présente la mascotte tortue. |
| **Backend** *(Les coulisses / la cuisine)* | Le serveur distant qui effectue les calculs, applique la sécurité, parle aux IA et gère les données. | **Toi (Rajan)** & Enzo | Python, FastAPI, Uvicorn | Réceptionne la photo, vérifie sa validité, interroge l'IA Gemini, calcule les calories. |
| **API** *(Le serveur de salle)* | La passerelle de communication qui permet au Frontend et au Backend de se parler. | Toi | Routes HTTP (`POST /api/scan`) | Reçoit l'image et renvoie les données structurées en JSON. |

---

## 🛠️ 2. L'Atelier du Développeur (Outils & Environnement)

Avant d'écrire la moindre ligne de code métier, un développeur prépare son atelier de travail.

### A. Le Terminal (Git Bash)
Le terminal est l'interface texte permettant de piloter l'ordinateur sans passer par la souris.
* `cd <chemin>` (*Change Directory*) : Se déplacer d'un dossier à un autre.
* `ls` (*List*) : Voir tous les fichiers présents dans le dossier actuel.
* `mkdir <nom>` (*Make Directory*) : Créer un nouveau dossier.
* `touch <nom>` : Créer un nouveau fichier vide.
* `Ctrl + C` : Arrêter un processus en cours d'exécution (comme le serveur Uvicorn).

### B. L'Environnement Virtuel Python (`venv`)
* **Le problème sans `venv` :** Si tu installes des paquets Python directement sur ton PC, ils se mélangent. Deux projets différents avec des versions différentes entrent en conflit.
* **La solution :** Un dossier `venv` crée une **bulle étanche** dédiée uniquement à ton projet.
* **Commandes clés :**
  * `python -m venv venv` : Crée la bulle isolée.
  * `source venv/Scripts/activate` : Active la bulle (le préfixe `(venv)` apparaît devant la ligne de commande).
* **`requirements.txt` :** La "liste de courses" textuelle des outils installés. Elle permet à Enzo ou au serveur Render d'installer la même configuration en une seule commande : `pip install -r requirements.txt`.

### C. Git & GitHub (Gestion de versions)
* **Git :** Le logiciel installé sur ton PC qui enregistre des "photos instantanées" (*commits*) de ton code dans le temps.
* **GitHub :** La plateforme en ligne (dans le Cloud) qui héberge une copie de sauvegarde de ton dépôt et permet le travail collaboratif à 5.
* **Commandes indispensables :**
  * `git status` : Voir les fichiers modifiés, ajoutés ou non suivis.
  * `git add .` : Mettre tous les fichiers modifiés dans le "panier" pour la prochaine sauvegarde.
  * `git commit -m "message"` : Valider la sauvegarde avec un message explicatif clair (norme *Conventional Commits* : `feat:`, `fix:`, `chore:`, `docs:`).
  * `git push` : Envoyer ses commits locaux vers GitHub.
  * `git pull` : Récupérer le travail envoyé par ses équipiers.

### D. La Sécurité des Clés & Git (GitHub Push Protection)
* **`.gitignore` :** Fichier listant tout ce que Git doit **ignorer** et ne jamais envoyer sur internet (le dossier lourd `venv/`, les caches Python `__pycache__/`, et surtout le fichier secret `.env`).
* **`.env` vs `.env.example` :**
  * `.env` : Contient tes vraies clés secrètes (`GEMINI_API_KEY=AIzaSy...`). Reste STRICTEMENT sur ton ordinateur.
  * `.env.example` : Fichier modèle public partagé sur GitHub, contenant des valeurs d'exemple (`GEMINI_API_KEY=votre_cle_ici`) pour guider tes coéquipiers sans exposer tes secrets.
* **GitHub Push Protection :** Le robot de GitHub qui analyse le code lors d'un `git push` et bloque l'envoi si une vraie clé secrète s'y trouve par mégarde.

---

## ⚡ 3. Le Cœur du Backend : FastAPI & Uvicorn

```mermaid
classDiagram
    class ScanResponse {
        +bool success
        +string meal_title
        +string mascot_message
        +string[] foods_detected
        +int estimated_calories
        +string quick_verdict
    }
    class GeminiService {
        +analyze_tray_with_mascot(image_bytes) dict
    }
    class APIRoute {
        +POST /api/scan(image: UploadFile) ScanResponse
    }

    APIRoute --> GeminiService : Appelle
    APIRoute --> ScanResponse : Valide et renvoie
```

### A. FastAPI
FastAPI est un framework Python moderne, réputé pour sa rapidité et son élégance. Ses super-pouvoirs :
1. **Validation automatique des données :** Grâce à des classes Python, FastAPI vérifie que chaque donnée reçue et envoyée a le bon format.
2. **Documentation interactive gratuite (Swagger UI) :** En ouvrant l'adresse `/docs` dans ton navigateur, FastAPI fabrique automatiquement une interface graphique pour tester tes routes sans avoir écrit une seule ligne de HTML !

### B. Uvicorn
C'est le **moteur ASGI** (*Asynchronous Server Gateway Interface*). C'est lui qui écoute les connexions réseau HTTP et fait tourner ton code Python FastAPI.
* `--reload` : Option magique de développement. Dès que tu fais `Ctrl + S` sur un fichier Python, Uvicorn redémarre instantanément sans intervention manuelle.

### C. Pydantic & Schémas de Données (`schemas.py`)
Pydantic agit comme le **vigile à l'entrée et à la sortie de ton API**.
* Tu définis une classe héritant de `BaseModel` (comme `ScanResponse`).
* Tu spécifies les types attendus (`str`, `int`, `List[str]`, etc.).
* Si une donnée manque ou n'est pas du bon type, FastAPI renvoie un message d'erreur clair au lieu de faire planter le serveur.

### D. CORS (*Cross-Origin Resource Sharing*)
* **Le problème de sécurité :** Par défaut, un navigateur internet interdit à une page web hébergée à une adresse (ex: `http://localhost:5500` ou Vercel) d'interroger un serveur situé à une autre adresse (ex: `http://127.0.0.1:8000` ou Render).
* **La solution :** Le middleware CORS (`CORSMiddleware`) dans `main.py` ajoute une autorisation explicite dans les en-têtes HTTP disant au navigateur : *"Oui, j'autorise le frontend d'Arthur à m'envoyer des requêtes"*.

---

## 🧠 4. L'Intelligence Artificielle de Vision (Google Gemini)

Dans Nutr'IA Campus, l'IA ne fait pas que du calcul froid : elle incarne la **Mascotte CROUS "Nutri-Pote"** !

### A. Vision Multimodale
Un modèle multimodal est une IA capable de comprendre simultanément du texte et des images (pixels). On envoie l'image encodée en **Base64** (format textuel d'une image binaire) dans la requête.

### B. Le Prompt Structuré & Persona
Pour transformer une IA générique en mascotte vivante, on lui donne des consignes précises (*System Prompt*) :
* **Le rôle :** *"Tu es Nutri-Pote, mascotte complice et bienveillante des étudiants au CROUS..."*
* **Le ton :** Humoristique, encourageant, zéro culpabilité.
* **Le format de sortie :** Strictement du **JSON** (`response_mime_type="application/json"`). Cela force l'IA à renvoyer des champs précis (`meal_title`, `mascot_message`, `foods_detected`, `estimated_calories`, `quick_verdict`) que le code JavaScript peut exploiter immédiatement.

### C. Le Choix du Modèle & La Résilience (Cascade de Secours)
* `gemini-3.8-flash` : Modèle puissant mais parfois sujet à des pics de trafic mondiaux (erreur HTTP `503 Unavailable`).
* `gemini-3.1-flash-lite` : Modèle ultra-rapide, traitant les images en **moins de 2 secondes** avec une disponibilité maximale.
* **Le Fallback automatique :** Si un modèle subit une forte charge, le code Python essaie automatiquement le modèle suivant dans la liste sans jamais renvoyer d'erreur à l'utilisateur.

---

## 🎨 5. Le Frontend & La Liaison Interactive

### A. Organisation des Dossiers
```text
frontend/
├── assets/
│   └── style.css       # Couleurs, animations, police, responsive
├── js/
│   └── app.js          # Logique JavaScript (clics, fetch, DOM)
└── index.html          # Structure de la page web (Mobile-first)
```

### B. Le Piège du "CSS non chargé"
Quand une page s'affiche brute et blanche avec du texte en Times New Roman :
1. Vérifier le chemin dans la balise `<link rel="stylesheet" href="assets/style.css">`.
2. Vider le cache du navigateur avec un **rechargement forcé (`Ctrl + Shift + R`)**.

### C. La Communication Asynchrone (`fetch`)
Dans `app.js`, la fonction JavaScript `fetch(API_URL, { method: "POST", body: formData })` :
1. Emballe la photo sélectionnée dans un objet `FormData`.
2. L'envoie en arrière-plan à l'API sans recharger la page.
3. Récupère la réponse JSON quand elle arrive.
4. Met à jour dynamiquement l'écran : affichage de la pop-up avec l'avatar de la tortue qui palpite, bulle de dialogue, tags des aliments reconnus et mise à jour de la jauge calorique.

### D. Le Déclencheur Caméra Smartphone
Grâce à l'attribut `<input type="file" accept="image/*" capture="environment">`, les smartphones ouvrent directement **l'appareil photo arrière** lorsqu'un étudiant clique sur "Scanner mon repas".

---

## ☁️ 6. Le Déploiement Cloud (Render vs Vercel & CI/CD)

```mermaid
gitGraph
    commit id: "Init Projet"
    commit id: "FastAPI + Gemini"
    commit id: "Frontend HTML/CSS"
    branch feature-scan
    checkout feature-scan
    commit id: "Liaison app.js"
    checkout main
    merge feature-scan id: "git push origin main"
    commit id: "Render: Auto-Deploy Backend (45s)"
    commit id: "Vercel: Auto-Deploy Frontend (15s)"
```

### A. Render (Hébergement du Backend)
* **Rôle :** Fait tourner ton serveur Python FastAPI 24h/24 dans le Cloud sur une machine Linux.
* **Start Command :** `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`
* **Sécurité :** Ta clé `GEMINI_API_KEY` est enregistrée dans les variables d'environnement de Render. Elle n'apparaît nulle part dans le code public.
* **Résultat :** Une URL publique mondiale sécurisée en HTTPS : `https://nutri-ia-campus.onrender.com`.

### B. Vercel (Hébergement du Frontend)
* **Rôle :** Distribue tes fichiers `index.html`, `style.css` et `app.js` sur un réseau de serveurs ultra-rapides (*CDN* mondial).
* **Réglage clé :** Définir le `Root Directory` sur `frontend` pour que Vercel sache où trouver la page d'accueil.
* **Résultat :** Une adresse web officielle : `https://nutri-ia-campus-frontend.vercel.app`.

### C. Le Déploiement Continu (CI/CD)
Dès qu'un membre de l'équipe tape `git push` sur la branche `main` :
1. **GitHub** reçoit le code.
2. **Render** reconstruit et redémarre le backend en 45 secondes.
3. **Vercel** republie le frontend en 15 secondes.
**Zéro manipulation manuelle sur les serveurs !**

---

## 📖 7. Glossaire Technique de A à Z

| Terme | Définition simple pour débutant |
| :--- | :--- |
| **API (Application Programming Interface)** | Guichet de service permettant à deux logiciels différents (ex: une page web et un serveur Python) de s'échanger des données. |
| **ASGI** | Standard Python moderne permettant aux serveurs web de traiter plusieurs requêtes en parallèle de manière asynchrone. |
| **Base64** | Méthode d'encodage transformant une image binaire (lourde) en une longue chaîne de caractères textuels pour voyager dans du JSON. |
| **CI/CD (Continuous Integration / Continuous Deployment)** | Automatisation qui met à jour le site en ligne dès qu'un développeur pousse son code sur GitHub. |
| **Commit** | "Sauvegarde" enregistrée dans l'historique Git avec un message décrivant les changements. |
| **CORS** | Règle de sécurité des navigateurs qui bloque les requêtes entre domaines différents s'ils ne sont pas explicitement autorisés. |
| **Endpoint / Route** | Adresse précise sur une API (ex: `/api/scan`) correspondant à une action spécifique. |
| **FastAPI** | Boîte à outils Python moderne pour créer des APIs web rapides, sécurisées et auto-documentées. |
| **Fetch** | Fonction JavaScript native permettant d'envoyer et recevoir des données par internet sans recharger la page. |
| **FormData** | Objet JavaScript imitant un formulaire HTML pour expédier des fichiers ou des photos vers un serveur. |
| **JSON (JavaScript Object Notation)** | Format textuel universel pour échanger des données sous forme de paires `clé: valeur` entre applications. |
| **Pydantic** | Outil Python qui valide que chaque donnée reçue respecte scrupuleusement son contrat de type (texte, chiffre, liste). |
| **Render** | Plateforme Cloud hébergeant des serveurs d'arrière-plan (Backend, bases de données). |
| **Uvicorn** | Le moteur d'exécution qui fait tourner l'application FastAPI et écoute les connexions réseau. |
| **Vercel** | Plateforme Cloud spécialisée dans l'hébergement instantané et mondial de sites Frontend. |
| **Virtual Environment (`venv`)** | Bulle isolée sur ton ordinateur qui contient uniquement les paquets Python de ton projet pour éviter les conflits. |

---

## 🌟 8. Ce que cela t'apporte en tant que Débutant

En réalisant ce projet étape par étape de tes propres mains, tu as acquis des compétences concrètes qui dépassent largement le cadre scolaire :

1. **Une posture de Lead Développeur :** Tu sais structurer un projet d'équipe, rédiger de la documentation claire et définir des contrats d'interface (API) pour que chacun puisse travailler de son côté sans blocage.
2. **La maîtrise du cycle complet (*Full-Stack DevOps*) :** Tu as relié le code local, le gestionnaire de versions Git, un serveur d'API, une intelligence artificielle multimodale et deux hébergeurs Cloud en production.
3. **Le réflexe sécurité :** Tu sais protéger des clés API sensibles avec des variables d'environnement et un `.gitignore`.
4. **La résolution méthodique de bugs :** Tu as appris à lire un message d'erreur (chemins de modules, erreurs 404, erreurs 503, problèmes de cache CSS), à en comprendre la cause racine et à appliquer des solutions élégantes et pérennes.

Ce savoir-faire pratique constitue un socle solide pour tes études universitaires, tes soutenances de projets et tes futurs stages en informatique ! 🚀
