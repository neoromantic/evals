import { describe, expect, test } from "bun:test";
import {
  createSelectionState,
  getSelectedEvalFiles,
  setCursor,
  toggleHighlightedSelection,
} from "./selector";

describe("selection state helpers", () => {
  test("toggles the focused item and returns selected files in order", () => {
    const stateAfterFirstToggle = toggleHighlightedSelection(createSelectionState(3));
    const stateWithThirdFocused = setCursor(stateAfterFirstToggle, 3, 2);
    const finalState = toggleHighlightedSelection(stateWithThirdFocused);

    expect(getSelectedEvalFiles(["a", "b", "c"], finalState)).toEqual(["a", "c"]);
  });
});
