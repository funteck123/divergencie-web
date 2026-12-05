"use client";

import { usePortalContainer } from "@/ui2/components/DialogContent";
import * as Popover from "@radix-ui/react-popover";
import { useState } from "react";
import { Button } from "@/ui2/components/Button";
import type { useDefaultView } from "@/ui2/lib/defaultView";

export interface ViewOption { value: string; label: string }

/**
 * TKT-0496: one "View" button in the same style as Filter and Group by. It opens a small panel with the ways to look at the page
 * (for example Tree or Table) and "Make default", so the toolbar is one button instead of a switch plus a second button.
 */
export function ViewMenu({ label = "View", current, options, onChange, defaultState }: {
  label?: string;
  current: string;
  options: readonly ViewOption[];
  onChange: (value: string) => void;
  defaultState?: ReturnType<typeof useDefaultView>;
}) {
  const portalContainer = usePortalContainer();
  const [open, setOpen] = useState(false);
  const now = options.find((o) => o.value === current) ?? options[0];
  const pinned = !!defaultState && defaultState.saved !== null && defaultState.isDefault;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button size="sm" variant="ghost" aria-haspopup="dialog">{`${label}: ${now.label}`}</Button>
      </Popover.Trigger>
      <Popover.Portal container={portalContainer}>
        <Popover.Content className="u2-portal u2-tt__panel u2-tt__panel--view" align="start" sideOffset={4} collisionPadding={8} aria-label={label}>
          <div className="u2-tt__sections" role="radiogroup" aria-label={label}>
            {options.map((o) => (
              <label key={o.value} className="u2-tt__value">
                <input type="radio" name={`view-${label}`} value={o.value} checked={o.value === now.value} onChange={() => onChange(o.value)} />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
          <div className="u2-tt__foot">
            {defaultState ? (
              <Button size="sm" variant="ghost" aria-pressed={pinned} title={pinned ? "This is your default view. Press to go back to the standard one." : "Open this view every time you come back"} onClick={pinned ? defaultState.clear : defaultState.set}>
                {pinned ? "Default view ✓" : "Make default"}
              </Button>
            ) : <span />}
            <Popover.Close asChild><Button size="sm" variant="secondary">Done</Button></Popover.Close>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
