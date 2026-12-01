"""
Génère une paire de clés VAPID pour les notifications push et les ajoute au .env.
À lancer UNE seule fois depuis la racine du projet :  python backend/generer_cles_vapid.py
Ensuite, copie les mêmes valeurs dans les variables d'environnement de Render.
"""
import base64
import secrets
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec


def b64url(octets: bytes) -> str:
    return base64.urlsafe_b64encode(octets).rstrip(b"=").decode()


cle = ec.generate_private_key(ec.SECP256R1())
privee = b64url(cle.private_numbers().private_value.to_bytes(32, "big"))
publique = b64url(cle.public_key().public_bytes(
    serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint))

env = Path(__file__).resolve().parents[1] / ".env"
contenu = env.read_text() if env.exists() else ""
if "VAPID_PRIVATE_KEY=" in contenu:
    raise SystemExit("Des clés VAPID existent déjà dans .env : supprime-les d'abord si tu veux en recréer.")
ajout = f"\nVAPID_PUBLIC_KEY={publique}\nVAPID_PRIVATE_KEY={privee}\n"
if "CRON_SECRET=" not in contenu:
    ajout += f"CRON_SECRET={secrets.token_urlsafe(32)}\n"
env.write_text(contenu.rstrip("\n") + "\n" + ajout)
print("Clés ajoutées au .env. Clé publique :", publique)
