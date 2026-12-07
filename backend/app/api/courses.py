"""
Route de la page « Mes courses » :

- POST /api/courses/proposer : l'IA prépare une liste de courses selon le budget, les goûts
  de l'étudiant (questionnaire « Mon rythme de vie ») et ce qu'il a déjà dans sa réserve
  (placard, frigo, congélateur), et propose des idées de repas qui combinent les deux.
  Rien n'est stocké ici : c'est la page qui enregistre les produits (table courses, RLS).
"""
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from backend.app.services import supabase_admin
from backend.app.services.claude_service import QUESTIONS_RYTHME, proposer_courses

router = APIRouter()


class DemandeCourses(BaseModel):
    budget: float = Field(ge=5, le=500)
    jours: int = Field(default=7, ge=1, le=14)


@router.post("/courses/proposer")
async def proposer(demande: DemandeCourses, authorization: str | None = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Connexion requise.")
    utilisateur = supabase_admin.utilisateur_depuis_jeton(authorization.removeprefix("Bearer "))
    if not utilisateur:
        raise HTTPException(401, "Session expirée, reconnecte-toi.")

    filtre = f"eq.{utilisateur['id']}"
    profils = supabase_admin.lire("profils", {"user_id": filtre, "select": "rythme_vie"})
    reponses = (profils[0].get("rythme_vie") if profils else None) or {}
    profil = "\n".join(
        f"{QUESTIONS_RYTHME[cle]} : {str(reponses[cle])[:1500]}"
        for cle in ("gouts", "pas_aimes", "repas", "envies") if reponses.get(cle)
    )
    lignes = supabase_admin.lire("courses", {
        "user_id": filtre, "statut": "in.(en_reserve,a_acheter)", "select": "nom,quantite,rangement,statut"})
    reserve = [
        f"- {r['nom']}" + (f" ({r['quantite']})" if r.get("quantite") else "") + f" : {r['rangement']}"
        for r in lignes if r["statut"] == "en_reserve"
    ]
    liste = [r["nom"] for r in lignes if r["statut"] == "a_acheter"]

    try:
        return await proposer_courses(demande.budget, demande.jours, profil, reserve[:80], liste[:40])
    except ValueError as e:
        raise HTTPException(502, f"La liste n'a pas pu être préparée : {e}")
