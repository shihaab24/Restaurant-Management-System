import { createServer } from 'node:http';
import PostalMime from 'postal-mime';
import { SMTPServer } from 'smtp-server';

interface Message {
  ID: string;
  Created: string;
  Subject: string;
  To: { Address: string }[];
  Text: string;
  HTML: string;
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * A small stand-in for Mailpit, for computers without Docker. Same ports and the same two addresses that the
 * tests use. Messages live in memory and only this computer can reach them.
 */
export async function startDevMail(smtpPort = 1025, webPort = 8025): Promise<() => void> {
  const box: Message[] = [];
  const smtp = new SMTPServer({
    authOptional: true,
    disabledCommands: ['AUTH', 'STARTTLS'],
    logger: false,
    onData(stream, session, done) {
      const chunks: Buffer[] = [];
      stream.on('data', (c: Buffer) => chunks.push(c));
      stream.on('end', () => {
        PostalMime.parse(Buffer.concat(chunks)).then((m) => {
          box.unshift({
            ID: String(Date.now()) + String(box.length),
            Created: new Date().toISOString(),
            Subject: m.subject ?? '',
            To: session.envelope.rcptTo.map((r) => ({ Address: r.address })),
            Text: m.text ?? '',
            HTML: m.html ?? '',
          });
          box.length = Math.min(box.length, 300);
          done();
        }, done);
      });
    },
  });
  const web = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0]!;
    const json = (v: unknown, status = 200) =>
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(v));
    if (req.method === 'POST' && path === '/v3/smtp/email') {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
            to?: { email?: string }[];
            subject?: string;
            htmlContent?: string;
            textContent?: string;
          };
          box.unshift({
            ID: String(Date.now()) + String(box.length),
            Created: new Date().toISOString(),
            Subject: body.subject ?? '',
            To: (body.to ?? []).map((r) => ({ Address: r.email ?? '' })),
            Text: body.textContent ?? '',
            HTML: body.htmlContent ?? '',
          });
          box.length = Math.min(box.length, 300);
          json({ messageId: box[0]!.ID }, 201);
        } catch {
          json({ code: 'invalid_parameter', message: 'Invalid JSON payload' }, 400);
        }
      });
      return;
    }
    if (path === '/api/v1/messages') return json({ messages: box.map(({ Text: _t, HTML: _h, ...m }) => m) });
    const id = /^\/(?:api\/v1\/message\/)?(\d+)$/.exec(path)?.[1];
    const m = box.find((x) => x.ID === id);
    if (path.startsWith('/api/') && m) return json(m);
    res.setHeader('content-type', 'text/html; charset=utf-8');
    const rows = box.map(
      (x) =>
        `<a href="/${x.ID}"${x.ID === id ? ' class="on"' : ''}><b>${esc(x.Subject)}</b><span>${esc(x.To.map((t) => t.Address).join(', '))}</span><small>${new Date(x.Created).toLocaleTimeString('en-IN')}</small></a>`,
    );
    const open = m ?? box[0];
    res.end(
      `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Local inbox</title><style>*{box-sizing:border-box}body{margin:0;font:15px/22px system-ui;color:#14262A;background:#EAF1F0;display:grid;grid-template-columns:minmax(260px,360px) 1fr;min-height:100vh}nav{background:#fff;border-right:1px solid #CFDEDC;overflow:auto;max-height:100vh}h1{font-size:18px;margin:0;padding:18px;color:#0C3C45}a{display:grid;padding:12px 18px;border-top:1px solid #E1EBE9;color:inherit;text-decoration:none}a:hover,.on{background:#E4F0EF}span,small{color:#4B6165}iframe{border:0;width:100%;height:100vh}@media(max-width:700px){body{display:block}nav{max-height:40vh}iframe{height:60vh}}</style><nav><h1>Local inbox</h1>${rows.join('') || '<a>No email yet. This page refreshes itself.</a>'}</nav>${open ? `<iframe title="Email" sandbox srcdoc="${esc(open.HTML || open.Text)}"></iframe>` : '<p></p>'}${m ? '' : '<script>setTimeout(()=>location.reload(),3000)</script>'}</html>`,
    );
  });
  await Promise.all([
    new Promise<void>((ok, bad) => smtp.listen(smtpPort, '127.0.0.1', ok).on('error', bad)),
    new Promise<void>((ok, bad) => web.listen(webPort, '127.0.0.1', ok).on('error', bad)),
  ]);
  return () => {
    smtp.close();
    web.close();
  };
}
