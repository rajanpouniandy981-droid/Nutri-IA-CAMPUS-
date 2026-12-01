import base64
import io
import json
import os
from pathlib import Path

import anthropic
from dotenv import load_dotenv
from PIL import Image, ImageOps
from pillow_heif import register_heif_opener

# Chargement robuste du .env (backend/ puis racine du projet)
dossier_actuel = Path(__file__).resolve()
load_dotenv(dossier_actuel.parents[2] / ".env")
load_dotenv(dossier_actuel.parents[3] / ".env")
load_dotenv()

register_heif_opener()  # permet d'ouvrir les photos HEIC des iPhone

MODELE_CLAUDE = "claude-opus-5-5"
TAILLE_MAX = 1568  # au-delà, Claude réduit l'image de toute façon

PROMPT_MASCOTTE = """
Tu es 'Nutri-Pote', la mascotte bienveillante, dynamique et complice des étudiants du CROUS sur les campus universitaires en France.
Regarde attentivement la photo de ce plateau repas étudiant.

Ton rôle :
1. Identifie le titre général du plat (ex: "Steak haché, Frites & Salade").
2. Liste les aliments reconnus sous forme d'une liste simple de textes.
3. Donne une estimation globale des calories (un simple nombre entier, ex: 650)
   et des protéines en grammes (un simple nombre entier, ex: 28).
4. Donne un verdict rapide en 4-5 mots (ex: "Énergétique mais manque de fruits !").
5. ET SURTOUT : Rédige un message court (2-3 phrases max) pour la bulle de dialogue de la mascotte :
   - Parle directement à l'étudiant comme un pote de promo sympa et encourageant.
   - Ton : humoristique, bienveillant, zéro culpabilisation.
   - Donne un conseil concret pour son après-midi de cours (ex: prendre un fruit, boire de l'eau, ou féliciter un bon équilibre).

Réponds STRICTEMENT sous ce format JSON (aucun texte avant ou après) :
{
  "meal_title": "Titre du plateau",
  "mascot_message": "Message sympa de la mascotte...",
  "foods_detected": ["Aliment 1", "Aliment 2"],
  "estimated_calories": 650,
  "estimated_proteins": 28,
  "quick_verdict": "Verdict court"
}
"""


def _get_client() -> anthropic.AsyncAnthropic:
    # ANTHROPIC_API_KEY est le nom standard ; CLAUDE_API_KEY reste accepté par compatibilité.
    api_key = (os.getenv("ANTHROPIC_API_KEY") or os.getenv("CLAUDE_API_KEY") or "").strip().strip('"').strip("'")
    if not api_key:
        raise ValueError("Clé ANTHROPIC_API_KEY introuvable dans le fichier .env !")
    return anthropic.AsyncAnthropic(api_key=api_key)


def _convertir_en_jpeg(image_bytes: bytes) -> bytes:
    """Convertit n'importe quelle photo (HEIC d'iPhone, PNG, WebP...) en JPEG réduit."""
    try:
        image = Image.open(io.BytesIO(image_bytes))
        image = ImageOps.exif_transpose(image)  # remet la photo dans le bon sens
    except Exception:
        raise ValueError("Format d'image non reconnu. Envoie une photo JPEG, PNG, WebP ou HEIC.")
    image = image.convert("RGB")
    image.thumbnail((TAILLE_MAX, TAILLE_MAX))  # image plus légère = analyse plus rapide
    sortie = io.BytesIO()
    image.save(sortie, format="JPEG", quality=85)
    return sortie.getvalue()


def _extraire_json(texte: str) -> dict:
    debut, fin = texte.find("{"), texte.rfind("}")
    if debut == -1 or fin == -1:
        raise ValueError(f"Réponse de Claude sans JSON : {texte[:200]}")
    return json.loads(texte[debut : fin + 1])


async def analyze_tray_with_mascot(image_bytes: bytes, mime_type: str = "image/jpeg") -> dict:
    client = _get_client()
    img_b64 = base64.standard_b64encode(_convertir_en_jpeg(image_bytes)).decode("utf-8")

    try:
        response = await client.beta.messages.create(
            model=MODELE_CLAUDE,
            max_tokens=16000,
            output_config={"effort": "low"},  # tâche simple : réponse rapide et peu coûteuse
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",  # si Claude refuse, l'API réessaie sur un autre modèle
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": img_b64}},
                        {"type": "text", "text": PROMPT_MASCOTTE},
                    ],
                }
            ],
        )
    except anthropic.AuthenticationError:
        raise ValueError("Clé ANTHROPIC_API_KEY invalide.")
    except anthropic.RateLimitError:
        raise ValueError("Trop de requêtes vers Claude, réessaie dans quelques secondes.")
    except anthropic.APIStatusError as e:
        raise ValueError(f"Erreur API Claude ({e.status_code}) : {e.message}")
    except anthropic.APIConnectionError:
        raise ValueError("Impossible de joindre l'API Claude (problème réseau).")

    if response.stop_reason == "refusal":
        raise ValueError("Claude a refusé d'analyser cette image.")

    texte = "".join(b.text for b in response.content if b.type == "text")
    return _extraire_json(texte)
