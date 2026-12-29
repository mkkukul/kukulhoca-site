export function Logo({ compact = false }: { compact?: boolean }) {
  const size = compact ? 32 : 44;
  return (
    <div className="brand">
      <img className="logo-mark" src="/icon-192.png" width={size} height={size} alt="" />
      <div className="brand-text">
        <div className={compact ? "brand-name compact" : "brand-name"}>b1lge</div>
        {!compact && <div className="brand-sub">Canlı ders</div>}
      </div>
    </div>
  );
}
