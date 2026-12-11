"use client";

import { create } from "zustand";
import {
  alignElements,
  duplicateElements,
  mirrorElements,
  rotateElement,
  translateElementsWithAttachments,
  type AlignMode,
  type FloorElement,
} from "./model";

export type EditorTool = "select" | "wall" | "door" | "window" | "device" | "wire" | "measure" | "room";

const HISTORY_LIMIT = 80;

type EditorState = {
  elements: FloorElement[];
  selectedIds: string[];
  tool: EditorTool;
  changeCounter: number;
  past: FloorElement[][];
  future: FloorElement[][];

  setTool: (tool: EditorTool) => void;
  setSelectedIds: (ids: string[]) => void;
  toggleSelected: (id: string) => void;
  replaceElements: (next: FloorElement[]) => void;
  pushHistory: (snapshot: FloorElement[]) => void;
  addElements: (elements: FloorElement[]) => void;
  applyToElements: (ids: string[], fn: (el: FloorElement) => FloorElement) => void;
  moveElements: (ids: string[], dx: number, dy: number) => void;
  deleteElements: (ids: string[]) => void;
  duplicateElementsById: (ids: string[]) => string[];
  rotateElements: (ids: string[], degrees: number) => void;
  mirrorElementsById: (ids: string[]) => void;
  alignElementsById: (ids: string[], mode: AlignMode) => void;
  undo: () => void;
  redo: () => void;
  loadElements: (elements: FloorElement[]) => void;
};

function snapshot(elements: FloorElement[]): FloorElement[] {
  return structuredClone(elements);
}

function withHistory(
  state: EditorState,
  next: FloorElement[],
): Partial<EditorState> {
  return {
    elements: next,
    past: [...state.past.slice(-(HISTORY_LIMIT - 1)), snapshot(state.elements)],
    future: [],
    changeCounter: state.changeCounter + 1,
  };
}

export const useEditorStore = create<EditorState>()((set, get) => ({
  elements: [],
  selectedIds: [],
  tool: "select",
  changeCounter: 0,
  past: [],
  future: [],

  setTool: (tool) => set({ tool }),
  setSelectedIds: (ids) => set({ selectedIds: ids }),
  toggleSelected: (id) =>
    set((state) => ({
      selectedIds: state.selectedIds.includes(id)
        ? state.selectedIds.filter((item) => item !== id)
        : [...state.selectedIds, id],
    })),

  replaceElements: (next) =>
    set((state) => ({ elements: next, changeCounter: state.changeCounter + 1 })),

  pushHistory: (previous) =>
    set((state) => ({
      past: [...state.past.slice(-(HISTORY_LIMIT - 1)), previous],
      future: [],
      changeCounter: state.changeCounter + 1,
    })),

  addElements: (elements) =>
    set((state) => withHistory(state, [...state.elements, ...elements])),

  applyToElements: (ids, fn) => {
    const state = get();
    if (ids.length === 0) return;
    set(withHistory(state, state.elements.map((el) => (ids.includes(el.id) ? fn(el) : el))));
  },

  moveElements: (ids, dx, dy) => {
    const state = get();
    if (ids.length === 0 || (dx === 0 && dy === 0)) return;
    set(
      withHistory(
        state,
        translateElementsWithAttachments(state.elements, ids, dx, dy),
      ),
    );
  },

  deleteElements: (ids) => {
    const state = get();
    if (ids.length === 0) return;
    set({
      ...withHistory(
        state,
        state.elements.filter((el) => !ids.includes(el.id)),
      ),
      selectedIds: state.selectedIds.filter((id) => !ids.includes(id)),
    });
  },

  duplicateElementsById: (ids) => {
    const state = get();
    const copies = duplicateElements(state.elements, ids);
    if (copies.length === 0) return [];
    set(withHistory(state, [...state.elements, ...copies]));
    const newIds = copies.map((el) => el.id);
    set({ selectedIds: newIds });
    return newIds;
  },

  rotateElements: (ids, degrees) => {
    const state = get();
    if (ids.length === 0) return;
    set(
      withHistory(
        state,
        state.elements.map((el) => (ids.includes(el.id) ? rotateElement(el, degrees) : el)),
      ),
    );
  },

  mirrorElementsById: (ids) => {
    const state = get();
    if (ids.length === 0) return;
    set(withHistory(state, mirrorElements(state.elements, ids)));
  },

  alignElementsById: (ids, mode) => {
    const state = get();
    if (ids.length === 0) return;
    set(withHistory(state, alignElements(state.elements, ids, mode)));
  },

  undo: () => {
    const state = get();
    const previous = state.past[state.past.length - 1];
    if (!previous) return;
    set({
      elements: previous,
      past: state.past.slice(0, -1),
      future: [snapshot(state.elements), ...state.future].slice(0, HISTORY_LIMIT),
      selectedIds: [],
      changeCounter: state.changeCounter + 1,
    });
  },

  redo: () => {
    const state = get();
    const next = state.future[0];
    if (!next) return;
    set({
      elements: next,
      future: state.future.slice(1),
      past: [...state.past.slice(-(HISTORY_LIMIT - 1)), snapshot(state.elements)],
      selectedIds: [],
      changeCounter: state.changeCounter + 1,
    });
  },

  loadElements: (elements) =>
    set({ elements: snapshot(elements), selectedIds: [], past: [], future: [] }),
}));
