import { describe, expect, it } from "vitest";
import state from "@/e2e/storage-state.json";
import { TIP_IDS } from "./tips";

describe("tips", () => {
  it("e2e starts with every tip already seen", () => {
    const saved = JSON.parse(state.origins[0].localStorage[0].value);
    expect([...saved.state.seenTips].sort()).toEqual([...TIP_IDS].sort());
  });
});
