"""One-time location sharing: ``/api/v1/location``."""

from flask import Blueprint
from flask_jwt_extended import current_user, get_jwt_identity, jwt_required, verify_jwt_in_request
from flask_limiter.util import get_remote_address
from pydantic import Field, StrictBool, field_validator, model_validator

from ..extensions import limiter
from ..services import contacts as contacts_service
from ..services import location as service
from ..validation import Schema, parse_body

bp = Blueprint("location", __name__, url_prefix="/location")


def _per_user() -> str:
    verify_jwt_in_request(optional=True)
    identity = get_jwt_identity()
    return f"user:{identity}" if identity else get_remote_address()


class ShareBody(Schema):
    contact_id: int
    # GPS coordinates, or a short place label when GPS is off or denied (SDD 4.5.2).
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    location_label: str | None = Field(default=None, min_length=1, max_length=120)
    # Must be JSON true (not 1 or "yes"): the app shows the recipient and the user taps "Send".
    confirmed: StrictBool

    @field_validator("confirmed")
    @classmethod
    def _must_confirm(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError("Confirm the recipient before sending your location.")
        return value

    @model_validator(mode="after")
    def _where(self):
        has_lat, has_lng = self.latitude is not None, self.longitude is not None
        if has_lat != has_lng:
            raise ValueError("Send both latitude and longitude, or neither.")
        if not has_lat and not self.location_label:
            raise ValueError("Send GPS coordinates or a location_label such as a building name.")
        return self


@bp.post("/share")
@jwt_required()
@limiter.limit("5 per minute;20 per hour", key_func=_per_user)
def share():
    body = parse_body(ShareBody)
    contact = contacts_service.get_contact(current_user, body.contact_id)
    return service.share_location(
        current_user, contact, body.latitude, body.longitude, body.location_label
    )
