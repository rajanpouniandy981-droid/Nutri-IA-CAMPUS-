from fastapi import APIRouter, UploadFile, File, Header, HTTPException, Request
from pydantic import BaseModel, Field
from backend.app.models.schemas import ScanResponse
from backend.app.services import limite_scans, supabase_admin
from backend.app.services.claude_service import analyze_tray_with_mascot, analyser_description, corriger_analyse

router = APIRouter()
TAILLE_MAX_OCTETS = 15 * 1024 * 1024  # 15 Mo : largement assez pour une photo de téléphone

def _adresse_ip(request: Request) -> str:
    # Render passe par Cloudflare : la vraie adresse est dans ces en-têtes, posés par le proxy
    for entete in ("cf-connecting-ip", "true-client-ip"):
        if request.headers.get(entete):
            return request.headers[entete].strip()
    transmis = request.headers.get("x-forwarded-for")
    if transmis:
        return transmis.split(",")[-1].strip()  # la dernière adresse est ajoutée par le proxy, pas par le client
    return request.client.host if request.client else "inconnue"


def _cle_limite(request: Request, authorization: str | None) -> str:
    """Le compte si la personne est connectée, sinon son adresse IP."""
    if authorization and authorization.startswith("Bearer "):
        try:
            utilisateur = supabase_admin.utilisateur_depuis_jeton(authorization.removeprefix("Bearer "))
        except Exception:
            utilisateur = None  # Supabase injoignable ou pas configuré : on se rabat sur l'IP
        if utilisateur:
            return "compte:" + utilisateur["id"]
    return "ip:" + _adresse_ip(request)


@router.post("/scan", response_model=ScanResponse)
async def scan_meal(request: Request, image: UploadFile = File(...),
                    authorization: str | None = Header(default=None)):
    """
    Reçoit la photo du plateau CROUS, l'envoie à Claude
    et renvoie la réponse vivante de la mascotte !
    """
    # 2. Lecture des données brutes de l'image
    image_bytes = await image.read()
    if len(image_bytes) == 0:
        raise HTTPException(status_code=400, detail="L'image reçue est vide.")
    if len(image_bytes) > TAILLE_MAX_OCTETS:
        raise HTTPException(status_code=413, detail="La photo est trop lourde (15 Mo maximum).")

    return await _analyser_avec_limite(request, authorization,
                                       lambda: analyze_tray_with_mascot(image_bytes=image_bytes,
                                                                        mime_type=image.content_type or "image/jpeg"))


class RepasDecrit(BaseModel):
    description: str = Field(min_length=3, max_length=600)


@router.post("/scan/texte", response_model=ScanResponse)
async def scan_texte(request: Request, repas: RepasDecrit,
                     authorization: str | None = Header(default=None)):
    """Repas décrit par écrit, quand l'appareil photo n'est pas autorisé."""
    if len(repas.description.strip()) < 3:
        raise HTTPException(status_code=400, detail="Décris ton repas en quelques mots.")
    return await _analyser_avec_limite(request, authorization,
                                       lambda: analyser_description(repas.description))


class Correction(BaseModel):
    meal_title: str = Field(default="", max_length=120)
    foods_detected: list[str] = Field(default_factory=list, max_length=20)
    retires: list[str] = Field(default_factory=list, max_length=20)
    correction: str = Field(default="", max_length=600)


@router.post("/scan/corriger", response_model=ScanResponse)
async def scan_corriger(request: Request, c: Correction,
                        authorization: str | None = Header(default=None)):
    """L'étudiant·e corrige l'analyse de l'IA (règle 04 : sa version fait foi)."""
    if not c.retires and len(c.correction.strip()) < 2:
        raise HTTPException(status_code=400, detail="Retire un aliment ou écris ta correction.")
    return await _analyser_avec_limite(request, authorization,
                                       lambda: corriger_analyse(c.meal_title, c.foods_detected, c.retires, c.correction))


async def _analyser_avec_limite(request: Request, authorization: str | None, analyse) -> ScanResponse:
    # Une seule analyse à la fois par personne (compte, ou adresse IP sans compte) ;
    # plus d'attente entre deux scans (voir limite_scans.DELAI_SECONDES)
    cle = _cle_limite(request, authorization)
    attente = limite_scans.reserver(cle)
    if attente:
        if limite_scans.DELAI_SECONDES:
            minutes = max(1, round(attente / 60))
            detail = (f"Tu as déjà scanné un repas il y a peu : tu pourras en analyser un autre dans "
                      f"{minutes} minute{'s' if minutes > 1 else ''}.")
        else:
            detail = "Une analyse est déjà en cours : attends qu'elle se termine."
        raise HTTPException(
            status_code=429,
            detail=detail,
            headers={"Retry-After": str(attente)},
        )

    reussi = False
    try:
        reponse = ScanResponse(**(await analyse()))
        reussi = True
        return reponse
    except ValueError as e:
        # Format d'image, clé API, réponse illisible... : message clair pour l'étudiant
        raise HTTPException(status_code=502, detail=f"L'analyse n'a pas pu se faire : {e}")
    except Exception as e:
        print(f"Erreur inattendue pendant le scan : {e!r}")
        raise HTTPException(status_code=500, detail="Erreur inattendue pendant l'analyse. Réessaie.")
    finally:
        limite_scans.terminer(cle, reussi)
