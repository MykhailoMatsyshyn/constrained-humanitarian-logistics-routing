"""Humanitarian hubs — same coordinates as ``bkr-web`` ``LVIV_HUBS``."""

from __future__ import annotations

from typing import Dict, List, TypedDict


class HubDef(TypedDict):
    id: str
    lat: float
    lon: float
    name_uk: str
    name_en: str
    name: str


LVIV_HUBS: List[HubDef] = [
    {
        "id": "hub-1",
        "lon": 24.01,
        "lat": 49.845,
        "name_uk": "Гуманітарний штаб «Карітас»",
        "name_en": "Caritas Humanitarian Headquarters",
        "name": "Caritas Humanitarian Headquarters",
    },
    {
        "id": "hub-2",
        "lon": 24.032,
        "lat": 49.853,
        "name_uk": "Центр гуманітарної допомоги «Емаус»",
        "name_en": "Emmaus Humanitarian Aid Center",
        "name": "Emmaus Humanitarian Aid Center",
    },
    {
        "id": "hub-3",
        "lon": 24.0055,
        "lat": 49.838,
        "name_uk": "Гуманітарний склад МГО «Голоси дітей»",
        "name_en": "Children's Voices NGO Humanitarian Warehouse",
        "name": "Children's Voices NGO Humanitarian Warehouse",
    },
    {
        "id": "hub-4",
        "lon": 24.048,
        "lat": 49.836,
        "name_uk": "Регіональний координаційний центр",
        "name_en": "Regional Coordination Center",
        "name": "Regional Coordination Center",
    },
]

HUBS_BY_ID: Dict[str, HubDef] = {h["id"]: h for h in LVIV_HUBS}
