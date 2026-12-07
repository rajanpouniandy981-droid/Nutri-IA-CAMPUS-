"""
Routes des notifications d'hydratation et du compte.

- GET    /api/push/cle-publique : clé VAPID publique pour que le téléphone s'abonne
- POST   /api/push/test         : envoie une notification de test à l'utilisateur connecté
- POST   /api/push/rappels      : appelée toutes les 30 min par GitHub Actions (secret CRON_SECRET)
- DELETE /api/compte            : supprime le compte et toutes les données (droit à l'effacement)
"""
import os
import secrets
from collections import defaultdict
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Header, HTTPException

from backend.app.services import push_service, supabase_admin
from backend.app.services.sante import EAU_PAR_HEURE_ML, baisse_de_poids_rapide, besoin_eau_ml

router = APIRouter()
FUSEAU = ZoneInfo("Indian/Reunion")

# Plage où l'on peut notifier, et créneaux de repas sans notification (règle 02)
DEBUT_JOURNEE, FIN_JOURNEE = time(8, 0), time(21, 0)
CRENEAUX_REPAS = [(time(11, 30), time(13, 30)), (time(18, 30), time(20, 0))]
ECART_ENTRE_RAPPELS = timedelta(hours=2)
RETARD_TOLERE_ML = 300


def _utilisateur(authorization: str | None) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Connexion requise.")
    utilisateur = supabase_admin.utilisateur_depuis_jeton(authorization.removeprefix("Bearer "))
    if not utilisateur:
        raise HTTPException(401, "Session expirée, reconnecte-toi.")
    return utilisateur


def _fr(nombre: float, decimales: int = 1) -> str:
    """Nombre à la française : 2,5 et non 2.5."""
    return f"{nombre:.{decimales}f}".replace(".", ",")


def _peut_notifier(maintenant: datetime) -> bool:
    heure = maintenant.time()
    if not (DEBUT_JOURNEE <= heure <= FIN_JOURNEE):
        return False
    return not any(debut <= heure <= fin for debut, fin in CRENEAUX_REPAS)


@router.get("/push/cle-publique")
def cle_publique():
    try:
        return {"cle": push_service.cle_publique()}
    except RuntimeError:
        # Clés VAPID absentes du serveur : réponse propre plutôt qu'un plantage (erreur 500)
        raise HTTPException(503, "Les rappels ne sont pas encore activés sur le serveur. Réessaie plus tard.")


@router.post("/push/test")
def notification_test(authorization: str | None = Header(default=None)):
    utilisateur = _utilisateur(authorization)
    envoyes = push_service.envoyer_a_utilisateur(
        utilisateur["id"], "Nutri-Pote 🐢", "Les notifications fonctionnent ! Pense à boire un verre d'eau 💧"
    )
    if envoyes == 0:
        raise HTTPException(404, "Aucun appareil abonné aux notifications.")
    return {"envoyes": envoyes}


@router.delete("/compte")
def supprimer_compte(authorization: str | None = Header(default=None)):
    utilisateur = _utilisateur(authorization)
    supabase_admin.supprimer_compte(utilisateur["id"])
    return {"supprime": True}


