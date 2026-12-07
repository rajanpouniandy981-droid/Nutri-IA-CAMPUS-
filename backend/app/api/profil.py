"""
Route de la page « Mon profil » :

- POST /api/profil/analyse : lit les réponses écrites de l'étudiant sur son rythme de vie
  et renvoie des repères adaptés. Rien n'est stocké ici : c'est la page qui enregistre
  les réponses et l'analyse dans le compte de l'étudiant (table profils, protégée par RLS).
"""
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from backend.app.services import supabase_admin
from backend.app.services.claude_service import QUESTIONS_RYTHME, analyser_rythme

router = APIRouter()

LONGUEUR_MAX_REPONSE = 1500
LONGUEUR_MIN_TOTALE = 80


class DemandeAnalyse(BaseModel):
    reponses: dict[str, str]


@router.post("/profil/analyse")
async def analyse_rythme(demande: DemandeAnalyse, authorization: str | None = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Connexion requise.")
    if not supabase_admin.utilisateur_depuis_jeton(authorization.removeprefix("Bearer ")):
        raise HTTPException(401, "Session expirée, reconnecte-toi.")

    reponses = {cle: (demande.reponses.get(cle) or "").strip() for cle in QUESTIONS_RYTHME}
    if any(len(r) > LONGUEUR_MAX_REPONSE for r in reponses.values()):
        raise HTTPException(400, f"Chaque réponse est limitée à {LONGUEUR_MAX_REPONSE} caractères.")
    if sum(len(r) for r in reponses.values()) < LONGUEUR_MIN_TOTALE:
        raise HTTPException(400, "Écris un peu plus sur ta semaine pour que l'analyse ait du sens.")

    try:
        return await analyser_rythme(reponses)
    except ValueError as e:
        raise HTTPException(502, f"L'analyse n'a pas pu se faire : {e}")
