import { describe, expect, it } from "vitest";

import type { DeckDocumentV1 } from "@/domain/deck-document";

import { createEditorState, EDITOR_HISTORY_LIMIT, editorReducer } from "./editor-state";

function documentWithTitle(title: string): DeckDocumentV1 {
  return {
    schemaVersion: 1,
    pages: [{ id: "page-one", template: "cover", title, notes: "" }],
  };
}

describe("editor state", () => {
  it("bounds undo history and supports undo and redo", () => {
    let state = createEditorState(documentWithTitle("Version 0"), 1);
    for (let index = 1; index <= EDITOR_HISTORY_LIMIT + 8; index += 1) {
      state = editorReducer(state, {
        type: "edit",
        document: documentWithTitle(`Version ${index}`),
      });
    }

    expect(state.past).toHaveLength(EDITOR_HISTORY_LIMIT);
    expect(state.saveStatus).toBe("dirty");

    const undone = editorReducer(state, { type: "undo" });
    expect(undone.document.pages[0]).toMatchObject({
      title: `Version ${EDITOR_HISTORY_LIMIT + 7}`,
    });
    expect(undone.future).toHaveLength(1);

    const redone = editorReducer(undone, { type: "redo" });
    expect(redone.document.pages[0]).toMatchObject({
      title: `Version ${EDITOR_HISTORY_LIMIT + 8}`,
    });
  });

  it("advances revisions while preserving edits made during a save", () => {
    let state = createEditorState(documentWithTitle("Initial"), 4);
    state = editorReducer(state, { type: "edit", document: documentWithTitle("Saving") });
    const requestSequence = state.sequence;
    state = editorReducer(state, { type: "save-start" });
    state = editorReducer(state, { type: "edit", document: documentWithTitle("Still editing") });
    state = editorReducer(state, {
      type: "save-success",
      sequence: requestSequence,
      revision: 5,
    });

    expect(state.revision).toBe(5);
    expect(state.saveStatus).toBe("dirty");
    expect(state.document.pages[0]).toMatchObject({ title: "Still editing" });
  });

  it("marks theme selection dirty and preserves it through revision saves", () => {
    let state = createEditorState(documentWithTitle("Initial"), 2, "theme-one");
    state = editorReducer(state, { type: "set-theme", themeId: "theme-two" });
    const sequence = state.sequence;

    expect(state).toMatchObject({ themeId: "theme-two", saveStatus: "dirty" });
    state = editorReducer(state, { type: "save-start" });
    state = editorReducer(state, { type: "save-success", sequence, revision: 3 });
    expect(state).toMatchObject({
      themeId: "theme-two",
      revision: 3,
      saveStatus: "saved",
    });
  });

  it("makes revision conflicts explicit and supports both resolution paths", () => {
    let state = createEditorState(documentWithTitle("Local"), 2);
    state = editorReducer(state, { type: "edit", document: documentWithTitle("Local edit") });
    state = editorReducer(state, {
      type: "save-conflict",
      sequence: state.sequence,
      actualRevision: 4,
    });

    expect(state.saveStatus).toBe("conflict");
    expect(state.conflictRevision).toBe(4);

    const keepLocal = editorReducer(state, { type: "keep-local", revision: 4 });
    expect(keepLocal.saveStatus).toBe("dirty");
    expect(keepLocal.document.pages[0]).toMatchObject({ title: "Local edit" });

    const loadServer = editorReducer(state, {
      type: "load-server",
      document: documentWithTitle("Server"),
      revision: 4,
      themeId: null,
    });
    expect(loadServer.saveStatus).toBe("saved");
    expect(loadServer.past).toEqual([]);
    expect(loadServer.document.pages[0]).toMatchObject({ title: "Server" });
  });
});
