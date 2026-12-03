const crypto = require("node:crypto");
const path = require("node:path");
const express = require("express");
const session = require("express-session");
const FileStore = require("session-file-store")(session);
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const { ChannelType, EmbedBuilder } = require("discord.js");
const config = require("./config");
const { validateEmbedInput } = require("./dashboard-inputs");

const CALLBACK_PATH = "/auth/callback";
const STAFF_UNLOCK_MS = 30 * 60 * 1000;

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function csrfToken(sessionData) {
  if (!sessionData.csrfToken) sessionData.csrfToken = crypto.randomBytes(32).toString("hex");
  return sessionData.csrfToken;
}

function requireLogin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: "Sign in with Discord first." });
  next();
}

function requireCsrf(req, res, next) {
  const supplied = req.get("x-csrf-token");
  if (!supplied || !req.session.csrfToken || !safeEqual(supplied, req.session.csrfToken)) {
    return res.status(403).json({ error: "Your session expired. Reload the page and try again." });
  }
  next();
}

function requireStaff(req, res, next) {
  if (!req.session.staffUnlockedAt || Date.now() - req.session.staffUnlockedAt > STAFF_UNLOCK_MS) {
    delete req.session.staffUnlockedAt;
    return res.status(403).json({ error: "Unlock the staff panel first." });
  }
  next();
}

