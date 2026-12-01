"""
Calculs santé partagés par les notifications.
La même formule existe côté frontend dans frontend/js/sante.js : si on modifie
l'une, on modifie l'autre.

Sources des repères :
- Eau : EFSA (2010) apports en eau ~2,0 L/j (femmes) et 2,5 L/j (hommes) dont
  ~80 % par les boissons ; repère pratique de 30 à 35 mL par kg.
- Pertes pendant l'effort : 0,4 à 0,8 L par heure selon l'intensité (ACSM).
- La Réunion : saison chaude et humide de novembre à avril, on ajoute un peu d'eau.
"""
from datetime import datetime, timedelta

ML_PAR_KG = 33
EAU_PAR_DEFAUT_ML = 2000
EAU_MIN_ML, EAU_MAX_ML = 1500, 3500
EAU_PAR_HEURE_ML = {"legere": 400, "moderee": 600, "intense": 800}
BONUS_SAISON_CHAUDE_ML = 300
MOIS_SAISON_CHAUDE = {11, 12, 1, 2, 3, 4}

SEUIL_BAISSE_POIDS = 0.02  # 2 % en quelques jours : souvent de l'eau perdue


def besoin_eau_ml(poids_kg: float | None, activites: list[dict], date: datetime) -> int:
    """Quantité d'eau à boire conseillée pour la journée, en mL."""
    if poids_kg:
        base = min(max(poids_kg * ML_PAR_KG, EAU_MIN_ML), EAU_MAX_ML)
    else:
        base = EAU_PAR_DEFAUT_ML

    effort = sum(
        EAU_PAR_HEURE_ML.get(a.get("intensite"), 600) * a.get("duree_min", 0) / 60
        for a in activites
    )
    chaleur = BONUS_SAISON_CHAUDE_ML if date.month in MOIS_SAISON_CHAUDE else 0
    return int(round((base + effort + chaleur) / 50) * 50)


def baisse_de_poids_rapide(pesees: list[dict]) -> bool:
    """
    True si la dernière pesée (moins de 3 jours) est au moins 2 % sous la plus haute
    des 7 jours précédents. Une telle baisse rapide est surtout de l'eau perdue :
    on rappelle de boire, on ne commente jamais la silhouette.
    """
    if len(pesees) < 2:
        return False
    tri = sorted(pesees, key=lambda p: p["mesure_le"], reverse=True)
    derniere = tri[0]
    date_derniere = datetime.fromisoformat(derniere["mesure_le"])
    if datetime.now(date_derniere.tzinfo) - date_derniere > timedelta(days=3):
        return False
    precedentes = [
        float(p["poids_kg"]) for p in tri[1:]
        if date_derniere - datetime.fromisoformat(p["mesure_le"]) <= timedelta(days=7)
    ]
    if not precedentes:
        return False
    reference = max(precedentes)
    return (reference - float(derniere["poids_kg"])) / reference >= SEUIL_BAISSE_POIDS
