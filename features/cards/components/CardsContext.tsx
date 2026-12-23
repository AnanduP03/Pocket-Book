"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { CardOption } from "../lib/view";

const CardsContext = createContext<CardOption[]>([]);

/** The user's cards in use, loaded once by the app shell. */
export function CardsProvider({ cards, children }: { cards: CardOption[]; children: ReactNode }) {
  return <CardsContext.Provider value={cards}>{children}</CardsContext.Provider>;
}

export function useCards(): CardOption[] {
  return useContext(CardsContext);
}
