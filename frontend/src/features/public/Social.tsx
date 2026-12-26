import { useId, type ReactNode } from 'react';
import type { PublicMenu } from '@ahvanam/shared';
import type { MenuWords } from './words';

const Google = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path
      className="g1"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      className="g2"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      className="g3"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24s.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      className="g4"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);
function Instagram() {
  const id = useId();
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="0.28" cy="1.05" r="1.15">
          <stop className="i1" offset="0" />
          <stop className="i2" offset="0.35" />
          <stop className="i3" offset="0.62" />
          <stop className="i4" offset="1" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="13" fill={`url(#${id})`} />
      <g fill="none" stroke="#fff" strokeWidth="3.4">
        <rect x="9.5" y="9.5" width="29" height="29" rx="8.5" />
        <circle cx="24" cy="24" r="6.8" />
      </g>
      <circle cx="32.4" cy="15.6" r="2" fill="#fff" />
    </svg>
  );
}
const Facebook = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <circle className="f1" cx="24" cy="24" r="24" />
    <path
      fill="#fff"
      d="M33.3 30.9 34.4 24h-6.7v-4.5c0-1.9.9-3.7 3.9-3.7h3V9.9s-2.7-.5-5.4-.5c-5.5 0-9 3.3-9 9.3V24h-6v6.9h6v16.8a24.3 24.3 0 0 0 7.5 0V30.9z"
    />
  </svg>
);

/** The Google review and the restaurant's own pages, side by side. Shows only the links that were filled in. */
export function Social({ outlet, w }: { outlet: PublicMenu['outlet']; w: MenuWords }) {
  const links: [url: string, label: string, words: string[], mark: ReactNode][] = [
    [outlet.reviewUrl, w.review, w.google, <Google key="g" />],
    [outlet.instagramUrl, w.instagram, w.insta, <Instagram key="i" />],
    [outlet.facebookUrl, w.facebook, w.fb, <Facebook key="f" />],
  ];
  const shown = links.filter(([url]) => url);
  if (!shown.length) return null;
  return (
    <div className="social" role="group" aria-label={w.enjoyed}>
      <div className="social-in">
        <p>
          <b>{w.enjoyed}</b>
          <span>{w.enjoyedSub}</span>
        </p>
        <ul>
          {shown.map(([url, label, [name, act], mark]) => (
            <li key={label}>
              <a href={url} aria-label={label} target="_blank" rel="noopener noreferrer">
                <i>{mark}</i>
                <b>{name}</b>
                <small>{act}</small>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
