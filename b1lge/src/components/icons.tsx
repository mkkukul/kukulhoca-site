export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "mic":
      return (
        <svg {...common}>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      );
    case "micOff":
      return (
        <svg {...common}>
          <path d="M9 9v2a3 3 0 0 0 5.1 2.1M15 9V6a3 3 0 0 0-5.1-2.1" />
          <path d="M5 11a7 7 0 0 0 11.2 5.6M12 18v3M4 4l16 16" />
        </svg>
      );
    case "video":
      return (
        <svg {...common}>
          <rect x="3" y="6" width="13" height="12" rx="2" />
          <path d="M16 10l5-3v10l-5-3" />
        </svg>
      );
    case "videoOff":
      return (
        <svg {...common}>
          <path d="M3 6h10v12H5a2 2 0 0 1-2-2V6zM16 10l5-3v10l-5-3M4 4l16 16" />
        </svg>
      );
    case "people":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3" />
          <path d="M3 19a6 6 0 0 1 12 0M16 8a3 3 0 1 1 0 6M21 19a5 5 0 0 0-4-4.9" />
        </svg>
      );
    case "chat":
      return (
        <svg {...common}>
          <path d="M4 5h16v11H8l-4 4V5z" />
        </svg>
      );
    case "react":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />
        </svg>
      );
    case "share":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="13" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </svg>
      );
    case "board":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="14" rx="2" />
          <path d="M7 20h10M8 9h8M8 13h5" />
        </svg>
      );
    case "quiz":
      return (
        <svg {...common}>
          <path d="M5 4h14v16H5z" />
          <path d="M8 9h8M8 13h5" />
        </svg>
      );
    case "more":
      return (
        <svg {...common}>
          <circle cx="6" cy="12" r="1.4" fill="currentColor" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" />
          <circle cx="18" cy="12" r="1.4" fill="currentColor" />
        </svg>
      );
    case "end":
    case "leave":
      return (
        <svg {...common}>
          <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" />
          <path d="M14 8l4 4-4 4M10 12h8" />
          <circle cx="8.2" cy="9" r="1.3" />
          <path d="M8.2 10.6v3.2l-1.4 2.2M8.2 13.2l1.6 2.4" />
        </svg>
      );
    case "pen":
      return (
        <svg {...common}>
          <path d="M4 20l1.2-4.2L16.4 4.6a1.8 1.8 0 0 1 2.6 0l.4.4a1.8 1.8 0 0 1 0 2.6L8.2 18.8 4 20z" />
          <path d="M14.6 6.4l3 3" />
          <path d="M5.2 15.8l3 3" />
        </svg>
      );
    case "highlight":
      return (
        <svg {...common}>
          <path d="M3 20.5h18" stroke="#ED6720" strokeWidth="3.6" />
          <path d="M5 15.2h6.2l6.4-6.4 2.6 2.6-6.4 6.4H8.2L5 15.2z" fill="#ffe08a" />
          <path d="M15.4 6.6l2.8-2.8 2.4 2.4-2.8 2.8" />
        </svg>
      );
    case "eraser":
      return (
        <svg {...common}>
          <rect x="3" y="8" width="18" height="9" rx="2" fill="#f4c7b8" />
          <path d="M9 8v9" />
          <path d="M4 20h16" />
        </svg>
      );
    case "shapes":
      return (
        <svg {...common}>
          <rect x="3.5" y="8" width="9" height="9" rx="1.5" />
          <circle cx="16" cy="10" r="4.2" />
        </svg>
      );
    case "clear":
      return (
        <svg {...common}>
          <path d="M5 7h14M9 7V5h6v2M8 7l1 13h6l1-13" />
          <path d="M10 11v5M14 11v5" />
        </svg>
      );
    case "text":
      return (
        <svg {...common}>
          <path d="M5 6h14M12 6v13M8 19h8" />
        </svg>
      );
    case "laser":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
        </svg>
      );
    case "line":
      return (
        <svg {...common}>
          <path d="M5 19L19 5" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...common}>
          <path d="M5 19L19 5M11 5h8v8" />
        </svg>
      );
    case "rect":
      return (
        <svg {...common}>
          <rect x="5" y="6" width="14" height="12" rx="1" />
        </svg>
      );
    case "ellipse":
      return (
        <svg {...common}>
          <ellipse cx="12" cy="12" rx="8" ry="6" />
        </svg>
      );
    case "undo":
      return (
        <svg {...common}>
          <path d="M8 7 4 11l4 4" />
          <path d="M5 11h8a5 5 0 1 1 0 10h-2" />
        </svg>
      );
    case "redo":
      return (
        <svg {...common}>
          <path d="M16 7l4 4-4 4" />
          <path d="M19 11h-8a5 5 0 1 0 0 10h2" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      );
    case "view":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="8" height="7" rx="1" />
          <rect x="13" y="4" width="8" height="7" rx="1" />
          <rect x="3" y="13" width="8" height="7" rx="1" />
          <rect x="13" y="13" width="8" height="7" rx="1" />
        </svg>
      );
    case "invite":
      return (
        <svg {...common}>
          <path d="M4 7h16v10H4z" />
          <path d="M4 7l8 6 8-6" />
        </svg>
      );
    case "noise":
      return (
        <svg {...common}>
          <path d="M4 12h3l3-5v10l-3-5H4z" />
          <path d="M15 9a4 4 0 0 1 0 6M18 7a7 7 0 0 1 0 10" />
        </svg>
      );
    case "blur":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7" />
          <path d="M8 12h8M12 8v8" />
        </svg>
      );
    case "captions":
      return (
        <svg {...common}>
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <path d="M7 12h4M13 12h4" />
        </svg>
      );
    case "ruler":
      return (
        <svg {...common}>
          <path d="M4 16 16 4l4 4L8 20z" />
          <path d="M8 12l2 2M11 9l2 2M14 6l2 2" />
        </svg>
      );
    case "stamp":
      return (
        <svg {...common}>
          <path d="M9 4h6v5l2 3H7l2-3V4z" />
          <path d="M6 16h12v3H6z" />
        </svg>
      );
    case "freeze":
      return (
        <svg {...common}>
          <path d="M12 3v18M5 7l14 10M19 7 5 17" />
        </svg>
      );
    case "unlock":
      return (
        <svg {...common}>
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 7.5-1.5" />
        </svg>
      );
    case "lock":
      return (
        <svg {...common}>
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
      );
    case "copy":
      return (
        <svg {...common}>
          <rect x="8" y="8" width="11" height="11" rx="2" />
          <path d="M5 15V5h10" />
        </svg>
      );
    case "chevron":
      return (
        <svg {...common}>
          <path d="M6 14l6-6 6 6" />
        </svg>
      );
    case "speaker":
      return (
        <svg {...common}>
          <path d="M4 10v4h3l4 3V7L7 10H4z" />
          <path d="M16 9a4 4 0 0 1 0 6M18.5 7a7 7 0 0 1 0 10" />
        </svg>
      );
    case "hand":
      return (
        <svg {...common}>
          <path d="M8 11V6a1.5 1.5 0 0 1 3 0v5M11 10V5a1.5 1.5 0 0 1 3 0v6M14 11V7a1.5 1.5 0 0 1 3 0v7a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5v-2a1.5 1.5 0 0 1 3 0" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
        </svg>
      );
  }
}
