"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

/**
 * Where a page puts its title and buttons: the top bar's middle. The bar renders the slot;
 * WorkspaceHeader portals into it on desktop. `claimed` says a header is there, so the bar drops
 * its own page name.
 */
interface TopBarSlot {
  element: HTMLElement | null;
  setElement: (element: HTMLElement | null) => void;
  mobileSupport: HTMLElement | null;
  setMobileSupport: (element: HTMLElement | null) => void;
  claimed: number;
  setClaimed: (update: (count: number) => number) => void;
}

const TopBarSlotContext = createContext<TopBarSlot | null>(null);

export function TopBarSlotProvider({ children }: { children: ReactNode }) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [mobileSupport, setMobileSupport] = useState<HTMLElement | null>(null);
  const [claimed, setClaimed] = useState(0);
  return (
    <TopBarSlotContext.Provider
      value={{ element, setElement, mobileSupport, setMobileSupport, claimed, setClaimed }}
    >
      {children}
    </TopBarSlotContext.Provider>
  );
}

/** Null outside the teacher and student layouts (the landing previews, for one). */
export function useTopBarSlot() {
  return useContext(TopBarSlotContext);
}
