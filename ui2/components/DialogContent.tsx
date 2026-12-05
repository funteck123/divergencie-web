"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { createContext, forwardRef, useCallback, useContext, useState, type ComponentPropsWithoutRef, type ElementRef } from "react";

/**
 * TKT-0526: a modal dialog or side sheet blocks the mouse wheel everywhere outside itself (react-remove-scroll). A list that opens from a control inside it
 * (Combobox, Filter, Group by, row menu) was drawn on the page body, so the wheel did nothing over it and only dragging the scrollbar worked.
 * Every dialog content here is this component: it tells the lists opened inside it to draw inside it (usePortalContainer), where the wheel is allowed.
 */
const PortalContainer = createContext<HTMLElement | null>(null);

/** Pass the result to a Radix Portal as `container`: inside a dialog or sheet it is the dialog itself, elsewhere undefined (the page body, as before). */
export const usePortalContainer = (): HTMLElement | undefined => useContext(PortalContainer) ?? undefined;

export const DialogContent = forwardRef<ElementRef<typeof Dialog.Content>, ComponentPropsWithoutRef<typeof Dialog.Content>>(function DialogContent({ children, ...props }, ref) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const set = useCallback((node: HTMLDivElement | null) => {
    setEl(node);
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }, [ref]);
  return (
    <Dialog.Content {...props} ref={set}>
      <PortalContainer.Provider value={el}>{children}</PortalContainer.Provider>
    </Dialog.Content>
  );
});
