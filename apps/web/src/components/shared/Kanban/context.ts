'use client';
import { createContext, useContext } from 'react';

const KanbanDragContext = createContext(false);

export const KanbanDragProvider = KanbanDragContext.Provider;

/** True when the surrounding board lets cards be dragged (desktop and `canDrag`). */
export const useKanbanDragEnabled = () => useContext(KanbanDragContext);
