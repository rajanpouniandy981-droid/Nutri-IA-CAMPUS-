"""
Compte de présentation : le QR code de la soutenance ouvre frontend/demo.html, qui demande ici
un lien de connexion à usage unique vers ce compte. Aucun mot de passe dans le QR code.

Activé seulement si la variable d'environnement DEMO_EMAIL est remplie (sur Render) :
la vider désactive tout de suite l'accès. Le compte ne doit contenir aucune vraie donnée.
"""
import os

from fastapi import APIRouter, HTTPException

from backend.app.services import supabase_admin

router = APIRouter()
SITE = os.getenv("SITE_URL", "https://nutri-ia-campus-frontend.vercel.app").rstrip("/")


@router.get("/demo/lien")
def lien_demo():
    email = os.getenv("DEMO_EMAIL", "").strip()
    if not email:
        raise HTTPException(status_code=404, detail="Le compte de présentation n'est pas activé.")
    try:
        lien = supabase_admin.lien_connexion(email, f"{SITE}/profil.html")
    except Exception as e:
        print(f"Lien de démo impossible : {e!r}")
        raise HTTPException(status_code=502, detail="La connexion au compte de présentation n'a pas pu se faire. Réessaie.")
    return {"lien": lien}
