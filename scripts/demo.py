"""Scénario local FixiGo. Écrit des données de démonstration dans les cinq services."""
import json
import time
from datetime import date, timedelta
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE = "http://127.0.0.1:9090/api/"
AUTH = "http://localhost:8181/realms/FixiGo/protocol/openid-connect/token"


def login(role):
    body = urlencode(dict(grant_type="password", client_id="fixigo-frontend",
                          username=role + "1", password=role + "123"))
    with urlopen(AUTH, body.encode(), timeout=15) as response:
        return json.load(response)["access_token"]


def api(path, token=None, method="GET", data=None, expected=200):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    body = json.dumps(data).encode() if data is not None else None
    req = Request(BASE + path, body, headers, method=method)
    try:
        with urlopen(req, timeout=20) as response:
            code, raw = response.status, response.read()
    except HTTPError as err:
        if err.code == expected:
            return
        raise RuntimeError(f"{method} {path} : HTTP {err.code}, {err.read()[:300]}") from err
    if code != expected:
        raise RuntimeError(f"{method} {path} : HTTP {code}, attendu {expected}")
    return raw if path.endswith("/pdf") else json.loads(raw)


def wait_for(check, label):
    for _ in range(30):
        if check():
            return
        time.sleep(1)
    raise RuntimeError(label)


def run():
    client, artisan, admin = [login(x) for x in ("client", "artisan", "admin")]
    api("payments/stats", client, expected=403)
    api("payments/stats", admin)
    pro = api("professionals/me", artisan)
    offer = next(o for o in api("offers") if o["professionalId"] == pro["id"])
    print("Accès et catalogue OK :", offer["title"])
    slots = api("slots?professionalId=" + pro["id"], artisan)
    day = date.today() + timedelta(days=2)
    occupied = {s["date"] for s in slots}
    while day.isoformat() in occupied:
        day += timedelta(days=1)
    plan = dict(professionalId=pro["id"], date=day.isoformat(),
                startTime="08:00", endTime="12:00")
    slot = api("slots", artisan, "POST", plan, 201)
    api("slots", artisan, "POST", plan, 409)
    request = dict(clientId="client1", offerId=offer["id"], address="Tunis, démo")
    api("bookings", client, "POST", request, 400)
    request["slotId"] = slot["id"]
    booking = api("bookings", client, "POST", request, 201)
    path = "bookings/" + booking["id"]
    api("bookings", client, "POST", request, 409)
    for action in ["accept", "complete"]:
        api(path + "/" + action, artisan, "PATCH", {"changedBy": "artisan1"})
    print("Réservation terminée :", booking["id"])
    payment = api("payments", client, "POST", dict(
        bookingId=booking["id"], paymentMethod="CARD_SIMULATED"), 201)
    pdf = api("invoices/" + payment["invoiceId"] + "/pdf", client)
    if not pdf.startswith(b"%PDF"):
        raise RuntimeError("Facture PDF invalide")
    wait_for(lambda: api(path, client)["paid"], "Paiement non reçu par Booking")
    print("Paiement simulé et facture PDF OK")
    review = dict(bookingId=booking["id"], rating=5, comment="Test de démonstration")
    api("reviews", admin, "POST", review, 403)
    api("reviews", client, "POST", review, 201)
    api("reviews", client, "POST", review, 409)
    complaint = api("complaints", client, "POST", dict(
        bookingId=booking["id"], subject="Suivi démo", description="Test du circuit de résolution"), 201)
    api("complaints/" + complaint["id"] + "/status", admin, "PATCH",
        dict(status="RESOLVED", resolutionNote="Test terminé"))
    print("Avis et réclamation OK")
    plan.update(startTime="12:00", endTime="16:00")
    second = api("slots", artisan, "POST", plan, 201)
    request["slotId"] = second["id"]
    cancelled = api("bookings", client, "POST", request, 201)
    api("bookings/" + cancelled["id"] + "/cancel", client, "PATCH", {"changedBy": "client1"})
    wait_for(lambda: api("slots/" + second["id"], client)["available"], "Créneau non libéré")
    wait_for(lambda: bool(api("notifications", client)), "Notification manquante")
    print("Annulation, libération du créneau et notifications OK")


if __name__ == "__main__":
    run()
