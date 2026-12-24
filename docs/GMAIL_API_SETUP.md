# Gmail API OAuth Setup Guide

This project sends OTP and transactional emails through the **Google Gmail API** (`https://gmail.googleapis.com/gmail/v1/users/me/messages/send`) using OAuth 2.0 and the minimal `https://www.googleapis.com/auth/gmail.send` scope (not SMTP).

## 1. Google Cloud Console Setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Go to **APIs & Services → Library**, search for **Gmail API**, and click **Enable**.
3. Go to **APIs & Services → OAuth consent screen**:
   - Choose **External** (for a regular `@gmail.com` account).
   - Fill in app name (e.g. `Ahwanam Restaurant`), user support email, and developer contact email.
   - Under **Scopes**, add `https://www.googleapis.com/auth/gmail.send`.
   - Under **Test users**, add the Gmail address that will send emails (e.g. `adminahvanam@gmail.com`).
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Name: `Ahwanam Gmail Sender`.
   - **Authorized redirect URIs**: add `http://localhost:3000/oauth2callback` (must match `GMAIL_REDIRECT_URI` exactly).
   - Click **Create** and copy the **Client ID** and **Client Secret**.

> **Important:** While your OAuth consent screen stays in **Testing** mode, Google expires refresh tokens after **7 days**. Before long-term production use, publish the consent screen to **In production** (you may see an unverified-app warning only when you authorize your own account once).

## 2. Generate `GMAIL_REFRESH_TOKEN` Locally (One-Time)

1. Put your Client ID, Client Secret, and redirect URI in `backend/.env` (git-ignored):

   ```env
   GMAIL_CLIENT_ID=your-google-oauth-client-id
   GMAIL_CLIENT_SECRET=your-google-oauth-client-secret
   GMAIL_REDIRECT_URI=http://localhost:3000/oauth2callback
   GMAIL_SENDER_EMAIL=your-gmail-address@gmail.com
   GMAIL_SENDER_NAME="Ahwanam Restaurant"
   ```

2. From `backend/`, run:

   ```powershell
   node --env-file=.env ../node_modules/tsx/dist/cli.mjs scripts/gmail-auth.ts
   ```

   *(On macOS/Linux you can also run `npm run gmail:auth -w backend` from the repo root.)*

3. Sign in with the sender Gmail account in your browser and approve the **Send email on your behalf** permission.
4. Copy the printed `GMAIL_REFRESH_TOKEN` from your terminal into `backend/.env` and your **Render** backend environment variables. The script never writes tokens to any file and never displays the token in the browser.

## 3. Configure Environment Variables

### Render (Backend secrets — NEVER commit)
- `GMAIL_CLIENT_ID`
- `GMAIL_CLIENT_SECRET`
- `GMAIL_REDIRECT_URI` (`http://localhost:3000/oauth2callback`)
- `GMAIL_REFRESH_TOKEN`
- `GMAIL_SENDER_EMAIL`
- `GMAIL_SENDER_NAME` (`Ahwanam Restaurant`)

### Vercel (Frontend — public only)
- `VITE_API_URL` (e.g. `https://your-backend.onrender.com`, or empty for same-origin)
- Never put any `GMAIL_*` variable in Vercel or any `VITE_*` variable.

## 4. Troubleshooting

- **`invalid_grant` / expired refresh token:** Usually means the OAuth consent screen is still in **Testing** mode (7-day expiry) or the token was revoked. Re-run `gmail-auth.ts` and update `GMAIL_REFRESH_TOKEN` in Render.
- **No `refresh_token` returned:** Revoke the app at [Google Account Permissions](https://myaccount.google.com/permissions) and re-run `gmail-auth.ts`.
- **`redirect_uri_mismatch`:** Verify `GMAIL_REDIRECT_URI` matches the Authorized Redirect URI in Google Cloud Console character-for-character (including port and `/oauth2callback`).
