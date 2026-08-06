import type { DeckDocumentV1 } from "@/domain/deck-document";

export const EDITOR_HISTORY_LIMIT = 40;

export type SaveStatus = "saved" | "dirty" | "saving" | "error" | "conflict";

export type EditorState = {
  document: DeckDocumentV1;
  themeId: string | null;
  revision: number;
  past: DeckDocumentV1[];
  future: DeckDocumentV1[];
  sequence: number;
  saveStatus: SaveStatus;
  saveError: string | null;
  conflictRevision: number | null;
};

export type EditorAction =
  | { type: "edit"; document: DeckDocumentV1 }
  | { type: "set-theme"; themeId: string | null }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "save-start" }
  | { type: "save-success"; sequence: number; revision: number }
  | { type: "save-error"; sequence: number; message: string }
  | { type: "save-conflict"; sequence: number; actualRevision: number }
  | { type: "load-server"; document: DeckDocumentV1; revision: number; themeId: string | null }
  | { type: "keep-local"; revision: number };

function boundedAppend(history: DeckDocumentV1[], document: DeckDocumentV1): DeckDocumentV1[] {
  return [...history, document].slice(-EDITOR_HISTORY_LIMIT);
}

export function createEditorState(
  document: DeckDocumentV1,
  revision: number,
  themeId: string | null = null,
): EditorState {
  return {
    document,
    themeId,
    revision,
    past: [],
    future: [],
    sequence: 0,
    saveStatus: "saved",
    saveError: null,
    conflictRevision: null,
  };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case "edit":
      if (action.document === state.document) {
        return state;
      }
      return {
        ...state,
        document: action.document,
        past: boundedAppend(state.past, state.document),
        future: [],
        sequence: state.sequence + 1,
        saveStatus: "dirty",
        saveError: null,
        conflictRevision: null,
      };
    case "set-theme":
      if (action.themeId === state.themeId) {
        return state;
      }
      return {
        ...state,
        themeId: action.themeId,
        sequence: state.sequence + 1,
        saveStatus: "dirty",
        saveError: null,
        conflictRevision: null,
      };
    case "undo": {
      const document = state.past.at(-1);
      if (!document) {
        return state;
      }
      return {
        ...state,
        document,
        past: state.past.slice(0, -1),
        future: [state.document, ...state.future].slice(0, EDITOR_HISTORY_LIMIT),
        sequence: state.sequence + 1,
        saveStatus: "dirty",
        saveError: null,
        conflictRevision: null,
      };
    }
    case "redo": {
      const [document, ...future] = state.future;
      if (!document) {
        return state;
      }
      return {
        ...state,
        document,
        past: boundedAppend(state.past, state.document),
        future,
        sequence: state.sequence + 1,
        saveStatus: "dirty",
        saveError: null,
        conflictRevision: null,
      };
    }
    case "save-start":
      return { ...state, saveStatus: "saving", saveError: null };
    case "save-success":
      return {
        ...state,
        revision: action.revision,
        saveStatus: state.sequence === action.sequence ? "saved" : "dirty",
        saveError: null,
        conflictRevision: null,
      };
    case "save-error":
      if (state.sequence !== action.sequence) {
        return { ...state, saveStatus: "dirty" };
      }
      return { ...state, saveStatus: "error", saveError: action.message };
    case "save-conflict":
      return {
        ...state,
        saveStatus: "conflict",
        saveError: "The deck changed in another session.",
        conflictRevision: action.actualRevision,
      };
    case "load-server":
      return {
        ...createEditorState(action.document, action.revision, action.themeId),
        sequence: state.sequence + 1,
      };
    case "keep-local":
      return {
        ...state,
        revision: action.revision,
        saveStatus: "dirty",
        saveError: null,
        conflictRevision: null,
      };
  }
}
