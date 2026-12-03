import secrets
from datetime import datetime
from enum import StrEnum

from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from ..extensions import db
from .types import EncryptedText, UTCDateTime, isoformat, str_enum, utcnow

# No 0/O/1/I so reference IDs are easy to read back over the phone.
_REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class ReportCategory(StrEnum):
    EMERGENCY = "emergency"
    MAINTENANCE = "maintenance"
    CRIME = "crime"
    OTHER = "other"


class ReportStatus(StrEnum):
    """Tracking stages shown to the student, in order."""

    SUBMITTED = "submitted"
    IN_REVIEW = "in_review"  # "Reviewed" in the app
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"


def new_reference_id(category: ReportCategory) -> str:
    prefix = "EMG" if category is ReportCategory.EMERGENCY else "RPT"
    suffix = "".join(secrets.choice(_REFERENCE_ALPHABET) for _ in range(6))
    return f"{prefix}-{suffix}"


class Report(db.Model):
    """A submitted report. The reporter is stored only in encrypted / blind-indexed form."""

    __tablename__ = "reports"

    id: Mapped[int] = mapped_column(primary_key=True)
    reference_id: Mapped[str] = mapped_column(String(12), unique=True)
    category: Mapped[ReportCategory] = mapped_column(str_enum(ReportCategory))
    status: Mapped[ReportStatus] = mapped_column(
        str_enum(ReportStatus), default=ReportStatus.SUBMITTED
    )
    # Short label from the app, e.g. "Dorm Issue". Plain text so maintainers can sort by it.
    issue_type: Mapped[str | None] = mapped_column(String(50))
    # What the student wrote is encrypted at rest.
    location_text: Mapped[str] = mapped_column(EncryptedText)
    details: Mapped[str] = mapped_column(EncryptedText)

    # See app/security/crypto.py. Never store the plain user ID here.
    reporter_ref_enc: Mapped[str] = mapped_column(Text)
    reporter_ref_idx: Mapped[str] = mapped_column(String(64), index=True)

    # Latest message from staff to the student, encrypted like the report text.
    staff_note: Mapped[str | None] = mapped_column(EncryptedText)
    # When each tracking stage was first reached (submitted = created_at).
    reviewed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    in_progress_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    resolved_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "reference_id": self.reference_id,
            "category": self.category.value,
            "issue_type": self.issue_type,
            "status": self.status.value,
            "location": self.location_text,
            "details": self.details,
            "staff_note": self.staff_note,
            "status_history": {
                ReportStatus.SUBMITTED.value: isoformat(self.created_at),
                ReportStatus.IN_REVIEW.value: isoformat(self.reviewed_at),
                ReportStatus.IN_PROGRESS.value: isoformat(self.in_progress_at),
                ReportStatus.RESOLVED.value: isoformat(self.resolved_at),
            },
            "created_at": isoformat(self.created_at),
            "updated_at": isoformat(self.updated_at),
        }
