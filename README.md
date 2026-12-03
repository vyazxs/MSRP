# MSRP Community Discord Bot

A Discord community bot and OAuth2 dashboard with welcome/leave embeds, role verification, private support tickets, and a staff embed publisher.

## Setup

1. Install Node.js 20 or newer and run `npm install`.
2. Create a Discord application and bot in the [Discord Developer Portal](https://discord.com/developers/applications). Copy `.env.example` to `.env` and fill in the bot token, application ID, client secret, and server ID. Set `STAFF_PANEL_CODE` to the code specified for your staff panel in this ignored `.env` file; do not commit it. Replace `SESSION_SECRET` with a random secret of at least 32 characters.
3. Configure the dashboard URL as an OAuth2 redirect URI in the application: `${DASHBOARD_BASE_URL}/auth/callback`. Use an HTTPS URL for any public deployment; localhost is allowed for development. OAuth only requests the `identify` scope.
4. Install the bot to the configured server with the `bot` and `applications.commands` scopes. Enable the **Server Members Intent** in the Developer Portal and grant View Channels, Send Messages, Embed Links, Manage Channels, and Manage Roles. Put the bot's highest role above the verified and support roles. The bot needs access to all configured channels. Configure the ticket category ID if you want tickets grouped under a category.
5. Run `npm run deploy-commands` once to register the server-only `/ticket-panel` command. Start the bot and dashboard with `npm start`.

The welcome, leave, verification-log, verified-role, and support-role IDs are prefilled in `.env.example` from the requested configuration. The staff panel only accepts text channels in the configured server. Staff unlocks expire after 30 minutes; verification requires the signed-in Discord account to already be a member of that server.

## Features

- Welcome embeds and member counts on join, plus leave embeds with a disabled member-count button.
- OAuth2 dashboard verification that adds the verified role and logs successful verifications.
- `/ticket-panel` creates a category dropdown for bug reports, staff reports, high-rank support, and general support. Tickets are private to the opener and support team, and can be closed by the opener or staff.
- Code-gated dashboard staff panel for publishing a custom-color embed to a chosen server text channel.
- File-backed web sessions, CSRF checks, request limits, security headers, and secure cookies when hosted over HTTPS. Run one bot process per data directory.

Run the focused checks with `npm test`.