const test = require("node:test");
const assert = require("node:assert/strict");
const { validateEmbedInput } = require("../src/dashboard-inputs");

const validInput = {
  channelId: "1577827220423053364",
  title: "Community update",
  description: "Hello members!",
  footer: "MSRP",
  color: "#5865f2",
};

test("validates and normalizes a staff embed", () => {
  assert.deepEqual(validateEmbedInput({ ...validInput, title: "  Update  " }), {
    ...validInput,
    title: "Update",
  });
});

test("rejects malformed channel IDs and out-of-range embed content", () => {
  assert.throws(() => validateEmbedInput({ ...validInput, channelId: "not-a-channel" }), /channel ID/);
  assert.throws(() => validateEmbedInput({ ...validInput, title: " " }), /title/);
  assert.throws(() => validateEmbedInput({ ...validInput, description: "x".repeat(4097) }), /description/);
  assert.throws(() => validateEmbedInput({ ...validInput, color: "purple" }), /hex color/);
});
