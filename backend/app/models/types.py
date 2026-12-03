from datetime import UTC, datetime
from enum import StrEnum

from sqlalchemy import DateTime, Enum, Text
from sqlalchemy.types import TypeDecorator

from ..security.crypto import get_cipher


def utcnow() -> datetime:
    return datetime.now(UTC)


class UTCDateTime(TypeDecorator):
    """Stores datetimes as UTC and always returns timezone-aware values.

    SQLite has no timezone support, so values come back naive; this re-attaches UTC.
    """

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("Naive datetimes are not allowed; use timezone-aware UTC.")
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect):
        return value.replace(tzinfo=UTC) if value is not None else None


class EncryptedText(TypeDecorator):
    """Personal data encrypted at rest with the app's field cipher (Fernet, AES + HMAC).

    Values are encrypted before they reach the database and decrypted when read, so the
    rest of the code works with plain strings while the database file holds only
    ciphertext. Fernet output is randomised: never filter or sort on these columns.
    """

    impl = Text
    cache_ok = True

    def process_bind_param(self, value: str | None, dialect):
        return None if value is None else get_cipher().encrypt(value)

    def process_result_value(self, value: str | None, dialect):
        return None if value is None else get_cipher().decrypt(value)


def render_alembic_item(type_, obj, _autogen_context):
    """Write custom types as plain SQL types in migrations, so they don't import app code."""
    if type_ == "type" and isinstance(obj, UTCDateTime):
        return "sa.DateTime()"
    if type_ == "type" and isinstance(obj, EncryptedText):
        return "sa.Text()"
    return False


def isoformat(value: datetime | None) -> str | None:
    return value.isoformat().replace("+00:00", "Z") if value else None


def str_enum(enum_cls: type[StrEnum]) -> Enum:
    """Store a StrEnum by value in a VARCHAR column (portable across databases)."""
    return Enum(
        enum_cls, native_enum=False, length=20, values_callable=lambda e: [m.value for m in e]
    )
