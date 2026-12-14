"""
Accès à Supabase côté serveur, avec la clé "service_role".
Cette clé contourne la sécurité RLS : elle reste UNIQUEMENT dans le .env du
backend et dans les variables d'environnement de Render, jamais dans le frontend.
"""
import os
from pathlib import Path

import requests
from dotenv import load_dotenv

dossier_actuel = Path(__file__).resolve()
load_dotenv(dossier_actuel.parents[2] / ".env")
load_dotenv(dossier_actuel.parents[3] / ".env")

TIMEOUT = 15


def _config() -> tuple[str, str]:
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    cle = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not cle:
        raise RuntimeError("SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquant dans le .env")
    return url, cle


def _entetes(cle: str) -> dict:
    return {"apikey": cle, "Authorization": f"Bearer {cle}", "Content-Type": "application/json"}


def lire(table: str, params: dict) -> list[dict]:
    """SELECT via l'API REST de Supabase (PostgREST). Ex : params={"user_id": "eq.<id>"}."""
    url, cle = _config()
    r = requests.get(f"{url}/rest/v1/{table}", headers=_entetes(cle), params=params, timeout=TIMEOUT)
    r.raise_for_status()
    return r.json()


def upsert(table: str, ligne: dict) -> None:
    url, cle = _config()
    entetes = _entetes(cle) | {"Prefer": "resolution=merge-duplicates"}
    r = requests.post(f"{url}/rest/v1/{table}", headers=entetes, json=ligne, timeout=TIMEOUT)
    r.raise_for_status()


def supprimer(table: str, params: dict) -> None:
    url, cle = _config()
    r = requests.delete(f"{url}/rest/v1/{table}", headers=_entetes(cle), params=params, timeout=TIMEOUT)
    r.raise_for_status()


def utilisateur_depuis_jeton(jeton: str) -> dict | None:
    """Vérifie le jeton de connexion envoyé par le frontend et renvoie l'utilisateur, ou None."""
    url, cle = _config()
    r = requests.get(
        f"{url}/auth/v1/user",
        headers={"apikey": cle, "Authorization": f"Bearer {jeton}"},
        timeout=TIMEOUT,
    )
    return r.json() if r.status_code == 200 else None


def supprimer_compte(user_id: str) -> None:
    """Supprime le compte. Toutes les données liées partent avec (ON DELETE CASCADE)."""
    url, cle = _config()
    r = requests.delete(f"{url}/auth/v1/admin/users/{user_id}", headers=_entetes(cle), timeout=TIMEOUT)
    r.raise_for_status()


def lien_connexion(email: str, redirection: str) -> str:
    """Crée un lien de connexion à usage unique (magic link) pour ce compte, sans mot de passe."""
    url, cle = _config()
    r = requests.post(
        f"{url}/auth/v1/admin/generate_link",
        headers=_entetes(cle),
        json={"type": "magiclink", "email": email, "redirect_to": redirection},
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    donnees = r.json()
    lien = donnees.get("action_link") or donnees.get("properties", {}).get("action_link")
    if not lien:
        raise RuntimeError("Supabase n'a pas renvoyé de lien de connexion.")
    return lien
