"""Encryption at rest and the stored-data views (US-18; TC-PRIV-03, TC-DB-02)."""

import pytest
from conftest import PASSWORD, auth_header
from sqlalchemy import text

from app.models import Role, User
from app.seed import DEMO_STUDENT_EMAIL, seed_demo_data

ME_DATA = "/api/v1/me/data"
ADMIN_DB = "/api/v1/admin/database"


@pytest.fixture
def headers(signup):
    return auth_header(signup(name="Jack Rabbit")["access_token"])


@pytest.fixture
def filled(client, headers):
    """A profile, one contact and one report, all through the public API."""
    client.patch(
        "/api/v1/me", json={"phone": "605-555-0142", "student_id": "101234567"}, headers=headers
    )
    client.post(
        "/api/v1/contacts",
        json={"name": "Anita Rabbit", "phone": "605-555-0199", "relationship": "Parent"},
        headers=headers,
    )
    res = client.post(
        "/api/v1/reports",
        json={
            "category": "maintenance",
            "issue_type": "Dorm Issue",
            "location": "Hansen Hall 214",
            "details": "Heater broken",
        },
        headers=headers,
    )
    assert res.status_code == 201
    return res.get_json()["report"]


def raw(db, sql: str):
    return db.session.execute(text(sql)).one()


def test_personal_fields_are_ciphertext_in_the_database(client, db, headers, filled):
    user = raw(db, "SELECT name, phone, student_id, email FROM users")
    contact = raw(db, "SELECT name, phone, relationship FROM emergency_contacts")
    report = raw(db, "SELECT location_text, details, issue_type FROM reports")

    for value in (*user[:3], *contact, *report[:2]):
        assert value.startswith("gAAAAA"), value  # Fernet token prefix
    for plain in ("Jack Rabbit", "+16055550142", "101234567", "Anita", "Hansen", "Heater"):
        assert all(plain not in str(v) for v in (*user[:3], *contact, *report[:2]))
    assert user.email == "jack@jacks.sdstate.edu"  # sign-in identifier stays searchable
    assert report.issue_type == "Dorm Issue"


def test_api_returns_decrypted_values(client, headers, filled):
    me = client.get("/api/v1/me", headers=headers).get_json()
    assert (me["name"], me["phone"], me["student_id"]) == (
        "Jack Rabbit",
        "+16055550142",
        "101234567",
    )
    contact = client.get("/api/v1/contacts", headers=headers).get_json()["contacts"][0]
    assert contact["name"] == "Anita Rabbit"
    assert filled["location"] == "Hansen Hall 214"
    assert filled["issue_type"] == "Dorm Issue"


def test_same_value_encrypts_differently_each_time(client, db, headers):
    for _ in range(2):
        client.post(
            "/api/v1/contacts", json={"name": "Same", "phone": "605-555-0199"}, headers=headers
        )
    names = db.session.execute(text("SELECT name FROM emergency_contacts")).scalars().all()
    assert len(set(names)) == 2


def test_register_saves_phone_and_student_id(client, outbox):
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "new@jacks.sdstate.edu",
            "password": PASSWORD,
            "name": "New Student",
            "phone": "605-555-0142",
            "student_id": "101234567",
        },
    )
    assert res.status_code == 201
    user = res.get_json()["user"]
    assert (user["phone"], user["student_id"]) == ("+16055550142", "101234567")


def test_my_data_shows_own_rows_as_stored(client, headers, filled, signup):
    signup(email="other@jacks.sdstate.edu", name="Other Person")
    body = client.get(ME_DATA, headers=headers).get_json()

    tables = {t["table"]: t for t in body["tables"]}
    assert len(tables["users"]["rows"]) == 1
    cells = {c["column"]: c for c in tables["users"]["rows"][0]}
    assert cells["email"] == {
        "column": "email",
        "kind": "plain",
        "stored": "jack@jacks.sdstate.edu",
    }
    assert cells["name"]["kind"] == "encrypted"
    assert cells["name"]["stored"].startswith("gAAAAA")
    assert cells["name"]["decrypted"] == "Jack Rabbit"
    assert cells["password_hash"]["kind"] == "hashed"
    assert cells["password_hash"]["stored"].endswith("…")
    assert "decrypted" not in cells["password_hash"]

    report = {c["column"]: c for c in tables["reports"]["rows"][0]}
    assert report["details"]["decrypted"] == "Heater broken"
    assert report["reporter_ref_enc"]["decrypted"].startswith("user #")
    assert len(tables["emergency_contacts"]["rows"]) == 1
    assert "DATA_ENCRYPTION_KEY" in body["key_location"]


def test_my_data_requires_auth(client):
    assert client.get(ME_DATA).status_code == 401


def test_database_view_is_for_maintainers_only(client, db, headers, filled, signup):
    assert client.get(ADMIN_DB, headers=headers).status_code == 403

    tokens = signup(email="staff@jacks.sdstate.edu")
    staff = db.session.scalar(db.select(User).filter_by(email="staff@jacks.sdstate.edu"))
    staff.role = Role.MAINTAINER
    db.session.commit()

    res = client.get(ADMIN_DB, headers=auth_header(tokens["access_token"]))
    assert res.status_code == 200
    tables = {t["table"]: t for t in res.get_json()["tables"]}
    assert tables["users"]["total_rows"] == 2
    assert tables["reports"]["total_rows"] == 1
    for table in tables.values():
        for row in table["rows"]:
            assert all("decrypted" not in cell for cell in row)


# ---- Demo helpers ----


def test_demo_code_is_hidden_by_default(client):
    res = client.post(
        "/api/v1/auth/register",
        json={"email": "a@jacks.sdstate.edu", "password": PASSWORD, "name": "A"},
    )
    assert "demo_code" not in res.get_json()


def test_demo_code_is_returned_when_enabled(app, client):
    app.config["DEMO_SHOW_CODES"] = True
    res = client.post(
        "/api/v1/auth/register",
        json={"email": "a@jacks.sdstate.edu", "password": PASSWORD, "name": "A"},
    )
    code = res.get_json()["demo_code"]
    res = client.post(
        "/api/v1/auth/verify-email", json={"email": "a@jacks.sdstate.edu", "code": code}
    )
    assert res.status_code == 200


def test_demo_code_needs_demo_mode(app, client):
    app.config.update(DEMO_SHOW_CODES=True, DEMO_MODE=False)
    res = client.post(
        "/api/v1/auth/register",
        json={"email": "a@jacks.sdstate.edu", "password": PASSWORD, "name": "A"},
    )
    assert "demo_code" not in res.get_json()


def test_demo_login_is_off_by_default(client):
    assert client.post("/api/v1/auth/demo-login").status_code == 404


def test_demo_login_signs_in_seeded_student(app, client):
    app.config["DEMO_LOGIN"] = True
    assert client.post("/api/v1/auth/demo-login").status_code == 404  # not seeded yet
    seed_demo_data()
    res = client.post("/api/v1/auth/demo-login")
    assert res.status_code == 200
    body = res.get_json()
    assert body["user"]["email"] == DEMO_STUDENT_EMAIL
    me = client.get("/api/v1/me", headers=auth_header(body["access_token"]))
    assert me.get_json()["email"] == DEMO_STUDENT_EMAIL
