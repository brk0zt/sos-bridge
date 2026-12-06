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
