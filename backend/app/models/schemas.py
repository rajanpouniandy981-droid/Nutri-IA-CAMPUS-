from pydantic import BaseModel
from typing import Dict, List, Optional

class ScanResponse(BaseModel):
    success: bool = True
    meal_title: str                  # Ex: "Plateau Steak Frites & Pomme"
    mascot_message: str              # La bulle de dialogue sympa de la mascotte
    foods_detected: List[str]        # Liste simple : ["Steak haché", "Frites", "Pomme"]
    estimated_calories: Optional[int] = None  # Ex: 650
    estimated_proteins: Optional[int] = None  # Ex: 28 (grammes)
    estimated_carbs: Optional[int] = None     # Glucides (grammes)
    estimated_fats: Optional[int] = None      # Lipides (grammes)
    # Familles présentes sur le plateau : legumes, fruits, feculents, proteines, laitiers
    food_groups: Dict[str, bool] = {}
    quick_verdict: str               # Ex: "Énergétique mais manque de verdure !"