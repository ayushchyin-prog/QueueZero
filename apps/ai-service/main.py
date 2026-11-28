from datetime import datetime
from typing import List
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="Smart Canteen AI Demand Prediction Service", version="1.0.0")


class HistoricalOrderItem(BaseModel):
    menuItemId: str
    menuItemName: str
    categoryName: str
    quantity: int


class HistoricalOrder(BaseModel):
    createdAt: str
    items: List[HistoricalOrderItem]


class PredictRequest(BaseModel):
    canteenId: str
    mealWindow: str = "LUNCH"
    targetDate: str
    distinctDaysCount: int
    historicalOrders: List[HistoricalOrder]


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/predict")
def predict(req: PredictRequest):
    active_days = max(req.distinctDaysCount, 1)
    data_sufficient = req.distinctDaysCount >= 7

    agg = {}
    for order in req.historicalOrders:
        for item in order.items:
            entry = agg.setdefault(
                item.menuItemId,
                {
                    "menuItemId": item.menuItemId,
                    "menuItemName": item.menuItemName,
                    "categoryName": item.categoryName,
                    "qty": 0,
                    "samples": 0,
                },
            )
            entry["qty"] += item.quantity
            entry["samples"] += 1

    target_dt = datetime.fromisoformat(req.targetDate)
    weekday_factor = 0.65 if target_dt.weekday() >= 5 else 1.05

    items = []
    for entry in agg.values():
        expected = max(1, round((entry["qty"] / active_days) * weekday_factor))
        recommended = max(1, round(expected * 1.05))
        conf = (
            "LOW"
            if (not data_sufficient or entry["samples"] < 3)
            else ("HIGH" if entry["samples"] >= 10 else "MEDIUM")
        )
        items.append(
            {
                "menuItemId": entry["menuItemId"],
                "menuItemName": entry["menuItemName"],
                "categoryName": entry["categoryName"],
                "expectedQuantity": expected,
                "recommendedPrepQuantity": recommended,
                "confidence": conf,
                "historicalSamples": entry["samples"],
            }
        )

    items.sort(key=lambda x: x["expectedQuantity"], reverse=True)

    return {
        "canteenId": req.canteenId,
        "targetDate": req.targetDate,
        "mealWindow": req.mealWindow,
        "expectedTotalOrders": round((len(req.historicalOrders) / active_days) * weekday_factor),
        "dataSufficient": data_sufficient,
        "source": "python-fastapi",
        "disclaimer": (
            f"Based on {req.distinctDaysCount} days of historical order data."
            if data_sufficient
            else f"Prediction is based on limited data ({req.distinctDaysCount} day(s) recorded; 7+ days recommended)."
        ),
        "items": items[:10],
    }
