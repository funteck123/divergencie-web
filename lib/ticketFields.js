// TKT-0459: the title and category of a ticket. The report form and the server read the same list.
export const TICKET_CATEGORIES = ["General", "Finance", "IT", "Operations", "HR", "Marketing"];
export const MAX_TITLE = 120;

/** The title as stored: one line, trimmed, at most MAX_TITLE characters. Empty when none was given. */
export const cleanTitle = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE) : "");

/** A category from the list. Anything else (including nothing, as old callers send) is General. */
export const cleanCategory = (v) => (TICKET_CATEGORIES.includes(v) ? v : "General");

/** Separate pictures one ticket can carry (owner, 1 Jan 2027). */
export const MAX_PICTURES = 5;
