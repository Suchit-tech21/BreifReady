from test_core import client  # noqa: F401


def test_deadline_set_list_isolation_and_removal(client):
    def user(n):
        r = client.post("/api/auth/register", json={"name": n, "email": f"{n}@d.io", "password": "secret123"}).get_json()
        return {"Authorization": f"Bearer {r['token']}"}
    a, b = user("a"), user("b")
    brief = client.post("/api/briefs/analyze", json={"raw_text": "website for my restaurant"}, headers=a).get_json()["brief"]
    url = f"/api/briefs/{brief['id']}/deadline"
    assert client.put(url, json={"due": "2027-01-02"}, headers=b).status_code == 404
    assert client.put(url, json={"due": "soon"}, headers=a).status_code == 400
    assert client.put(url, json={"due": "2027-01-02"}, headers=a).status_code == 200
    assert client.get("/api/deadlines", headers=a).get_json()[str(brief["id"])]["due"] == "2027-01-02"
    assert client.get("/api/deadlines", headers=b).get_json() == {}
    client.delete(f"/api/briefs/{brief['id']}", headers=a)
    assert client.get("/api/deadlines", headers=a).get_json() == {}
