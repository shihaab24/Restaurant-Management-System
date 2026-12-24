
import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';
import { google } from 'googleapis';
import { isPlaceholder } from '../src/config/env.js';

// Load backend/.env when running from the project root.
dotenv.config({
  path: resolve(process.cwd(), 'backend/.env'),
});

const SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const DEFAULT_REDIRECT = 'http://localhost:3000/oauth2callback';

function readConfig() {
  const clientId = process.env.GMAIL_CLIENT_ID?.trim() ?? '';
  const clientSecret = process.env.GMAIL_CLIENT_SECRET?.trim() ?? '';
  const redirectUri =
    process.env.GMAIL_REDIRECT_URI?.trim() || DEFAULT_REDIRECT;

  if (isPlaceholder(clientId) || isPlaceholder(clientSecret)) {
    throw new Error(
      'GMAIL_CLIENT_ID or GMAIL_CLIENT_SECRET is missing or still a placeholder in backend/.env.',
    );
  }

  const url = new URL(redirectUri);

  if (
    url.protocol !== 'http:' ||
    !['localhost', '127.0.0.1'].includes(url.hostname)
  ) {
    throw new Error(
      `GMAIL_REDIRECT_URI must use localhost or 127.0.0.1. Current value: ${url.origin}`,
    );
  }

  const port = Number(url.port || 80);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid redirect port: ${redirectUri}`);
  }

  return {
    clientId,
    clientSecret,
    redirectUri,
    port,
    pathname: url.pathname || '/oauth2callback',
  };
}

function openBrowser(target: string): void {
  let command: string;
  let args: string[];

  if (process.platform === 'win32') {
    // Avoid cmd.exe: ampersands in OAuth URLs can be treated as
    // command separators, truncating the URL and dropping parameters.
    command = 'rundll32.exe';
    args = ['url.dll,FileProtocolHandler', target];
  } else if (process.platform === 'darwin') {
    command = 'open';
    args = [target];
  } else {
    command = 'xdg-open';
    args = [target];
  }

  const child = spawn(command, args, {
    stdio: 'ignore',
    detached: true,
  });

  child.on('error', (error) => {
    console.error('Could not open browser automatically:', error.message);
    console.log('Copy and open this URL manually:\n', target);
  });

  child.unref();
}

function sendHtml(
  res: ServerResponse,
  status: number,
  heading: string,
  body: string,
): void {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });

  res.end(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Gmail OAuth Setup</title></head>
<body style="font:16px/1.5 system-ui;max-width:560px;margin:60px auto;padding:0 20px;color:#14262A">
<h1>${heading}</h1>
<p>${body}</p>
</body>
</html>`);
}

async function main(): Promise<void> {
  const cfg = readConfig();
  const state = randomBytes(16).toString('hex');

  const oauth2 = new google.auth.OAuth2(
    cfg.clientId,
    cfg.clientSecret,
    cfg.redirectUri,
  );

  // Construct the Google OAuth URL explicitly.
  const params = new URLSearchParams();

  params.set('client_id', cfg.clientId);
  params.set('redirect_uri', cfg.redirectUri);
  params.set('response_type', 'code');
  params.set('scope', SCOPE);
  params.set('access_type', 'offline');
  params.set('prompt', 'consent');
  params.set('state', state);

  const authUrl =
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;

  // Verify the generated URL before opening the browser.
  const parsedAuthUrl = new URL(authUrl);

  if (
    parsedAuthUrl.searchParams.get('response_type') !== 'code' ||
    !parsedAuthUrl.searchParams.get('client_id') ||
    !parsedAuthUrl.searchParams.get('redirect_uri')
  ) {
    throw new Error('Generated OAuth URL is missing required parameters.');
  }

  console.log('\nOAuth URL generated successfully.');
  console.log('response_type:', parsedAuthUrl.searchParams.get('response_type'));
  console.log('redirect_uri:', parsedAuthUrl.searchParams.get('redirect_uri'));
  console.log('\nOpening Google authorization...\n');

  await new Promise<void>((resolvePromise, reject) => {
    let completed = false;

    const server = createServer((req, res) => {
      const incoming = new URL(req.url ?? '/', cfg.redirectUri);

      if (incoming.pathname !== cfg.pathname) {
        sendHtml(res, 404, 'Not found', 'Invalid callback path.');
        return;
      }

      const error = incoming.searchParams.get('error');
      const code = incoming.searchParams.get('code');
      const returnedState = incoming.searchParams.get('state');

      if (error) {
        sendHtml(
          res,
          400,
          'Authorization failed',
          'Google did not approve access. Check your terminal.',
        );

        completed = true;
        server.close(() =>
          reject(new Error(`Google authorization failed: ${error}`)),
        );
        return;
      }

      if (!code || returnedState !== state) {
        sendHtml(
          res,
          400,
          'Invalid callback',
          'Missing authorization code or state mismatch.',
        );

        completed = true;
        server.close(() =>
          reject(new Error('Invalid OAuth callback or state mismatch.')),
        );
        return;
      }

      void oauth2
        .getToken(code)
        .then(({ tokens }) => {
          if (!tokens.refresh_token) {
            sendHtml(
              res,
              400,
              'Refresh token missing',
              'Google did not return a refresh token. Check your terminal.',
            );

            completed = true;
            server.close(() =>
              reject(
                new Error(
                  'No refresh token returned. Revoke this app at https://myaccount.google.com/permissions and run the script again.',
                ),
              ),
            );
            return;
          }

          sendHtml(
            res,
            200,
            'Authorization successful!',
            'You can close this browser tab and return to your terminal.',
          );

          console.log('\n========================================');
          console.log('GMAIL OAUTH AUTHORIZATION SUCCESSFUL');
          console.log('========================================\n');
          console.log('Add this variable to backend/.env and Render:\n');
          console.log(`GMAIL_REFRESH_TOKEN=${tokens.refresh_token}`);
          console.log('\nKeep this token private. Never commit it to GitHub.\n');

          completed = true;
          server.close(() => resolvePromise());
        })
        .catch((err: unknown) => {
          sendHtml(
            res,
            500,
            'Token exchange failed',
            'Check the terminal for the error.',
          );

          completed = true;
          server.close(() =>
            reject(
              new Error(
                `Token exchange failed: ${
                  err instanceof Error ? err.message : 'Unknown error'
                }`,
              ),
            ),
          );
        });
    });

    server.on('error', (err) => {
      if (!completed) reject(err);
    });

    server.listen(cfg.port, '127.0.0.1', () => {
      console.log(`Local callback server: ${cfg.redirectUri}`);
      console.log('Opening authorization URL...');
      openBrowser(authUrl);

      console.log(
        '\nIf the browser does not open, copy the complete URL below:\n',
      );
      console.log(authUrl);
      console.log('\nWaiting for Google authorization...');
    });
  });
}

main().catch((err: unknown) => {
  console.error('\nERROR:', err instanceof Error ? err.message : err);
  process.exit(1);
});
