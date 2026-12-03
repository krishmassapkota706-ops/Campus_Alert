"""Raw database view for maintainers: ``/api/v1/admin/database``."""

from flask import Blueprint

from ..models import Role
from ..security.auth import role_required
from ..services import storage as service

bp = Blueprint("admin_database", __name__, url_prefix="/admin/database")


@bp.get("")
@role_required(Role.MAINTAINER)
def overview():
    """Recent rows of each table as stored: encrypted columns stay ciphertext."""
    return service.database_overview()
