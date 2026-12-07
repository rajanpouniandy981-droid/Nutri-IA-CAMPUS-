from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.api.scan import router as scan_router
from backend.app.api.notifications import router as notifications_router
from backend.app.api.profil import router as profil_router

app = FastAPI(
    title="Nutri'IA Campus API",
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

@app.get("/")
def home():
    return {
        "message": "Bienvenue sur l'API de Nutri'IA Campus ! 🌱",
        "documentation": "Rendez-vous sur /docs pour tester l'analyse d'image."
    }