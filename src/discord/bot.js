const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  StringSelectMenuBuilder,
} = require("discord.js");
const config = require("../config");

const TICKET_TYPES = [
  "Report bug",
  "Report staff",
  "High rank support",
  "General support",
];
const TICKET_TOPIC_PREFIX = "msrp-ticket:";

function makeWelcomeEmbed(member) {
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle("Welcome!")
    .setDescription(`Welcome to **${member.guild.name}**, ${member}!\nYou are member **#${member.guild.memberCount}**.`)
    .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
    .setTimestamp();
}

function makeLeaveMessage(member) {
  const count = member.guild.memberCount;
  const embed = new EmbedBuilder()
    .setColor(0x747f8d)
    .setTitle("Member left")
    .setDescription(`**${member.user.tag}** has left the server.\nThere are now **${count}** members.`)
    .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
    .setTimestamp();
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("member-count-display")
      .setLabel(`Members now: ${count}`)
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(true),
  );
  return { embeds: [embed], components: [row] };
}

function makeTicketPanel() {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle("Community support")
    .setDescription("Choose the option that best describes your request. A private ticket will be created for you.");
  const menu = new StringSelectMenuBuilder()
    .setCustomId("ticket:create")
    .setPlaceholder("Choose a support category")
    .addOptions(TICKET_TYPES.map((name, index) => ({
      label: name,
      value: String(index),
      description: `Open a ${name.toLowerCase()} ticket`,
    })));
  return { embeds: [embed], components: [new ActionRowBuilder().addComponents(menu)] };
}

function getTicketOwner(topic) {
  if (!topic?.startsWith(TICKET_TOPIC_PREFIX)) return null;
  const ownerId = topic.slice(TICKET_TOPIC_PREFIX.length).split(";")[0];
  return /^\d{17,20}$/.test(ownerId) ? ownerId : null;
}

async function handleTicketCreate(interaction, client) {
  const selected = Number(interaction.values[0]);
  const ticketType = TICKET_TYPES[selected];
  if (!ticketType) {
    await interaction.reply({ content: "That ticket category is not valid.", ephemeral: true });
    return;
  }

  await interaction.deferReply({ ephemeral: true });
  const channel = await interaction.guild.channels.create({
    name: `ticket-${ticketType.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${interaction.user.username.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}`,
    type: ChannelType.GuildText,
    parent: config.ticketCategoryId || undefined,
    topic: `${TICKET_TOPIC_PREFIX}${interaction.user.id};type:${selected}`,
    permissionOverwrites: [
      { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: interaction.user.id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
      },
      {
        id: config.ticketSupportRoleId,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
      },
      {
        id: client.user.id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels],
      },
    ],
  });

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`${ticketType} ticket`)
    .setDescription(`${interaction.user}, please describe your request. The support team will be with you soon.`)
    .addFields({ name: "Category", value: ticketType, inline: true })
    .setTimestamp();
  const closeButton = new ButtonBuilder()
    .setCustomId("ticket:close")
    .setLabel("Close ticket")
    .setStyle(ButtonStyle.Danger);
  await channel.send({
    content: `<@&${config.ticketSupportRoleId}>`,
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(closeButton)],
    allowedMentions: { roles: [config.ticketSupportRoleId] },
  });
  await interaction.editReply({ content: `Your private ticket is ready: ${channel}` });
}

async function handleTicketClose(interaction) {
  const channel = interaction.channel;
  const ownerId = getTicketOwner(channel.topic);
  if (!ownerId) {
    await interaction.reply({ content: "This channel is not a ticket created by this bot.", ephemeral: true });
    return;
  }

  const isOwner = interaction.user.id === ownerId;
  const memberRoles = interaction.member.roles;
  const isSupport = Array.isArray(memberRoles)
    ? memberRoles.includes(config.ticketSupportRoleId)
    : memberRoles?.cache?.has(config.ticketSupportRoleId);
  const canManage = interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);
  if (!isOwner && !isSupport && !canManage) {
    await interaction.reply({ content: "Only the ticket creator or support staff can close this ticket.", ephemeral: true });
    return;
  }

  await channel.permissionOverwrites.edit(ownerId, { SendMessages: false });
  const closedEmbed = new EmbedBuilder()
    .setColor(0x747f8d)
    .setTitle("Ticket closed")
    .setDescription(`Closed by ${interaction.user}. This channel is now read-only for the ticket creator.`)
    .setTimestamp();
  await interaction.message.edit({
    embeds: [closedEmbed],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket:closed").setLabel("Ticket closed").setStyle(ButtonStyle.Secondary).setDisabled(true),
    )],
  });
  await interaction.reply({ content: "Ticket closed.", ephemeral: true });
}

async function handleInteraction(interaction, client) {
  if (interaction.isChatInputCommand() && interaction.commandName === "ticket-panel") {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({ content: "You need Manage Server permission to post a ticket panel.", ephemeral: true });
      return;
    }
    await interaction.channel.send(makeTicketPanel());
    await interaction.reply({ content: "Ticket panel posted.", ephemeral: true });
    return;
  }

  if (interaction.isStringSelectMenu() && interaction.customId === "ticket:create") {
    await handleTicketCreate(interaction, client);
    return;
  }
  if (interaction.isButton() && interaction.customId === "ticket:close") {
    await handleTicketClose(interaction);
  }
}

function startBot(client) {
  client.once("ready", () => {
    console.log(`Discord bot ready as ${client.user.tag}`);
  });
  client.on("guildMemberAdd", async (member) => {
    if (member.guild.id !== config.guildId) return;
    try {
      const channel = await member.guild.channels.fetch(config.welcomeChannelId);
      if (!channel?.isTextBased()) throw new Error(`Welcome channel ${config.welcomeChannelId} is not a text channel.`);
      await channel.send({ embeds: [makeWelcomeEmbed(member)] });
    } catch (error) {
      console.error("Could not send welcome message:", error);
    }
  });
  client.on("guildMemberRemove", async (member) => {
    if (member.guild.id !== config.guildId) return;
    try {
      const channel = await member.guild.channels.fetch(config.leaveChannelId);
      if (!channel?.isTextBased()) throw new Error(`Leave channel ${config.leaveChannelId} is not a text channel.`);
      await channel.send(makeLeaveMessage(member));
    } catch (error) {
      console.error("Could not send leave message:", error);
    }
  });
  client.on("interactionCreate", async (interaction) => {
    try {
      await handleInteraction(interaction, client);
    } catch (error) {
      console.error("Interaction failed:", error);
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction.reply({ content: "Something went wrong while handling that interaction.", ephemeral: true }).catch(console.error);
      } else if (interaction.isRepliable() && interaction.deferred) {
        await interaction.editReply({ content: "Something went wrong while handling that interaction." }).catch(console.error);
      }
    }
  });
}

module.exports = {
  TICKET_TYPES,
  getTicketOwner,
  makeLeaveMessage,
  makeTicketPanel,
  makeWelcomeEmbed,
  startBot,
};