async function discordApi(endpoint, options = {}) {
  const response = await fetch(`https://discord.com/api/v10${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bot ${config.token}`,
      ...(options.headers || {}),
    },
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Discord API request failed (${response.status}): ${body}`);
  }
  return response.status === 204 ? null : response.json();
}

function createDashboard(client) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.dashboardBaseUrl.startsWith("https://") ? 1 : false);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "style-src": ["'self'", "https://fonts.googleapis.com"],
        "font-src": ["'self'", "https://fonts.gstatic.com", "data:"],
      },
    },
  }));
  app.use(express.json({ limit: "16kb" }));
  app.use(session({
    name: "msrp.sid",
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: new FileStore({ path: path.resolve(config.sessionDir), ttl: 8 * 60 * 60 }),
    cookie: {
      httpOnly: true,
      secure: config.dashboardBaseUrl.startsWith("https://"),
      sameSite: "lax",
      maxAge: 8 * 60 * 60 * 1000,
    },
  }));
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false });
  const actionLimiter = rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false });

  app.get("/auth/login", authLimiter, (req, res) => {
    const state = crypto.randomBytes(32).toString("hex");
    req.session.oauthState = state;
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: `${config.dashboardBaseUrl}${CALLBACK_PATH}`,
      response_type: "code",
      scope: "identify",
      state,
    });
    res.redirect(`https://discord.com/oauth2/authorize?${params}`);
  });

  app.get(CALLBACK_PATH, authLimiter, async (req, res, next) => {
    try {
      const { code, state } = req.query;
      if (typeof code !== "string" || typeof state !== "string" ||
          !req.session.oauthState || !safeEqual(state, req.session.oauthState)) {
        return res.status(400).send("Discord sign-in could not be verified. Please try again.");
      }
      delete req.session.oauthState;
      const tokenResponse = await fetch("https://discord.com/api/v10/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          grant_type: "authorization_code",
          code,
          redirect_uri: `${config.dashboardBaseUrl}${CALLBACK_PATH}`,
        }),
      });
      if (!tokenResponse.ok) {
        throw new Error(`Discord OAuth token exchange failed (${tokenResponse.status}): ${await tokenResponse.text()}`);
      }
      const token = await tokenResponse.json();
      const userResponse = await fetch("https://discord.com/api/v10/users/@me", {
        headers: { Authorization: `Bearer ${token.access_token}` },
      });
      if (!userResponse.ok) {
        throw new Error(`Discord profile lookup failed (${userResponse.status}): ${await userResponse.text()}`);
      }
      const user = await userResponse.json();
      await new Promise((resolve, reject) => {
        req.session.regenerate((error) => error ? reject(error) : resolve());
      });
      req.session.user = { id: user.id, username: user.username, avatar: user.avatar };
      req.session.csrfToken = crypto.randomBytes(32).toString("hex");
      res.redirect("/");
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/me", (req, res) => {
    res.json({
      user: req.session.user || null,
      csrfToken: req.session.user ? csrfToken(req.session) : null,
      staffUnlocked: Boolean(req.session.staffUnlockedAt && Date.now() - req.session.staffUnlockedAt <= STAFF_UNLOCK_MS),
    });
  });

  app.post("/api/verify", requireLogin, requireCsrf, actionLimiter, async (req, res, next) => {
    try {
      await discordApi(`/guilds/${config.guildId}/members/${req.session.user.id}`);
      await discordApi(`/guilds/${config.guildId}/members/${req.session.user.id}/roles/${config.verifiedRoleId}`, {
        method: "PUT",
        headers: { "Content-Length": "0" },
      });

      const logChannel = await client.channels.fetch(config.verificationLogChannelId);
      if (!logChannel?.isTextBased()) throw new Error("The configured verification log channel is not a text channel.");
      const embed = new EmbedBuilder()
        .setColor(0x57f287)
        .setTitle("Member verified")
        .setDescription(`<@${req.session.user.id}> was verified through the dashboard.`)
        .addFields(
          { name: "Discord user", value: `${req.session.user.username} (${req.session.user.id})`, inline: true },
          { name: "Role granted", value: `<@&${config.verifiedRoleId}>`, inline: true },
        )
        .setTimestamp();
      await logChannel.send({
        embeds: [embed],
        allowedMentions: { users: [req.session.user.id], roles: [] },
      });
      res.json({ ok: true, message: "Verification complete. Your server role has been granted." });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/staff/unlock", requireLogin, requireCsrf, actionLimiter, (req, res) => {
    const code = typeof req.body.code === "string" ? req.body.code : "";
    if (!safeEqual(code, config.staffPanelCode)) {
      return res.status(403).json({ error: "That staff code is incorrect." });
    }
    req.session.staffUnlockedAt = Date.now();
    res.json({ ok: true });
  });

  app.post("/api/staff/lock", requireLogin, requireCsrf, (req, res) => {
    delete req.session.staffUnlockedAt;
    res.json({ ok: true });
  });

  app.post("/api/staff/embed", requireLogin, requireCsrf, requireStaff, actionLimiter, async (req, res, next) => {
    try {
      const input = validateEmbedInput(req.body);
      const channel = await client.channels.fetch(input.channelId);
      if (!channel || channel.guildId !== config.guildId ||
          ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) {
        return res.status(400).json({ error: "Choose a text channel in the configured server." });
      }
      const embed = new EmbedBuilder()
        .setColor(input.color)
        .setTitle(input.title)
        .setDescription(input.description)
        .setTimestamp();
      if (input.footer) embed.setFooter({ text: input.footer });
      await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
      res.json({ ok: true, message: "Embed sent." });
    } catch (error) {
      if (error instanceof Error && /valid Discord channel ID|embed title|embed description|footer|hex color/.test(error.message)) {
        return res.status(400).json({ error: error.message });
      }
      next(error);
    }
  });

  app.post("/auth/logout", requireLogin, requireCsrf, (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie("msrp.sid", { httpOnly: true, sameSite: "lax", secure: config.dashboardBaseUrl.startsWith("https://") });
      res.json({ ok: true });
    });
  });

  app.use(express.static(path.join(__dirname, "public"), { index: "index.html" }));
  app.use((error, req, res, next) => {
    console.error("Dashboard request failed:", error);
    if (res.headersSent) return next(error);
    res.status(500).json({ error: "The request could not be completed. Check the bot configuration and permissions." });
  });

  return app;
}

module.exports = { createDashboard };