@router.post("/push/rappels")
def envoyer_rappels(x_cron_secret: str | None = Header(default=None)):
    attendu = os.getenv("CRON_SECRET", "")
    if not attendu or not x_cron_secret or not secrets.compare_digest(x_cron_secret, attendu):
        raise HTTPException(403, "Accès refusé.")

    maintenant = datetime.now(FUSEAU)
    if not _peut_notifier(maintenant):
        return {"envoyes": 0, "raison": "hors plage horaire ou pendant un repas"}

    debut_jour = datetime.combine(maintenant.date(), time(0), FUSEAU).isoformat()
    abonnes = {a["user_id"] for a in supabase_admin.lire("push_abonnements", {"select": "user_id"})}
    if not abonnes:
        return {"envoyes": 0}

    liste = f"in.({','.join(abonnes)})"
    profils = {p["user_id"]: p for p in supabase_admin.lire("profils", {"user_id": liste, "select": "*"})}
    etats = {e["user_id"]: e for e in supabase_admin.lire("etat_notifications", {"user_id": liste, "select": "*"})}
    activites, eau, pesees = defaultdict(list), defaultdict(int), defaultdict(list)
    for a in supabase_admin.lire("activites", {"user_id": liste, "debut": f"gte.{debut_jour}", "select": "*"}):
        activites[a["user_id"]].append(a)
    for e in supabase_admin.lire("eau", {"user_id": liste, "bu_le": f"gte.{debut_jour}", "select": "user_id,quantite_ml"}):
        eau[e["user_id"]] += e["quantite_ml"]
    il_y_a_10_jours = (maintenant - timedelta(days=10)).isoformat()
    for p in supabase_admin.lire("pesees", {"user_id": liste, "mesure_le": f"gte.{il_y_a_10_jours}", "select": "*"}):
        pesees[p["user_id"]].append(p)

    envoyes = 0
    for user_id in abonnes:
        profil = profils.get(user_id)
        if not profil or not profil["notifications_actives"]:
            continue
        sante_ok = profil.get("consentement_sante_at") is not None
        mes_pesees = pesees[user_id] if sante_ok else []
        poids = float(max(mes_pesees, key=lambda p: p["mesure_le"])["poids_kg"]) if mes_pesees else None
        besoin = besoin_eau_ml(poids, activites[user_id], maintenant)
        etat = etats.get(user_id, {"user_id": user_id})
        notif = _choisir_notification(maintenant, besoin, eau[user_id], activites[user_id], mes_pesees, etat)
        if notif:
            titre, message, maj_etat = notif
            if push_service.envoyer_a_utilisateur(user_id, titre, message):
                envoyes += 1
                supabase_admin.upsert("etat_notifications", {**etat, **maj_etat, "user_id": user_id})
    return {"envoyes": envoyes}


def _choisir_notification(maintenant, besoin, bu, activites, pesees, etat):
    """Une seule notification par passage, de la plus utile à la moins urgente."""
    aujourd_hui = maintenant.date().isoformat()

    # 1. Baisse de poids rapide : souvent de l'eau perdue (une fois par jour max)
    if baisse_de_poids_rapide(pesees) and etat.get("derniere_alerte_poids") != aujourd_hui:
        return (
            "Pense à bien t'hydrater 💧",
            "Ton poids a baissé rapidement ces derniers jours, c'est souvent de l'eau perdue. "
            f"Vise environ {_fr(besoin / 1000)} L aujourd'hui, par petites gorgées.",
            {"derniere_alerte_poids": aujourd_hui},
        )

    # 2. Activité terminée depuis moins de 90 minutes et pas encore signalée
    for a in sorted(activites, key=lambda a: a["id"], reverse=True):
        fin = datetime.fromisoformat(a["debut"]) + timedelta(minutes=a["duree_min"])
        deja_vue = a["id"] <= (etat.get("derniere_activite_notifiee") or 0)
        if not deja_vue and timedelta(0) <= maintenant - fin <= timedelta(minutes=90):
            a_boire = int(round(EAU_PAR_HEURE_ML.get(a["intensite"], 600)
                                * a["duree_min"] / 60 / 50) * 50)
            distance = f" de {_fr(float(a['distance_km']))} km" if a.get("distance_km") else ""
            return (
                f"Bravo pour ta séance de {a['type'].lower()} ! 🏃",
                f"Après ta sortie{distance}, bois environ {a_boire} mL dans l'heure pour récupérer.",
                {"derniere_activite_notifiee": a["id"]},
            )

    # 3. Retard sur l'objectif d'eau de la journée (toutes les 2 h max)
    dernier = etat.get("dernier_rappel_at")
    if dernier and maintenant - datetime.fromisoformat(dernier) < ECART_ENTRE_RAPPELS:
        return None
    debut = datetime.combine(maintenant.date(), DEBUT_JOURNEE, FUSEAU)
    fin = datetime.combine(maintenant.date(), FIN_JOURNEE, FUSEAU)
    avancement = (maintenant - debut) / (fin - debut)
    if bu < besoin * avancement - RETARD_TOLERE_ML:
        return (
            "Petite pause eau ? 💧",
            f"Tu en es à {_fr(bu / 1000)} L sur {_fr(besoin / 1000)} L conseillés aujourd'hui. Un grand verre et c'est reparti !",
            {"dernier_rappel_at": maintenant.isoformat()},
        )
    return None
