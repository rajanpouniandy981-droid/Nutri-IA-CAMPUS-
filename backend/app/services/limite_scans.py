"""
Limite d'utilisation du scan.

Plus d'attente entre deux scans (DELAI_SECONDES = 0, à la demande de l'équipe) : on peut
scanner autant qu'on veut. On garde seulement une protection contre deux envois en même
temps pour la même personne (double-clic). Pour remettre une attente, changer DELAI_SECONDES.

- Personne connectée : la limite suit le compte (même sur plusieurs appareils).
- Sans compte : la limite suit l'adresse IP.
Une analyse qui échoue ne compte pas : on peut réessayer tout de suite.

Les dates sont gardées en mémoire : un redémarrage du serveur remet les compteurs à zéro.
C'est suffisant ici (un seul serveur Render) pour éviter qu'on vide les crédits de l'IA.
"""
import threading
import time

DELAI_SECONDES = 0  # était 20 * 60 (1 scan toutes les 20 minutes)

_derniers: dict[str, float] = {}   # clé (compte ou IP) -> heure de la dernière analyse réussie
_en_cours: set[str] = set()        # analyses en train de se faire (évite deux envois simultanés)
_verrou = threading.Lock()


def _nettoyer(maintenant: float) -> None:
    for cle in [c for c, t in _derniers.items() if maintenant - t >= DELAI_SECONDES]:
        del _derniers[cle]


def reserver(cle: str) -> int:
    """Réserve une analyse pour cette clé. Renvoie 0 si c'est possible, sinon les secondes à attendre."""
    maintenant = time.monotonic()
    with _verrou:
        _nettoyer(maintenant)
        if cle in _en_cours:
            return 60
        attente = DELAI_SECONDES - (maintenant - _derniers.get(cle, -DELAI_SECONDES))
        if attente > 0:
            return int(attente) + 1
        _en_cours.add(cle)
        return 0


def terminer(cle: str, reussi: bool) -> None:
    """À appeler après l'analyse : seule une analyse réussie lance l'attente (s'il y en a une)."""
    with _verrou:
        _en_cours.discard(cle)
        if reussi:
            _derniers[cle] = time.monotonic()
