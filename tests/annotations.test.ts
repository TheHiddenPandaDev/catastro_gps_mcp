import { describe, it, expect } from "vitest";
import { connectClient } from "./helpers.js";

const TITLE = /^[A-Z][\x20-\x7e]{2,49}$/;

describe("tool annotations", () => {
  it("tells of every registered tool what it does to the world", async () => {
    const client = await connectClient();
    const { tools } = await client.listTools();

    expect(tools.length).toBeGreaterThan(0);
    for (const { name, title, annotations } of tools) {
      expect(annotations, name).toEqual({
        title,
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      });
      expect(title, name).toMatch(TITLE);
    }
  });
});
