# Ahvanam restaurant platform

Menu, tables, orders, GST bills, history and statistics for restaurants with one or more outlets.

- What it must do: [specs/constitution.md](specs/constitution.md)
- Where things stand: [docs/PROGRESS.md](docs/PROGRESS.md)
- How to try it: [TESTING.md](TESTING.md)

## Start on your own computer

You need [Node.js](https://nodejs.org) 22 or newer. Nothing else, and no real accounts or keys.

```bash
npm install
```

```bash
npm run setup
```

```bash
npm run local
```

The first start downloads MongoDB (about 100 MB) and fills in demo data. Then open:

| What | Address |
|---|---|
| The app | http://localhost:5173 |
| The guest menu | http://localhost:5173/m/demo-ahvanam |
| The inbox where sign-in codes arrive | http://localhost:8025 |

Sign in as `admin@demo.test`, `cashier@demo.test` or `waiter@demo.test`. Press `Ctrl+C` to stop. Your data stays in `backend/.data`. Delete that folder to start again with fresh demo data.

`npm run setup` writes `backend/.env` with new random secrets. Git ignores that file.

### With Docker instead

```bash
docker compose up -d --wait
```

```bash
npm run seed:demo
```

```bash
npm run dev
```

The addresses are the same. This way has **not been tested yet**, because Docker was not installed on the computer used for the build.

### To try it on a phone

Phones on your Wi-Fi cannot reach `localhost`. Until there is a staging server, use your browser's phone view: in Chrome, View > Developer > Developer Tools, then the phone icon.

## Commands

| Command | What it does |
|---|---|
| `npm run local` | Everything, with demo data. `npm run local -w backend -- --empty` skips the demo data |
| `npm run check` | Types, lint, format, tests and build |
| `npm test` | All tests except the browser ones |
| `npm run e2e` | The full flow in Chrome, then a picture of every screen in `docs/screens`. Stop `npm run local` first |
| `npm run migrate:order-type -w backend` | Marks old orders and bills as dine-in. Without `--apply` it only counts them and changes nothing |
| `npm run provision -w backend` | Makes a real business, outlet and first admin. Run it without options to see what it needs |
| `npm run import-menu -w backend` | Loads a menu file from the command line |
| `npm run auth-unblock -w backend` | Clears the sign-in limits for one email |

## Settings

Every setting is explained in [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example), with where to get the real value. If one is missing, the server stops and names it. In production it also refuses placeholders.

## How it is built

React and Vite in `frontend/`, Express and MongoDB in `backend/`, and rules used by both in `shared/`. API description: http://localhost:4000/api/v1/openapi.json. Notes for developers: [AGENTS.md](AGENTS.md).

The older files (`index.html`, `assets/`, `design_screens/` and the page folders) are the design prototype. They are kept for reference and are not part of the app.
