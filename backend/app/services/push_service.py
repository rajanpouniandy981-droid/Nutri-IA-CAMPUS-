"""
Envoi des notifications push (protocole Web Push + clés VAPID).
Les clés se génèrent une seule fois avec : python backend/generer_cles_vapid.py
"""
import json
import os

from pywebpush import WebPushException, webpush

from backend.app.services import supabase_admin


def cle_publique() -> str:
    cle = os.getenv("VAPID_PUBLIC_KEY", "")
    if not cle:
        raise RuntimeError("VAPID_PUBLIC_KEY manquant dans le .env")
    return cle


def envoyer(abonnement: dict, titre: str, message: str, lien: str = "activite.html") -> bool:
    """Envoie une notification. Renvoie False (et supprime l'abonnement) s'il n'est plus valide."""
    try:
        webpush(
            subscription_info={
                "endpoint": abonnement["endpoint"],
                "keys": {"p256dh": abonnement["p256dh"], "auth": abonnement["auth"]},
            },
            data=json.dumps({"titre": titre, "message": message, "lien": lien}),
            vapid_private_key=os.environ["VAPID_PRIVATE_KEY"],
            vapid_claims={"sub": os.getenv("VAPID_CONTACT", "mailto:contact@nutri-ia-campus.fr")},
            ttl=3600,
        )
        return True
    except WebPushException as e:
        # 404 / 410 : le téléphone s'est désabonné, on fait le ménage
        if e.response is not None and e.response.status_code in (404, 410):
            supabase_admin.supprimer("push_abonnements", {"endpoint": f"eq.{abonnement['endpoint']}"})
        return False


def envoyer_a_utilisateur(user_id: str, titre: str, message: str, lien: str = "activite.html") -> int:
    """Envoie sur tous les appareils de l'utilisateur. Renvoie le nombre d'envois réussis."""
    abonnements = supabase_admin.lire("push_abonnements", {"user_id": f"eq.{user_id}", "select": "*"})
    return sum(envoyer(a, titre, message, lien) for a in abonnements)
