from payments import quote, rush_percent
from test_core import client  # noqa: F401


def test_rush_tiers_and_amounts():
    assert [rush_percent(d, 20) for d in (25, 20, 16, 15, 12, 10, 9)] == [0, 0, 15, 15, 30, 30, 50]
    q = quote(30000, {"available_days": 12, "normal_days": 20,
                      "stages": [{"name": n, "percent": p} for n, p in (("a", 50), ("b", 25), ("c", 25))]})
    assert q["total"] == 39000 and [s["amount"] for s in q["stages"]] == [19500, 9750, 9750]


def test_plan_locks_on_approval_and_tracks_payment(client):
    r = client.post("/api/auth/register", json={"name": "f", "email": "p@h.io", "password": "secret123"}).get_json()
    auth = {"Authorization": f"Bearer {r['token']}"}
    brief = client.post("/api/briefs/analyze", headers=auth,
                        json={"raw_text": "Restaurant website for dishes and orders", "domain": "restaurant"}).get_json()["brief"]
    own, public = f"/api/briefs/{brief['id']}/payment", f"/api/client/{brief['share_token']}"
    plan = client.get(own, headers=auth).get_json()["settings"]
    assert client.put(own, headers=auth, json=plan).status_code == 400  # no UPI ID yet
    plan["upi_id"] = "dev@upi"
    assert client.put(own, headers=auth, json=plan).status_code == 200
    assert client.get(f"{public}/payment").get_json()["plan"]["upi_id"] == ""
    pay = {"stage": 0, "reference": "123456789012"}
    assert client.post(f"{public}/payment", json=pay).status_code == 400  # not approved yet
    assert client.post(f"{public}/submit", json={"approved_scope": True}).status_code == 200
    assert client.post(f"{public}/submit", json={"approved_scope": True}).status_code == 409
    assert client.put(own, headers=auth, json=plan).status_code == 409
    assert client.post(f"{public}/payment", json=pay).get_json()["plan"]["upi_id"] == "dev@upi"
    client.post(f"{own}/received", headers=auth, json={"stage": 0, "received": True})
    assert client.delete(own, headers=auth).status_code == 409

    # removing it hides it from the client, even after a payment; records stay
    client.post(f"{own}/visible", headers=auth, json={"enabled": False})
    assert client.get(f"{public}/payment").get_json()["plan"] is None
    assert client.post(f"{public}/payment", json={"stage": 1, "reference": "123456789012"}).get_json()["plan"] is None
    back = client.post(f"{own}/visible", headers=auth, json={"enabled": True}).get_json()
    assert back["quote"]["payments"]["0"]["received"]
