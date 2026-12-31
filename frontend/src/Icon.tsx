/** Simple line icons, drawn on a 24 x 24 grid. */
const PATHS = {
  documents: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  review: "M9 4h6v3H9zM9 5H5v16h14V5h-4M9 14l2 2 4-4",
  agent: "M5 8h14v11H5zM12 8V4M9 4h6M9 13h.01M15 13h.01M2 12v4M22 12v4",
  timeline: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  dashboard: "M4 20V10M10 20V4M16 20v-7M21 20H3",
  assistant: "M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5",
  admin: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4",
  folder: "M3 6h6l2 2h10v11H3z",
  upload: "M12 16V4M7 9l5-5 5 5M4 16v4h16v-4",
  download: "M12 4v12M7 11l5 5 5-5M4 20h16",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5",
};

export type IconName = keyof typeof PATHS;

export default function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
         strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
