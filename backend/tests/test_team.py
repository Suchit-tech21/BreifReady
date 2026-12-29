from test_core import client  # noqa: F401

def test_handoff_flow_and_isolation(client):
    def user(n):
        r = client.post("/api/auth/register", json={"name": n, "email": f"{n}@x.io", "password": "secret123"}).get_json()
        return {"Authorization": f"Bearer {r['token']}"}, r["user"]["id"]
    (a, _), (b, bid), (c, _) = user("a"), user("b"), user("c")
    post = lambda u, p, d: client.post("/api/team" + p, json=d, headers=u)
    tid = post(a, "", {"name": "T"}).get_json()["id"]
    code = post(a, f"/{tid}/invites", {"email": "b@x.io"}).get_json()["token"]
    assert post(c, "/join", {"token": code}).status_code == 400
    assert post(b, "/join", {"token": code}).status_code == 200
    assert post(b, "/join", {"token": code}).status_code == 400
    assert client.get(f"/api/team/{tid}", headers=c).status_code == 404
    h = post(a, f"/{tid}/handoffs", {"task": "Dashboard", "assignee": str(bid)}).get_json()
    url = f"/handoffs/{h['id']}"
    assert post(c, url, {}).status_code == 404
    assert post(a, url, {"action": "approve", "rev": h["rev"]}).status_code == 409
    full = {"action": "edit", "rev": h["rev"], "contract": {k: "x" for k in ("api", "request_response", "database", "auth", "acceptance", "definition_of_done")},
            "answers": {str(i): "y" for i in range(len(h["questions"]))}}
    h = post(a, url, full).get_json()
    assert h["score"] == 100
    h = post(a, url, {"action": "approve", "rev": h["rev"]}).get_json()
    assert h["status"] == "draft"
    assert post(b, url, {"action": "approve", "rev": h["rev"] - 1}).status_code == 409
    h = post(b, url, {"action": "approve", "rev": h["rev"]}).get_json()
    assert h["status"] == "ready"
    assert post(a, url, full | {"rev": h["rev"]}).status_code == 409
    assert post(b, f"/{tid}/members/{bid}", {"role": "manager", "title": "x"}).status_code == 403
    assert post(a, f"/{tid}/tasks", {"title": "t", "assignee": str(bid), "priority": "high"}).status_code == 201
    task = client.get(f"/api/team/{tid}", headers=a).get_json()["tasks"][0]
    move = {"rev": task["rev"], "status": "in_progress"}
    assert post(c, f"/tasks/{task['id']}", move).status_code == 404
    assert post(b, f"/tasks/{task['id']}", move).status_code == 200
    assert post(b, f"/tasks/{task['id']}", move).status_code == 409
    assert post(a, f"/{tid}/members/{bid}", {"role": "viewer", "title": "QA"}).status_code == 200
    assert post(b, f"/{tid}/decisions", {"title": "t", "reason": "r"}).status_code == 403
