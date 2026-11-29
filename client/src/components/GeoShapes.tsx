export function GeoLogoMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#1A1917" />
      <circle cx="11.5" cy="12.5" r="4.5" fill="#F5B700" />
      <polygon points="15,24 24.5,24 19.75,14.5" fill="#F05A3E" />
      <circle cx="10.5" cy="22" r="2.5" fill="#2554E8" />
    </svg>
  );
}

export function BackgroundGeoLayer() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Top-left: outlined warm yellow circle */}
      <svg
        width="140"
        height="140"
        viewBox="0 0 140 140"
        fill="none"
        className="absolute -left-10 top-20 opacity-50"
      >
        <circle cx="70" cy="70" r="54" stroke="#F5B700" strokeWidth="2.5" />
      </svg>

      {/* Top-right: soft coral triangle + small dot */}
      <svg
        width="130"
        height="130"
        viewBox="0 0 130 130"
        fill="none"
        className="absolute right-[5%] top-24 rotate-12 opacity-35"
      >
        <polygon points="65,16 112,98 18,98" fill="#F05A3E" fillOpacity="0.22" stroke="#F05A3E" strokeWidth="2" />
        <circle cx="105" cy="28" r="6" fill="#2554E8" fillOpacity="0.45" />
      </svg>

      {/* Mid-left: subtle cobalt quarter arc */}
      <svg
        width="110"
        height="110"
        viewBox="0 0 110 110"
        fill="none"
        className="hidden absolute left-[3%] top-[46%] opacity-30 lg:block"
      >
        <path d="M10 95C10 48.0558 48.0558 10 95 10V95H10Z" fill="#2554E8" fillOpacity="0.16" />
        <circle cx="24" cy="24" r="5" fill="#F5B700" fillOpacity="0.7" />
      </svg>

      {/* Mid-right: soft mint ring */}
      <svg
        width="150"
        height="150"
        viewBox="0 0 150 150"
        fill="none"
        className="absolute -right-12 top-[52%] opacity-35"
      >
        <circle cx="75" cy="75" r="56" fill="#12946B" fillOpacity="0.12" />
        <circle cx="45" cy="45" r="22" stroke="#12946B" strokeWidth="2" strokeOpacity="0.4" />
      </svg>

      {/* Bottom-left: crisp tilted triangle outline */}
      <svg
        width="100"
        height="100"
        viewBox="0 0 100 100"
        fill="none"
        className="absolute bottom-24 left-[6%] -rotate-12 opacity-30"
      >
        <polygon points="50,14 86,78 14,78" stroke="#1A1917" strokeWidth="2" />
        <circle cx="76" cy="26" r="5" fill="#F05A3E" fillOpacity="0.6" />
      </svg>

      {/* Bottom-right: soft yellow circle + cobalt square */}
      <svg
        width="120"
        height="120"
        viewBox="0 0 120 120"
        fill="none"
        className="hidden absolute bottom-16 right-[7%] opacity-35 md:block"
      >
        <circle cx="72" cy="68" r="34" fill="#F5B700" fillOpacity="0.22" />
        <rect
          x="22"
          y="24"
          width="26"
          height="26"
          rx="6"
          transform="rotate(-15 22 24)"
          stroke="#2554E8"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

export function EmptyGeoIllustration() {
  return (
    <svg width="64" height="48" viewBox="0 0 64 48" fill="none" aria-hidden="true">
      <circle cx="22" cy="26" r="14" fill="#F5B700" fillOpacity="0.75" />
      <polygon points="42,10 56,38 28,38" stroke="#1A1917" strokeWidth="2" fill="#2554E8" fillOpacity="0.2" />
    </svg>
  );
}
