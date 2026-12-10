import { useState } from 'react';
import { initials } from '../lib/format';

export function AppIcon({ name, url, size = 56 }: { name: string; url: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size, borderRadius: size * 0.26 };
  if (url && !broken) {
    return (
      <img
        className="app-icon"
        src={url}
        alt=""
        width={size}
        height={size}
        style={style}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <div className="app-icon app-icon--fallback" style={{ ...style, fontSize: size * 0.36 }} aria-hidden>
      {initials(name)}
    </div>
  );
}
