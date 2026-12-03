const config = require("./config");

async function deployCommands() {
  const endpoint = `https://discord.com/api/v10/applications/${config.clientId}/guilds/${config.guildId}/commands`;
  const response = await fetch(endpoint, {
    method: "PUT",
    headers: {
      Authorization: `Bot ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      {
        name: "ticket-panel",
        description: "Post the private support ticket menu",
        default_member_permissions: "32",
      },
    ]),
  });

  if (!response.ok) {
    throw new Error(`Discord command registration failed (${response.status}): ${await response.text()}`);
  }
  console.log("Registered the /ticket-panel command for the configured server.");
}

deployCommands().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
