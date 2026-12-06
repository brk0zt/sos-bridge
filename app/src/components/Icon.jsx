/**
 * Tiny inline-SVG icon set for the victim app.
 *
 * Icons are decorative by default (`aria-hidden`), so pair them with visible
 * text, a `title`, or a visually hidden label. They inherit `currentColor` and
 * use a 1.7 px stroke so they sit comfortably next to 11–13 px values.
 */
const PATHS = {
  lock: (
    <>
      <rect x="5" y="10.4" width="14" height="9.4" rx="2.2" />
      <path d="M8.2 10.4V7.9a3.8 3.8 0 0 1 7.6 0v2.5" />
    </>
  ),
  close: <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />,
  medic: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 8.3v7.4M8.3 12h7.4" />
    </>
  ),
  droplet: <path d="M12 3.6c3.1 3.9 5.4 6.5 5.4 9.2a5.4 5.4 0 0 1-10.8 0c0-2.7 2.3-5.3 5.4-9.2Z" />,
  pulse: <path d="M3 12.2h4.1l2.2-4.7 3.8 9.2 2.2-4.5H21" />,
  check: <path d="m5.5 12.6 4.1 4.1 8.9-9.4" />,
  battery: (
    <>
      <rect x="3" y="7.5" width="15" height="9" rx="2.4" />
      <path d="M21 10.6v2.8M6.2 10.6h6.2" />
    </>
  ),
  altitude: (
    <>
      <path d="M3 19.4 9 7.8l4.2 7.3 2.4-3.4 5.4 7.7H3Z" />
      <path d="m7.3 11.3 1.7 1.4 1.6-1.7" />
    </>
  ),
  floor: (
    <>
      <path d="M4.5 20.4V5.2a1.2 1.2 0 0 1 1.2-1.2h8.1a1.2 1.2 0 0 1 1.2 1.2v15.2" />
      <path d="M15 9.5h3.3a1.2 1.2 0 0 1 1.2 1.2v9.7M3 20.4h18" />
      <path d="M8 8.1h3M8 11.6h3M8 15.1h3" />
    </>
  ),
  pin: (
    <>
      <path d="M12 20.8s-6.2-5.2-6.2-10.1a6.2 6.2 0 1 1 12.4 0c0 4.9-6.2 10.1-6.2 10.1Z" />
      <circle cx="12" cy="10.7" r="2.1" />
    </>
  ),
  pinOff: (
    <>
      <path d="M12 20.8s-6.2-5.2-6.2-10.1a6.2 6.2 0 0 1 9.4-5.2" />
      <path d="M17.9 8.4a6.2 6.2 0 0 1 .3 2.3c0 4.9-6.2 10.1-6.2 10.1" />
      <path d="M4.2 4.4 19.8 20" />
    </>
  ),
  signal: (
    <>
      <circle cx="12" cy="12" r="1.7" />
      <path d="M8.7 8.7a4.7 4.7 0 0 0 0 6.6M15.3 15.3a4.7 4.7 0 0 0 0-6.6" />
      <path d="M6 6a8.5 8.5 0 0 0 0 12M18 18a8.5 8.5 0 0 0 0-12" />
    </>
  ),
  pencil: (
    <>
      <path d="m4 20 4.1-1 9.3-9.3a2.4 2.4 0 0 0 0-3.4l-.7-.7a2.4 2.4 0 0 0-3.4 0L4 14.9 3 19Z" />
      <path d="m13.1 6.9 3.4 3.4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.4V12l3.2 1.9" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11.2a8 8 0 1 0-.9 4.4" />
      <path d="M20.4 5.6v5.6h-5.6" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.4 5.2 6v5.5c0 4.3 2.9 7.6 6.8 9.1 3.9-1.5 6.8-4.8 6.8-9.1V6Z" />
      <path d="m9.2 12.1 2 2 3.7-4" />
    </>
  ),
  radio: (
    <>
      <circle cx="12" cy="12" r="2.2" />
      <path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 16.2a6 6 0 0 0 0-8.4" />
      <path d="M4.9 4.9a10 10 0 0 0 0 14.2M19.1 19.1a10 10 0 0 0 0-14.2" />
    </>
  ),
  satellite: (
    <>
      <path d="m8.2 15.8 5.6-5.6" />
      <path d="m4.4 11.3 2.4-2.4 4.7 4.7-2.4 2.4zM16.8 5.3l2.4 2.4M19.9 3.9l-1.9 1.9M20.7 8.4l-1.9 1.9" />
      <path d="M4 20a16 16 0 0 1 4-2.4A16 16 0 0 1 6.4 14A16 16 0 0 0 4 20Z" />
    </>
  ),
  queue: (
    <>
      <path d="M4 7.5h16M4 12h16M4 16.5h10" />
      <path d="m16.5 15.4 2.2 2.2 2.2-2.2" />
    </>
  ),
  bulb: (
    <>
      <path d="M9.4 17.6h5.2M10.2 20h3.6" />
      <path d="M12 3.4a5.6 5.6 0 0 0-3.4 10.1c.6.5 1 1.2 1 2v.4h4.8v-.4c0-.8.4-1.5 1-2A5.6 5.6 0 0 0 12 3.4Z" />
    </>
  ),
  users: (
    <>
      <circle cx="9.2" cy="8.4" r="3.1" />
      <path d="M3.6 19.4c.5-3 2.8-4.8 5.6-4.8s5.1 1.8 5.6 4.8" />
      <path d="M16 5.9a3.1 3.1 0 0 1 0 6M17.4 14.9c1.7.5 2.9 1.9 3.2 3.9" />
    </>
  ),
  map: (
    <>
      <path d="m3.4 6.4 5.3-2 6.6 2 5.3-2v13.2l-5.3 2-6.6-2-5.3 2Z" />
      <path d="M8.7 4.4v13.2M15.3 6.4v13.2" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.4" />
      <path d="m15.8 15.8 4.4 4.4" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4 2.9 19.6h18.2Z" />
      <path d="M12 9.4v4.4M12 16.8v.2" />
    </>
  ),
};

export default function Icon({ name, size = 16, className, title }) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {title && <title>{title}</title>}
      {PATHS[name] ?? null}
    </svg>
  );
}
