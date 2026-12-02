"use client";

import { useState, type ReactNode } from "react";

/**
 * TKT-0485 to 0495: Filter and Group by sit on the same line as the page's search and other controls (one toolbar line, as on Services), never on a second line.
 * Put `slotEl` inside the page's toolbar and hand `slot` to the table as `toolsInto`.
 */
export function useToolsSlot(): { slot: HTMLElement | null; slotEl: ReactNode } {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return { slot, slotEl: <span ref={setSlot} className="u2-tools-slot" /> };
}
