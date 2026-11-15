// Thin line icons on a 24 px grid (1.6 px stroke, round caps). Always shown beside a text label,
// so they are hidden from screen readers. They take their colour from the text (currentColor).
// Names: search pin locate arrowRight arrowLeft chevronDown check close info alert story compare
// calendar chat map layers leaf droplet globe link external field reset, and the newer plus minus
// arrowUpRight sun cloud thermometer sprout chart orbit menu.

const PATHS = {
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4",
  pin: "M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  locate: "M12 3v3M12 18v3M3 12h3M18 12h3M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  arrowLeft: "M19 12H5M11 6l-6 6 6 6",
  chevronDown: "M6 9l6 6 6-6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6L6 18",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 7.6v.4",
  alert: "M12 4l9 15.5H3L12 4ZM12 10v4.5M12 17v.4",
  story: "M5 4h10l4 4v12H5V4ZM14 4v5h5M8.5 13h7M8.5 16.5h7",
  compare: "M4 6h16M4 12h10M4 18h13",
  calendar: "M4 6h16v14H4V6ZM4 10h16M8 3v4M16 3v4",
  chat: "M4 5h16v11H10l-5 4v-4H4V5Z",
  map: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6ZM9 4v14M15 6v14",
  layers: "M12 3l9 5-9 5-9-5 9-5ZM3 13l9 5 9-5",
  leaf: "M5 19c0-8 5-13 14-14 0 9-5 14-14 14ZM5 19l8-8",
  droplet: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1",
  external: "M14 5h5v5M19 5l-8 8M11 7H5v12h12v-6",
  field: "M4 8l8-4 8 4v8l-8 4-8-4V8ZM4 8l8 4 8-4M12 12v8",
  reset: "M5 12a7 7 0 1 0 2-4.9M5 5v4h4",
  // Added for the new look (landing page, sections, figures). Same 24 px grid.
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  arrowUpRight: "M7 17L17 7M8 7h9v9",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  cloud: "M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 11.1 3.5 3.5 0 0 0 7 18Z",
  thermometer: "M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0Z",
  sprout: "M12 21v-9M12 12C12 8 9.5 6 5 6c0 4 2.5 6 7 6ZM12 15c0-3.2 2-5 6-5 0 3.2-2 5-6 5Z",
  chart: "M4 4v16h16M8 16v-5M12 16V8M16 16v-3",
  menu: "M4 7h16M4 12h16M4 17h16",
  orbit: "M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM3.3 17A10 3 -30 0 0 20.7 7M20.7 7A10 3 -30 0 0 3.3 17",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className }: { name: IconName; size?: 20 | 24 | 16; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className ?? ""}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
