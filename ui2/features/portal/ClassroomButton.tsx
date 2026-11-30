import "./portal.css";

/** The DivergenCIE Coaching Classroom (Official): one Zoom room for every class. The same link is in the trial class message (pipelineLogic.ts). */
export const DC_CLASSROOM_URL = "https://us05web.zoom.us/j/82245071438?pwd=cv7NwRqIZyP4axAhsbRvvFfpcBja3S.1";

/** The one thing a student or teacher opens this page for on a class day: at the top, one tap. `inBar` puts it beside the other title-row buttons, at their height (TKT-0468). */
export function ClassroomButton({ inBar = false }: { inBar?: boolean }) {
  return (
    <a className={inBar ? "u2-classroom u2-classroom--bar" : "u2-classroom"} data-tour="classroom" href={DC_CLASSROOM_URL} target="_blank" rel="noopener noreferrer">
      DC Classroom (Official)
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 4h6v6" />
        <path d="M20 4l-9 9" />
        <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
      </svg>
      <span className="u2-visually-hidden">, opens in a new tab</span>
    </a>
  );
}
