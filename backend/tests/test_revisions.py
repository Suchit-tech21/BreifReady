from test_core import client  # noqa: F401


def test_free_rounds_then_paid(client):
    r = client.post("/api/auth/register", json={"name": "f", "email": "r@h.io", "password": "secret123"}).get_json()
    auth = {"Authorization": f"Bearer {r['token']}"}
    brief = client.post("/api/briefs/analyze", headers=auth,
                        json={"raw_text": "Restaurant website for dishes and orders", "domain": "restaurant"}).get_json()["brief"]
    own, public = f"/api/briefs/{brief['id']}", f"/api/client/{brief['share_token']}"
    policy = {"free_rounds": 2, "price": 1000, "days": 15, "handover": ""}
    assert client.put(f"{own}/revisions", headers=auth, json=policy).status_code == 200
    log = lambda kind: client.post(f"{own}/changes", headers=auth,
                                   json={"title": "t", "kind": kind, "extra_amount": 5000}).get_json()["change_request"]
    assert [log(k)["extra_amount"] for k in ("revision", "bug", "revision", "feature")] == [0, 0, 0, 5000]
    third = log("revision")
    assert third["extra_amount"] == 1000 and third["status"] == "Pending Approval"
    done = client.post(f"{public}/revisions", json={"id": third["id"], "accept": True}).get_json()
    assert done["policy"]["used"] == 3 and done["changes"]
    client.post(f"{public}/submit", json={"approved_scope": True})
    after = client.put(f"{own}/revisions", headers=auth, json={**policy, "price": 9000, "handover": "2020-01-01"})
    assert after.get_json()["policy"]["price"] == 1000 and after.get_json()["policy"]["free_until"] == "2020-01-16"
