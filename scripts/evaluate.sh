#!/usr/bin/env bash
# Measure the model on the folders inside photos/ (one folder per label).
set -e
cd "$(dirname "$0")/.."
docker compose run --rm -v "$PWD/photos:/photos" backend python evaluate.py /photos
