"""Show rows exactly as they sit in the database, to prove what is encrypted at rest.

The ORM decrypts ``EncryptedText`` columns automatically, so these views read the
tables with plain SQL instead and label every value:

* ``encrypted`` - Fernet ciphertext. Readable only with ``DATA_ENCRYPTION_KEY``, which
  lives in the server's environment, never in the database.
* ``hashed`` - one-way (password hash, HMAC blind index). Can't be turned back into
  the original value by anyone.
* ``plain`` - stored as-is (ids, email used for sign-in, category, status, timestamps).

Students see only their own rows, with the decrypted value next to each ciphertext.
Maintainers can see recent rows of every table, ciphertext only.
"""

from sqlalchemy import text

from ..extensions import db
from ..models import User
from ..security.crypto import get_cipher

# Table -> columns to show, in order. Fixed names only: never built from user input.
TABLES: dict[str, tuple[str, ...]] = {
    "users": (
        "id",
        "email",
        "name",
        "phone",
        "student_id",
        "password_hash",
        "role",
        "created_at",
    ),
    "emergency_contacts": ("id", "user_id", "name", "phone", "relationship", "created_at"),
    "reports": (
        "id",
        "reference_id",
        "category",
        "issue_type",
        "status",
        "location_text",
        "details",
        "reporter_ref_enc",
        "reporter_ref_idx",
        "staff_note",
        "created_at",
    ),
    "emergency_events": ("id", "action", "simulated", "user_ref_enc", "user_ref_idx", "created_at"),
}

ENCRYPTED = {
    "users": {"name", "phone", "student_id"},
    "emergency_contacts": {"name", "phone", "relationship"},
    "reports": {"location_text", "details", "reporter_ref_enc", "staff_note"},
    "emergency_events": {"user_ref_enc"},
}
HASHED = {
    "users": {"password_hash"},
    "reports": {"reporter_ref_idx"},
    "emergency_events": {"user_ref_idx"},
}

SUMMARY = {
    "database": "SQLite",
    "cipher": "Fernet (AES-128-CBC with HMAC-SHA256), a new random IV for every value",
    "key_location": (
        "DATA_ENCRYPTION_KEY is set in the server's environment and is never stored in the "
        "database, so a copy of the database file alone reveals no personal details."
    ),
    "passwords": "Stored only as salted scrypt hashes, which can't be decrypted.",
    "not_stored": "Live location coordinates are never written to the database.",
}

MAX_ROWS = 25
_HASH_PREVIEW = 40


def _kind(table: str, column: str) -> str:
    if column in ENCRYPTED.get(table, ()):
        return "encrypted"
    if column in HASHED.get(table, ()):
        return "hashed"
    return "plain"


def _stored(value) -> str | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return "true" if value else "false"
    return str(value)


def _raw_rows(table: str, where: str = "", params: dict | None = None) -> list[dict]:
    columns = ", ".join(TABLES[table])
    sql = f"SELECT {columns} FROM {table} {where} ORDER BY id DESC LIMIT :limit"  # noqa: S608
    result = db.session.execute(text(sql), {**(params or {}), "limit": MAX_ROWS})
    return [dict(row) for row in result.mappings()]


def _cells(table: str, row: dict, decrypt: bool) -> list[dict]:
    cipher = get_cipher()
    cells = []
    for column in TABLES[table]:
        stored = _stored(row[column])
        kind = _kind(table, column)
        cell = {"column": column, "kind": kind, "stored": stored}
        if kind == "hashed" and column == "password_hash" and stored:
            cell["stored"] = stored[:_HASH_PREVIEW] + "…"
        if decrypt and kind == "encrypted" and stored is not None:
            plain = cipher.decrypt(stored)
            if column in ("reporter_ref_enc", "user_ref_enc"):
                plain = f"user #{plain}"
            cell["decrypted"] = plain
        cells.append(cell)
    return cells


def _table(table: str, rows: list[dict], decrypt: bool, total: int | None = None) -> dict:
    body = {
        "table": table,
        "columns": list(TABLES[table]),
        "rows": [_cells(table, row, decrypt) for row in rows],
    }
    if total is not None:
        body["total_rows"] = total
    return body


def user_storage(user: User) -> dict:
    """The signed-in user's own rows as stored, with decrypted values alongside."""
    index = get_cipher().blind_index(str(user.id))
    tables = [
        _table("users", _raw_rows("users", "WHERE id = :uid", {"uid": user.id}), True),
        _table(
            "emergency_contacts",
            _raw_rows("emergency_contacts", "WHERE user_id = :uid", {"uid": user.id}),
            True,
        ),
        _table(
            "reports",
            _raw_rows("reports", "WHERE reporter_ref_idx = :idx", {"idx": index}),
            True,
        ),
        _table(
            "emergency_events",
            _raw_rows("emergency_events", "WHERE user_ref_idx = :idx", {"idx": index}),
            True,
        ),
    ]
    return {**SUMMARY, "scope": "your rows only", "tables": tables}


def database_overview() -> dict:
    """Recent rows of every personal-data table, ciphertext only (maintainer view)."""
    tables = []
    for table in TABLES:
        total = db.session.scalar(text(f"SELECT COUNT(*) FROM {table}"))  # noqa: S608
        tables.append(_table(table, _raw_rows(table), decrypt=False, total=total))
    return {**SUMMARY, "scope": f"latest {MAX_ROWS} rows per table", "tables": tables}
