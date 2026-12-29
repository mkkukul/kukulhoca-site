export function Icon({ name }: { name: string }) {
  const common = {
    width: 22,
    height: 22,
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
      return (
        <svg {...common}>
          <path d="M4 10c4-4 12-4 16 0M7 13c2.5-2.2 7.5-2.2 10 0M12 16v3" />
        </svg>
      );
    case "pen":
      return (
        <svg {...common}>
          <path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" />
        </svg>
      );
    case "highlight":
      return (
        <svg {...common}>
          <path d="M4 18h8M7 15l9-9 3 3-9 9H7v-3z" />
        </svg>
      );
    case "eraser":
      return (
        <svg {...common}>
          <path d="M4 15l8-8 7 7-5 5H8l-4-4z" />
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
          <path d="M9 8H5v4M5 12a7 7 0 1 0 2-5" />
        </svg>
      );
    case "redo":
      return (
        <svg {...common}>
          <path d="M15 8h4v4M19 12a7 7 0 1 1-2-5" />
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
