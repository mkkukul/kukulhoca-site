export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg className="logo-mark" width={compact ? 32 : 40} height={compact ? 32 : 40} viewBox="0 0 64 64" aria-hidden>
        <rect x="2" y="2" width="60" height="60" rx="16" fill="#0d141c" stroke="#3ee0b2" strokeWidth="2" />
        <path d="M18 40c0-9 6-16 14-16 5 0 8 2 10 5" fill="none" stroke="#3ee0b2" strokeWidth="4" strokeLinecap="round" />
        <path d="M32 24v22" stroke="#7aa2ff" strokeWidth="4" strokeLinecap="round" />
        <path d="M26 46h12" stroke="#7aa2ff" strokeWidth="4" strokeLinecap="round" />
        <circle cx="44" cy="20" r="3" fill="#f4f7fb" />
      </svg>
      <div className="leading-none">
        <div className={`${compact ? "text-lg" : "text-2xl"} font-semibold tracking-tight`}>
          <span className="text-[#3ee0b2]">6</span>
          <span className="text-[#7aa2ff]">1</span>
          <span>lge</span>
        </div>
        {!compact && <div className="mt-1 text-[11px] tracking-[0.18em] text-[#9aa8b8]">CANLI DERS</div>}
      </div>
    </div>
  );
}
