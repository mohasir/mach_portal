'use client';
import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** DOM node in the shell header where a settings page renders its action on desktop. */
export const SettingsHeaderSlotContext = createContext<HTMLElement | null>(null);

export function SettingsHeaderActions({ children }: { children: ReactNode }) {
  const slot = useContext(SettingsHeaderSlotContext);
  return slot ? createPortal(children, slot) : null;
}
