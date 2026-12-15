# Anime Undimmer

Anime Undimmer is a video-processing app with a FastAPI backend and a SvelteKit frontend. The backend serves the built frontend, so you can use the full app from one local address.

Upstream project reference: [projectdate/anime-undimmer](https://github.com/projectdate/anime-undimmer).

## Prerequisites

- [Bun](https://bun.sh/) for JavaScript dependencies and scripts. npm can be used instead.
- Python 3.13 or newer and [uv](https://docs.astral.sh/uv/) for the backend.

## Setup

From the project root, install the root tools and frontend dependencies:

```bash
bun install
cd frontend
bun install
cd ..
```

With npm, run `npm install` in the project root and in `frontend/` instead.

Install the Python dependencies from the project root:

```bash
uv sync --directory backend
```

The example environment files contain the default local URLs. Copy them if you need to customize the settings:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

The defaults are `PUBLIC_BASE_URL=http://localhost:8000` for the backend and `PUBLIC_API_BASE_URL=http://localhost:8000` for the frontend. The app works with these defaults without creating `.env` files.

## Generate API Types

Start the backend first so the generator can read its OpenAPI schema at `/openapi.json`. From the `frontend/` directory, run:

```bash
bun run api:gen
```

This generates the typed frontend API client from the running backend. If the backend uses another address, set `PUBLIC_API_BASE_URL` to that address before generating, and keep the frontend `.env` value in sync.

## Run the App

From the project root, start the integrated development setup:

```bash
bun run dev
```

This starts FastAPI and watches/builds the frontend into `frontend/build`. Open [http://localhost:8000](http://localhost:8000) to use the app. The API documentation is available at [http://localhost:8000/docs](http://localhost:8000/docs).

To run the frontend dev server separately, start the backend with `bun run dev:backend` from the project root, then run `bun run dev` from `frontend/`. The frontend dev server is normally available at [http://localhost:5173](http://localhost:5173).

FastAPI uses port 8000 by default. If you change it, update the backend start command, `PUBLIC_BASE_URL` in `backend/.env`, and `PUBLIC_API_BASE_URL` in `frontend/.env`; then regenerate the API client against the new address. The values in these files should point to the same backend URL.