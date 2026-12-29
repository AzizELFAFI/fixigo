"""Test local du catalogue Docker avec la bibliothèque standard Python."""
import json
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from uuid import uuid4

BASE = "http://localhost:5274/api/"
TOKEN = "http://localhost:8281/realms/FixiGo/protocol/openid-connect/token"


def login(name):
    form = urlencode(dict(client_id="fixigo-frontend", grant_type="password",
                          username=name, password="DemoFixigo26!"))
    with urlopen(TOKEN, form.encode(), timeout=15) as response:
        return json.load(response)["access_token"]


def call(path, token=None, method="GET", data=None, status=200):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    body = json.dumps(data).encode() if data is not None else None
    req = Request(BASE + path, body, headers, method=method)
    try:
        response = urlopen(req, timeout=15)
    except HTTPError as error:
        if error.code == status:
            return
        raise
    with response:
        assert response.status == status, (method, path, response.status)
        return json.load(response) if status != 204 else None


def test_catalogue():
    admin, artisan, client = map(login, ["admin1", "artisan1", "client1"])
    assert call("offers") and call("categories")
    pro = call("professionals/me", artisan)
    assert pro["username"] == "artisan1"
    assert all(o["professionalId"] == pro["id"] for o in call("offers/mine", artisan))
    cat = {"name": "Test-" + uuid4().hex}
    for token in [artisan, client]:
        call("categories", token, "POST", cat, 403)
    category = call("categories", admin, "POST", cat, 201)
    path = "categories/" + category["id"]
    try:
        cat["name"] += "-mod"
        call(path, admin, "PUT", cat)
        offer = dict(title=cat["name"], price=25, durationMinutes=45,
                     professionalId=pro["id"], categoryId=category["id"])
        call("offers", client, "POST", offer, 403)
        item = call("offers", artisan, "POST", offer, 201)
        key = "offers/" + item["id"]
        try:
            offer["price"] = 32
            call(key, artisan, "PUT", offer)
            result = call("offers?" + urlencode({"categoryId": category["id"]}))
            assert result[0]["price"] == 32
            call(key, login("artisan2"), "DELETE", status=403)
            call(path, admin, "DELETE", status=409)
        finally:
            call(key, artisan, "DELETE", status=204)
    finally:
        call(path, admin, "DELETE", status=204)
    print("OK - Keycloak, catalogue, filtres, droits et modifications")


if __name__ == "__main__":
    test_catalogue()
