# Docker and integration

Three containers, one network, one published port. This part owns the Dockerfiles,
`docker-compose.yml`, `nginx.conf`, the scripts, the CI workflow and the
architecture note.

## What exists

```
backend/Dockerfile      python 3.12 slim, pip first, model copied next to main.py
frontend/Dockerfile     nginx:alpine, static files baked in
frontend/nginx.conf     serves the page, forwards /api/ to backend:8000
docker-compose.yml      db, backend, frontend
scripts/smoke.sh        four curls against a running stack
scripts/evaluate.sh     accuracy run in a throwaway container
.github/workflows/ci.yml   model tests, backend tests, frontend check, full stack
docs/architecture.md    the same picture with the reasons
```

## Order of startup

Compose starts `db` first because `backend` waits on `condition: service_healthy`,
and the health check is `mysqladmin ping`, retried every five seconds. `frontend`
waits the same way on `backend`'s `/api/health`. Plain `depends_on` would only wait
for the container to start, and MySQL needs about twenty seconds before it accepts
a connection.

The table is created once, by MySQL itself, from
`./database/schema.sql` mounted into `/docker-entrypoint-initdb.d/`. That folder
only runs on an empty data directory, which is why changing the schema needs
`docker compose down -v` once.

All three services use `restart: unless-stopped`, so they come back by themselves
when Docker or WSL restarts. We tested that by restarting WSL mid-session; the app
returned without touching a terminal.

## One request through the stack

The browser asks for `/api/scans`. nginx has the page, so it answers the static
files itself and proxies `/api/` to `http://backend:8000`, where `backend` is the
service name on the Docker network. The backend talks to `db` the same way. Same
origin for the browser means no CORS anywhere in the project.

nginx also carries `client_max_body_size 10m`, because its default of 1 MB would
reject an 8 MB phone photo before FastAPI ever saw it, and a small block that gives
`.ttf` files the right MIME type, which the nginx image does not ship.

## Commands

```bash
cp .env.example .env
docker compose up -d --build
docker compose ps
docker compose logs -f backend
docker compose down          # keep the scans
docker compose down -v       # delete the database
```

## CI

Four jobs on every pull request and on pushes to main: `backend-tests` (seven tests
that need no database), `ml-tests` (four model tests), `frontend-check`
(`node --check` plus a check that every id `app.js` asks for exists in the HTML),
and `compose-tests`, which builds the three images, starts them, waits for
`/api/health` and runs all ten tests inside the backend container.

## Things to be able to explain

- Why a proxy instead of letting the browser call port 8000 directly: one origin,
  no CORS, and the backend port never has to be published.
- Why the backend build context is the repository root: the image needs
  `backend/*.py` and `ml/*.py` in the same folder, so `main.py` can import the
  model as a normal module.
- Why health checks instead of `sleep 20`: startup time is not a fixed number, and
  a sleep is either too short or wasted.
