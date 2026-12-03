"""encrypt personal data at rest

Names, phone numbers, student IDs, emergency contacts, and report location/details
become Fernet ciphertext (see ``EncryptedText``). Existing rows are encrypted in place
with the app's ``DATA_ENCRYPTION_KEY``; downgrade decrypts them again.

Also adds ``users.student_id`` and ``reports.issue_type``.

Revision ID: 3a2a939117ed
Revises: 6ecb4394de01
Create Date: 2026-12-02 23:50:16.849311

"""

from alembic import op
import sqlalchemy as sa
from flask import current_app


# revision identifiers, used by Alembic.
revision = "3a2a939117ed"
down_revision = "6ecb4394de01"
branch_labels = None
depends_on = None

# Table -> {column: (old VARCHAR length, nullable)}. reports.details was already TEXT.
ENCRYPTED_COLUMNS = {
    "users": {"name": (100, False), "phone": (20, True)},
    "emergency_contacts": {
        "name": (100, False),
        "phone": (20, False),
        "relationship": (50, True),
    },
    "reports": {"location_text": (200, False), "details": (None, False)},
}


def _rewrite(transform) -> None:
    """Apply ``transform`` to every non-null value of every encrypted column."""
    conn = op.get_bind()
    for table, columns in ENCRYPTED_COLUMNS.items():
        names = list(columns)
        rows = conn.execute(sa.text(f"SELECT id, {', '.join(names)} FROM {table}")).mappings()
        for row in list(rows):
            values = {c: transform(row[c]) for c in names if row[c] is not None}
            if values:
                assignments = ", ".join(f"{c} = :{c}" for c in values)
                conn.execute(
                    sa.text(f"UPDATE {table} SET {assignments} WHERE id = :id"),
                    {**values, "id": row["id"]},
                )


def upgrade():
    for table, columns in ENCRYPTED_COLUMNS.items():
        with op.batch_alter_table(table, schema=None) as batch_op:
            for column, (length, nullable) in columns.items():
                if length is not None:
                    batch_op.alter_column(
                        column,
                        existing_type=sa.VARCHAR(length=length),
                        type_=sa.Text(),
                        existing_nullable=nullable,
                    )

    with op.batch_alter_table("reports", schema=None) as batch_op:
        batch_op.add_column(sa.Column("issue_type", sa.String(length=50), nullable=True))

    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("student_id", sa.Text(), nullable=True))

    cipher = current_app.extensions["field_cipher"]
    _rewrite(cipher.encrypt)


def downgrade():
    cipher = current_app.extensions["field_cipher"]
    _rewrite(cipher.decrypt)

    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_column("student_id")

    with op.batch_alter_table("reports", schema=None) as batch_op:
        batch_op.drop_column("issue_type")

    for table, columns in ENCRYPTED_COLUMNS.items():
        with op.batch_alter_table(table, schema=None) as batch_op:
            for column, (length, nullable) in columns.items():
                if length is not None:
                    batch_op.alter_column(
                        column,
                        existing_type=sa.Text(),
                        type_=sa.VARCHAR(length=length),
                        existing_nullable=nullable,
                    )
