const SNOWFLAKE = /^\d{17,20}$/;

function validateEmbedInput(input) {
  const channelId = String(input.channelId || "").trim();
  const title = String(input.title || "").trim();
  const description = String(input.description || "").trim();
  const footer = String(input.footer || "").trim();
  const color = String(input.color || "").trim();

  if (!SNOWFLAKE.test(channelId)) {
    throw new Error("Enter a valid Discord channel ID.");
  }
  if (!title || title.length > 256) {
    throw new Error("The embed title must be between 1 and 256 characters.");
  }
  if (!description || description.length > 4096) {
    throw new Error("The embed description must be between 1 and 4096 characters.");
  }
  if (footer.length > 2048) {
    throw new Error("The footer cannot be longer than 2048 characters.");
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
    throw new Error("Choose a valid six-digit hex color.");
  }

  return { channelId, title, description, footer, color };
}

module.exports = { validateEmbedInput };
