from fastapi import APIRouter, UploadFile, File, HTTPException
from backend.app.models.schemas import ScanResponse
from backend.app.services.claude_service import analyze_tray_with_mascot

router = APIRouter()
TAILLE_MAX_OCTETS = 15 * 1024 * 1024  # 15 Mo : largement assez pour une photo de téléphone

@router.post("/scan", response_model=ScanResponse)
async def scan_meal(image: UploadFile = File(...)):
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

    # 3. Appel de notre expert Claude
    try:
        result = await analyze_tray_with_mascot(
            image_bytes=image_bytes, 
            mime_type=image.content_type or "image/jpeg"
        )
        return ScanResponse(**result)

    except ValueError as e:
        # Format d'image, clé API, réponse illisible... : message clair pour l'étudiant
        raise HTTPException(status_code=502, detail=f"L'analyse n'a pas pu se faire : {e}")
    except Exception as e:
        print(f"Erreur inattendue pendant le scan : {e!r}")
        raise HTTPException(status_code=500, detail="Erreur inattendue pendant l'analyse. Réessaie.")