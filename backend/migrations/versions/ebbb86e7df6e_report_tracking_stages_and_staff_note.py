"""report tracking stages and staff note

Adds the "in_progress" stage times and an encrypted staff message for the student.

Revision ID: ebbb86e7df6e
Revises: 3a2a939117ed
Create Date: 2026-12-03 01:02:22.431859

"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "ebbb86e7df6e"
down_revision = "3a2a939117ed"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("reports", schema=None) as batch_op:
        batch_op.add_column(sa.Column("staff_note", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("reviewed_at", sa.DateTime(), nullable=True))
        batch_op.add_column(sa.Column("in_progress_at", sa.DateTime(), nullable=True))
        batch_op.add_column(sa.Column("resolved_at", sa.DateTime(), nullable=True))


def downgrade():
    with op.batch_alter_table("reports", schema=None) as batch_op:
        batch_op.drop_column("resolved_at")
        batch_op.drop_column("in_progress_at")
        batch_op.drop_column("reviewed_at")
        batch_op.drop_column("staff_note")
