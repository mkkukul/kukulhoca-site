export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <svg className="logo-mark" width={compact ? 32 : 42} height={compact ? 32 : 42} viewBox="0 0 64 64" aria-hidden>
        <rect x="2" y="2" width="60" height="60" rx="16" fill="#1A365D" />
        <path d="M18 40c0-9 6-16 14-16 5 0 8 2 10 5" fill="none" stroke="#7dcea0" strokeWidth="4" strokeLinecap="round" />
        <path d="M32 24v22" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
        <path d="M26 46h12" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
        <circle cx="44" cy="20" r="3.2" fill="#F59E0B" />
      </svg>
      <div className="brand-text">
        <div className={compact ? "brand-name compact" : "brand-name"}>
          61lge
        </div>
        {!compact && <div className="brand-sub">Canlı ders</div>}
      </div>
    </div>
  );
}
