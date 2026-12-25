/** The tool's own icon (`icon.svg` beside the app), drawn in the text colour. */
export function ToolMark() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-full"
    >
      <rect x="4" y="4" width="16" height="11" rx="1" />
      <path d="M2 19h20" />
      <path d="m9 9.5 2 2 4-4" />
    </svg>
  );
}
