export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
        <rect x="0.5" y="0.5" width="25" height="25" fill="#174a32" stroke="#3f9166" />
        <line x1="13" y1="0.5" x2="13" y2="25.5" stroke="#6fb38d" strokeWidth="1" />
        <circle cx="13" cy="13" r="5" fill="none" stroke="#6fb38d" strokeWidth="1" />
        <rect x="0.5" y="8" width="4" height="10" fill="none" stroke="#6fb38d" strokeWidth="1" />
      </svg>
      {!compact && (
        <span className="text-[0.82rem] font-bold tracking-[0.22em] text-chalk">
          THE <span className="text-pitch-300">TOUCHLINE</span>
        </span>
      )}
    </div>
  );
}
