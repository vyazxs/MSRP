require("dotenv").config();

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function snowflake(name, optional = false) {
  const value = optional ? process.env[name]?.trim() : required(name);
  if (!value && optional) return null;
  if (!/^\d{17,20}$/.test(value)) {
    throw new Error(`${name} must be a valid Discord ID.`);
  }
  return value;
}

const dashboardBaseUrl = required("DASHBOARD_BASE_URL").replace(/\/+$/, "");
const parsedDashboardUrl = new URL(dashboardBaseUrl);
if (parsedDashboardUrl.protocol !== "https:" && parsedDashboardUrl.hostname !== "localhost") {
  throw new Error("DASHBOARD_BASE_URL must use HTTPS except on localhost.");
}

const config = {
  token: required("DISCORD_TOKEN"),
  clientId: snowflake("DISCORD_CLIENT_ID"),
  clientSecret: required("DISCORD_CLIENT_SECRET"),
  guildId: snowflake("DISCORD_GUILD_ID"),
  dashboardBaseUrl,
  port: Number.parseInt(process.env.PORT || "3000", 10),
  sessionSecret: required("SESSION_SECRET"),
  sessionDir: process.env.SESSION_DIR || "./data/sessions",
  staffPanelCode: required("STAFF_PANEL_CODE"),
  welcomeChannelId: snowflake("WELCOME_CHANNEL_ID"),
  leaveChannelId: snowflake("LEAVE_CHANNEL_ID"),
  verifiedRoleId: snowflake("VERIFIED_ROLE_ID"),
  verificationLogChannelId: snowflake("VERIFICATION_LOG_CHANNEL_ID"),
  ticketSupportRoleId: snowflake("TICKET_SUPPORT_ROLE_ID"),
  ticketCategoryId: snowflake("TICKET_CATEGORY_ID", true),
};

if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
  throw new Error("PORT must be a valid TCP port.");
}
if (config.sessionSecret.length < 32) {
  throw new Error("SESSION_SECRET must be at least 32 characters long.");
}

module.exports = config;
