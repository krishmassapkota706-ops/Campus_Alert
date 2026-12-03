#!/bin/sh
# Bring the database schema up to date and load the resource directory (only if empty),
# then start the server. Both steps are safe to run on every start.
set -e

export FLASK_APP=wsgi
flask init-db
flask seed-resources
# Class demo: create the demo student/maintainer that the "demo student" button uses.
case "$DEMO_LOGIN" in true|1|yes) flask seed-db ;; esac

exec "$@"
