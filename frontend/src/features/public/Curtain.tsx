import { ForkKnife } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { load, save } from '../../lib/storage';

const Half = ({ side }: { side: 'l' | 'r' }) => (
  <svg className={`half ${side}`} viewBox="0 0 320 844" preserveAspectRatio="none">
    {Array.from({ length: 8 }, (_, i) => (
      <rect key={i} x={i * 40} width="41" height="844" fill="url(#curtain-fold)" />
    ))}
    <rect className="trim" x={side === 'l' ? 312 : 0} width="8" height="844" />
    <rect className="trim" y="812" width="320" height="10" />
  </svg>
);

/** A short cinema curtain, once per visit. A tap skips it, and it never shows when motion is off. */
export function Curtain({ name, skip }: { name: string; skip: string }) {
  const [up, setUp] = useState(
    () =>
      !load<boolean>('curtain', true) &&
      document.documentElement.dataset.motion !== 'off' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [fast, setFast] = useState(false);
  useEffect(() => {
    if (!up) return;
    save('curtain', true, true);
    // The page below must show even when the browser drops the animation.
    const t = setTimeout(() => setUp(false), fast ? 450 : 3400);
    return () => clearTimeout(t);
  }, [up, fast]);
  if (!up) return null;
  return (
    <button
      type="button"
      className={`curtain${fast ? ' fast' : ''}`}
      aria-label={skip}
      onClick={() => setFast(true)}
      onAnimationEnd={(e) => e.animationName === 'curtain-gone' && setUp(false)}
    >
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <linearGradient id="curtain-fold">
          <stop className="f1" />
          <stop className="f2" offset=".3" />
          <stop className="f3" offset=".55" />
          <stop className="f4" offset="1" />
        </linearGradient>
      </svg>
      <Half side="l" />
      <Half side="r" />
      <svg className="swag" viewBox="0 0 390 106" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0H390V62C364 96 338 96 312 62 286 96 260 96 234 62 208 96 182 96 156 62 130 96 104 96 78 62 52 96 26 96 0 62Z" />
        <path
          className="edge"
          d="M0 62C26 96 52 96 78 62 104 96 130 96 156 62 182 96 208 96 234 62 260 96 286 96 312 62 338 96 364 96 390 62"
        />
      </svg>
      <span className="med">
        <ForkKnife size={42} weight="duotone" aria-hidden />
        <b>{name}</b>
      </span>
    </button>
  );
}
