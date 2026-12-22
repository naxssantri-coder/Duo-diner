# DUO DINER — Railway Deployment Guide

This repository is ready to deploy to **Railway** as a single-instance Node.js 22+ web service serving the React frontend (`dist/`), REST API (`/api/*`), and Socket.IO multiplayer server (`server.ts`) from one process.

> **Important:** Keep **Replicas = 1**. Active multiplayer rooms and the 20 Hz simulation state live in server memory.

---

## 1. Create the Railway Service

1. Push this repository to GitHub.
2. In Railway, click **New Project → Deploy from GitHub Repo** and select this repository.
3. Railway reads `railway.json` automatically:
   - **Build Command:** `bun install --frozen-lockfile && bun run build`
   - **Start Command:** `npm start` (runs `NODE_ENV=production node server.ts`)
   - **Healthcheck Path:** `/api/health`
   - **Replicas:** `1`
   - **Restart Policy:** `ON_FAILURE` (max 5 retries)
4. Verify the Node version is **22.18+ (Node 22 LTS)** (declared in `package.json` → `engines.node`).

---

## 2. Attach a Persistent Volume (Required for Saved Progress)

1. In your Railway service, open **Architecture / Volumes → Add Volume**.
2. Set the **Mount Path** to:
   ```
   /data
   ```
3. The server will automatically store restaurant coins, upgrades, lifetime stats, and best scores at:
   ```
   /data/progress.json
   ```
4. If a legacy `./data/progress.json` exists in the workspace when `/data/progress.json` does not yet exist, the server migrates it **once** without deleting or overwriting existing saved data.

---

## 3. Environment Variables

Set these variables in your Railway service **Variables** tab:

| Variable | Value | Required | Notes |
| --- | --- | --- | --- |
| `DATA_DIR` | `/data` | **Yes** | Points to the mounted Railway Volume (`/data/progress.json`). |
| `NODE_ENV` | `production` | **Yes** | Enables production static serving of `dist/` and strict CORS. |
| `PORT` | *(auto-set by Railway)* | Auto | `server.ts` reads `process.env.PORT` and binds `0.0.0.0`. |
| `APP_URL` | `https://<your-service>.up.railway.app` | Recommended | Added to the REST & Socket.IO CORS allowlist (`RAILWAY_PUBLIC_DOMAIN` is also picked up automatically). |
| `ALLOWED_ORIGINS` | `""` | Optional | Comma-separated extra origins if you attach a custom domain. |

> Do **not** set `VITE_SERVER_URL` on the Railway web service—the hosted web frontend uses same-origin requests automatically.

---

## 4. Generate a Public HTTPS Domain & Verify

1. In Railway **Settings → Networking → Generate Domain** to get your public `https://<your-service>.up.railway.app` address.
2. Confirm `/api/health` responds with HTTP `200` and JSON:
   ```json
   {
     "ok": true,
     "status": "healthy",
     "mode": "production",
     "uptimeSec": 12,
     "activeRooms": 0,
     "connectedPlayers": 0,
     "storage": {
       "mode": "volume",
       "writable": true,
       "hasProgressFile": false
     }
   }
   ```
   - `storage.mode` should be `"volume"`.
   - `storage.writable` should be `true`.

---

## 5. Connect the Android APK (`VITE_SERVER_URL`)

Once Railway is live and `/api/health` passes:

1. In GitHub **Settings → Secrets and variables → Actions → Variables**, set:
   - **Name:** `VITE_SERVER_URL`
   - **Value:** `https://<your-service>.up.railway.app` *(exact HTTPS origin only—no trailing slash, no path, no credentials)*
2. In `src/game/api.ts`, both REST (`fetch`) and Socket.IO (`src/game/network.ts`) normalize and use `VITE_SERVER_URL`.
3. `server.ts` already allows Capacitor Android WebView origins (`https://localhost` and `capacitor://localhost`) for both REST and Socket.IO.
4. You can then run the **Android APK Build** GitHub Actions workflow described in `ANDROID_BUILD.md`.
