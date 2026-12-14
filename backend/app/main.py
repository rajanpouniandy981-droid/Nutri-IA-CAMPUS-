import requests
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from backend.app.api.scan import router as scan_router
from backend.app.api.demo import router as demo_router
from backend.app.api.notifications import router as notifications_router
from backend.app.api.profil import router as profil_router
from backend.app.api.courses import router as courses_router

app = FastAPI(
    title="Nutr'ia Campus API",
    description="API Backend pour l'analyse des plateaux CROUS avec mascotte IA",
    version="1.0.0"
)

# Configuration CORS pour autoriser le frontend d'Arthur
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # En développement, on autorise toutes les origines
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# On enregistre notre routeur avec le préfixe /api
app.include_router(scan_router, prefix="/api", tags=["Analyse Plateau"])
app.include_router(notifications_router, prefix="/api", tags=["Hydratation et compte"])
app.include_router(profil_router, prefix="/api", tags=["Profil"])
app.include_router(courses_router, prefix="/api", tags=["Courses"])
app.include_router(demo_router, prefix="/api", tags=["Présentation"])

@app.get("/")
def home():
    return {
        "message": "Bienvenue sur l'API de Nutr'ia Campus ! 🌱",
        "documentation": "Rendez-vous sur /docs pour tester l'analyse d'image."
    }


# Une clé manque dans les variables d'environnement (Supabase, VAPID...) :
# message clair au lieu d'une erreur 500 que le navigateur affiche comme "Failed to fetch".
@app.exception_handler(RuntimeError)
async def configuration_manquante(request, exc: RuntimeError):
    print(f"Configuration manquante : {exc}")
    return JSONResponse(status_code=503, content={
        "detail": "Le serveur n'est pas encore complètement configuré. Préviens l'équipe Nutr'ia."
    })


# Supabase ne répond pas ou refuse la requête : même idée, un message lisible
@app.exception_handler(requests.RequestException)
async def supabase_injoignable(request, exc: requests.RequestException):
    print(f"Erreur Supabase : {exc}")
    return JSONResponse(status_code=503, content={
        "detail": "La base de données ne répond pas pour le moment. Réessaie dans un instant."
    })
