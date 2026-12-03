const path = require("node:path");
const fs = require("node:fs");
const { Client, GatewayIntentBits } = require("discord.js");
const config = require("./config");
const { startBot } = require("./discord/bot");
const { createDashboard } = require("./dashboard");

async function main() {
  fs.mkdirSync(path.resolve(config.sessionDir), { recursive: true });
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
  });

  startBot(client);
  const server = createDashboard(client);
  server.listen(config.port, () => {
    console.log(`Dashboard listening on ${config.dashboardBaseUrl}`);
  });

  await client.login(config.token);
}

main().catch((error) => {
  console.error("Startup failed:", error);
  process.exitCode = 1;
});
