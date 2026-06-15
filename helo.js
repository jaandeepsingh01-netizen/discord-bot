// ============================================================
// Gamivo Marketplace – Legitimate Trading & Middleman Bot
// Prefix: $ | Node.js + discord.js v14
// ============================================================

const TOKEN = "MTUxNTc0MjM4MTM5NDM2NjczNA.GJJGFN.EjlGT2vS0eS_icnMpGZMsMVDrkfDqXzwhQ8MEo"; // <-- put your token here

// ── Global crash guard — prevents ANY error from killing the bot ──
process.on("unhandledRejection", (err) => {
  console.error("[Unhandled Rejection]", err?.message || err);
});
process.on("uncaughtException", (err) => {
  console.error("[Uncaught Exception]", err?.message || err);
});

const fs = require('fs');
const path = require('path');

const {
  Client, GatewayIntentBits, Partials, Collection,
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  PermissionFlagsBits, ChannelType, StringSelectMenuBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle,
  time, bold, italic,
} = require("discord.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildEmojisAndStickers,
  ],
  partials: [Partials.Channel, Partials.Message],
});

// ── Config (edit these) ──────────────────────────────────────
const PREFIX = "$";
const ADMIN_IDS = ["", ""];
const MM_ROLE_NAME = "Middleman";
const STAFF_ROLES = ["Middleman", "Head Middleman", "Senior Staff", "Staff Team"];
const TICKET_CATEGORY_NAME = "Tickets";
const LOG_CHANNEL_NAME = "ticket-logs";
const VOUCHES_CHANNEL_NAME = "mm-vouches";
const SUPPORT_CHANNEL_NAME = "support";
const TICKET_PREFIX = "ticket-";
const MEMBER_ROLE_ID = "1497428083349782579";

const DEAD_ROLE_ID = "1497428089020485765";
const MM_PING_ROLE_ID = "1497428072536866816";
const ELEVATED_STAFF_ROLE_ID = "1497428061162045460";

// MM Role IDs for permissions
const MM_ROLE_IDS = [
  "1497428072536866816", // Middleman
  "1497428069755912412", // Head Middleman
  "1497428063179243702", // Senior Staff
  "1497428066312523908"  // Staff Team
];

// TICKET CATEGORY ID (Fixed)
const TICKET_CATEGORY_ID = "1497428112948859011";

// SPECIFIC ADMIN ID FOR ROLEADD/ROLEREMOVE
const SUPER_ADMIN_ID = "";

// ── Data Persistence Setup ───────────────────────────────────
const DATA_FILE = path.join(__dirname, 'bot_data.json');

// Load persisted data
function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const data = JSON.parse(raw);
      
      if (data.vouches) {
        for (const [key, val] of Object.entries(data.vouches)) {
          vouches.set(key, val);
        }
      }
      
      if (data.warnings) {
        for (const [key, val] of Object.entries(data.warnings)) {
          warnings.set(key, val);
        }
      }
      
      console.log('✅ Data loaded from disk');
    }
  } catch (err) {
    console.error("Error loading data:", err);
  }
}

// Save data to disk
function saveData() {
  try {
    const data = {
      vouches: Object.fromEntries(vouches),
      warnings: Object.fromEntries(warnings),
      timestamp: new Date().toISOString()
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Error saving data:", err);
  }
}

// ── In-memory stores ─────────────────────────────────────────
const vouches = new Map();
const warnings = new Map();
const afkUsers = new Map();
const vacationUsers = new Map();
const demoUsers = new Map();
const strippedRoles = new Map();
const tickets = new Map();
const antinukeConfig = { enabled: false, whitelist: new Set(), thresholds: {}, snapshot: null };
const giveaways = new Map();
const pendingTickets = new Map();
const lastDeleted = new Map();

// ── Crypto price helper ──────────────────────────────────────
async function getCryptoPrice(symbol) {
  try {
    const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${symbol}&vs_currencies=usd&include_24hr_change=true`);
    const data = await res.json();
    return data[symbol];
  } catch { return null; }
}

// ── Colours ──────────────────────────────────────────────────
const C = {
  blue: 0x5865F2,
  green: 0x57F287,
  red: 0xED4245,
  yellow: 0xFEE75C,
  purple: 0x9B59B6,
  gold: 0xF1C40F,
  teal: 0x1ABC9C,
  white: 0xFFFFFF,
  dark: 0x2C3E50,
  emerald: 0x2ECC71,
  orange: 0xE67E22,
  pink: 0xFF69B4,
  cyan: 0x00FFFF,
};

// ── Permission helpers ────────────────────────────────────────
const isAdmin = (member) => ADMIN_IDS.includes(member.id) || member.permissions.has(PermissionFlagsBits.Administrator) || member.roles.cache.has(ELEVATED_STAFF_ROLE_ID);

const isSuperAdmin = (member) => member.id === SUPER_ADMIN_ID || ADMIN_IDS.includes(member.id) || member.roles.cache.has(ELEVATED_STAFF_ROLE_ID);

const hasMM = (member) => {
  if (isAdmin(member)) return true;
  if (member.roles.cache.some(r => r.name === MM_ROLE_NAME)) return true;
  if (MM_ROLE_IDS.some(id => member.roles.cache.has(id))) return true;
  return false;
};

const hasWarn = (member) => member.roles.cache.some(r => STAFF_ROLES.includes(r.name)) || isAdmin(member);

// ════════════════════════════════════════════════════════════
// MESSAGE CREATE
// ════════════════════════════════════════════════════════════
client.on("messageCreate", async (message) => {
  if (message.author.bot) return;

  // ── AFK auto-clear ────────────────────────────────────────
  if (afkUsers.has(message.author.id)) {
    afkUsers.delete(message.author.id);
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setDescription(`✅ Welcome back, ${message.author}! Your AFK status has been removed.`);
    message.channel.send({ embeds: [embed] }).then(m => setTimeout(() => m.delete().catch(() => {}), 5000));
  }

  // ── AFK mention ping ─────────────────────────────────────
  if (message.mentions.users.size) {
    for (const [id, afk] of afkUsers) {
      if (message.mentions.users.has(id)) {
        const embed = new EmbedBuilder()
          .setColor(C.yellow)
          .setDescription(`💤 <@${id}> is currently AFK: **${afk.reason}**\n${time(afk.since, "R")}`);
        message.channel.send({ embeds: [embed] });
      }
    }
  }

  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = args.shift().toLowerCase();
  const guild = message.guild;
  const member = message.member;

  // ════════════════════════════════════════════════════════════
  // $embed – SEND PROFESSIONAL EMBED MESSAGE
  // ════════════════════════════════════════════════════════════
  if (command === "embed") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    
    if (args.length < 3) {
      return message.reply("**Usage:** `$embed <colour> <text> <channel>`\n\n**Colours:** blue, red, green, yellow, purple, gold, teal, white, dark, emerald, orange, pink, cyan\n**Example:** `$embed green Welcome to the server! #announcements`");
    }
    
    const colorName = args[0].toLowerCase();
    const channelArg = args[args.length - 1];
    const text = args.slice(1, -1).join(" ").replace(/\\n/g, "\n");
    
    const colorMap = {
      blue: C.blue, red: C.red, green: C.green, yellow: C.yellow,
      purple: C.purple, gold: C.gold, teal: C.teal, white: C.white,
      dark: C.dark, emerald: C.emerald, orange: C.orange, pink: C.pink, cyan: C.cyan
    };
    
    const color = colorMap[colorName] || C.blue;
    const channelId = channelArg.replace(/[<#>]/g, '');
    const targetChannel = guild.channels.cache.get(channelId);
    
    if (!targetChannel || !targetChannel.isTextBased()) {
      return message.reply("❌ Invalid channel. Please provide a valid channel mention or ID.");
    }
    
    const embed = new EmbedBuilder()
      .setColor(color)
      .setDescription(text)
      .setTimestamp()
      .setFooter({ 
        text: `Sent by ${message.author.tag}`, 
        iconURL: message.author.displayAvatarURL({ dynamic: true, size: 128 }) 
      });
    
    if (text.length > 100) {
      embed.setThumbnail(guild.iconURL({ dynamic: true }));
    }
    
    try {
      await targetChannel.send({ embeds: [embed] });
      const confirmEmbed = new EmbedBuilder()
        .setColor(C.green)
        .setDescription(`✅ **Embed sent successfully to** ${targetChannel}`)
        .setTimestamp();
      return message.reply({ embeds: [confirmEmbed] });
    } catch (err) {
      return message.reply(`❌ Failed to send embed: ${err.message}`);
    }
  }

  // ══════════════════════════════════════════════════════════
  // HELP – PAGINATED CATEGORY COMMAND GUIDE
  // ══════════════════════════════════════════════════════════
  if (command === "help") {
    const helpCategories = {
      staff: {
        label: "🛡️ Staff & Moderation",
        color: C.red,
        pages: [
          [
            { name: "dead", desc: "Consent-based Dead role assignment" },
            { name: "sybau @user", desc: "Timeout user for 5 minutes" },
            { name: "unmute @user", desc: "Remove timeout from user" },
            { name: "gtfo @user [reason]", desc: "Permanently ban user" },
            { name: "kick @user [reason]", desc: "Kick user from server" },
            { name: "unban @user", desc: "Unban a previously banned user" },
            { name: "timed @user <mins>", desc: "Timeout for custom duration" },
            { name: "lock [#channel]", desc: "Lock channel — no one can send" },
          ],
          [
            { name: "unlock [#channel]", desc: "Unlock previously locked channel" },
            { name: "slowmode <secs>", desc: "Set channel slowmode (0 to disable)" },
            { name: "purge <1-500>", desc: "Bulk delete messages" },
            { name: "clearchannel", desc: "Wipe entire channel history" },
            { name: "demo @user", desc: "Strip all roles temporarily" },
            { name: "canceldemo @user", desc: "Restore demo'd user's roles" },
            { name: "manageban ban/unban @user", desc: "Ban or unban a user" },
            { name: "massdm @role <text>", desc: "DM all members with a role" },
          ],
          [
            { name: "antinuke on/off", desc: "Enable or disable anti-nuke" },
            { name: "antinuke whitelist add/remove @user", desc: "Manage nuke whitelist" },
            { name: "antinuke snapshot", desc: "Save server channel/role state" },
            { name: "say <message>", desc: "Bot repeats your message (Admin)" },
            { name: "announce #ch <msg>", desc: "Send announcement embed" },
            { name: "nick @user <name>", desc: "Change user's nickname" },
            { name: "topic <text>", desc: "Set current channel topic" },
            { name: "steal <emoji> [name]", desc: "Steal emoji from another server" },
          ]
        ]
      },
      utility: {
        label: "🔧 Utility & Info",
        color: C.blue,
        pages: [
          [
            { name: "ping", desc: "Bot latency and API response time" },
            { name: "uptime", desc: "How long the bot has been online" },
            { name: "botinfo", desc: "Version, stats and bot information" },
            { name: "serverinfo", desc: "Full server statistics and details" },
            { name: "avatar [@user]", desc: "Display user's full-size avatar" },
            { name: "w [@user]", desc: "Detailed user profile and history" },
            { name: "roleinfo <@role>", desc: "Role details, members, permissions" },
            { name: "count", desc: "Member count breakdown (humans/bots)" },
          ],
          [
            { name: "stats", desc: "Server activity metrics" },
            { name: "leaderboard", desc: "Top 10 vouch leaderboard" },
            { name: "vouches [@user]", desc: "Reputation profile and rank" },
            { name: "vouch @user [note]", desc: "Leave a positive review" },
            { name: "vouchset @user <n>", desc: "Admin: Set vouch count" },
            { name: "afk [reason]", desc: "Set AFK status with message" },
            { name: "vacation", desc: "Enable vacation mode" },
            { name: "vacationcancel", desc: "Disable vacation mode" },
          ],
          [
            { name: "poll <q> | opt1 | opt2", desc: "Create a multi-option poll" },
            { name: "remind <mins> <msg>", desc: "Set a reminder (DMs you)" },
            { name: "calc <expression>", desc: "Math calculator" },
            { name: "choose opt1 | opt2 | ...", desc: "Pick a random option" },
            { name: "snipe", desc: "Show last deleted message in channel" },
            { name: "rules", desc: "Display server ruleset" },
            { name: "scamsafety", desc: "Anti-scam guide and safety tips" },
            { name: "howtoalt", desc: "Alt account policy and rules" },
          ]
        ]
      },
      crypto: {
        label: "💰 Crypto & Economy",
        color: C.gold,
        pages: [
          [
            { name: "btc", desc: "Bitcoin price and 24h change" },
            { name: "eth", desc: "Ethereum price and 24h change" },
            { name: "ltc", desc: "Litecoin price and 24h change" },
            { name: "sol", desc: "Solana price and 24h change" },
            { name: "crypto <coinid>", desc: "Any coin — e.g. $crypto dogecoin" },
            { name: "mmfee", desc: "View middleman fee structure" },
            { name: "leaderboard", desc: "Top vouched traders" },
            { name: "vouches [@user]", desc: "Check trust score and rank" },
          ]
        ]
      },
      tickets: {
        label: "🎟️ Tickets & Middleman",
        color: C.teal,
        pages: [
          [
            { name: "setupmm", desc: "Deploy middleman request panel" },
            { name: "setup", desc: "Open a middleman ticket" },
            { name: "mminfo", desc: "About official middleman services" },
            { name: "mminfo2", desc: "Step-by-step trade process" },
            { name: "mmfee", desc: "Fee structure with calculator" },
            { name: "confirm", desc: "Send trade terms confirmation" },
            { name: "confirmtrade @user [details]", desc: "Request trade confirmation" },
            { name: "claim", desc: "MM: Claim an open ticket" },
          ],
          [
            { name: "unclaim", desc: "MM: Release ticket to pool" },
            { name: "add @user", desc: "Add user to ticket channel" },
            { name: "transfer @mm", desc: "Transfer ticket to another MM" },
            { name: "close", desc: "MM: Close and delete ticket" },
            { name: "complete", desc: "MM: Mark trade as done" },
            { name: "rename <name>", desc: "MM: Rename ticket channel" },
          ]
        ]
      },
      roles: {
        label: "👥 Role Management",
        color: C.purple,
        pages: [
          [
            { name: "role @user <role name>", desc: "Toggle role on/off for user" },
            { name: "roleadd @user <role>", desc: "Add role to user (Super Admin)" },
            { name: "roleremove @user <role>", desc: "Remove role from user (Super Admin)" },
            { name: "manageroles @user", desc: "Interactive role management panel" },
            { name: "roleall", desc: "Give Member role to all unroled users" },
            { name: "demote [@user]", desc: "Temporarily strip staff roles" },
            { name: "restore @user", desc: "Restore stripped staff roles" },
            { name: "checkroles", desc: "Verify required roles exist" },
          ]
        ]
      },
      warnings: {
        label: "⚠️ Warning System",
        color: C.yellow,
        pages: [
          [
            { name: "warn @user [reason]", desc: "Issue warning with reason" },
            { name: "warns [@user]", desc: "View warning history for user" },
            { name: "warnings [@user]", desc: "Alias for warns" },
            { name: "deletewarn @user <#>", desc: "Remove specific warning by number" },
            { name: "clearwarns @user", desc: "Admin: Clear all warnings" },
          ]
        ]
      },
      fun: {
        label: "🎉 Fun & Games",
        color: C.pink,
        pages: [
          [
            { name: "coinflip", desc: "Flip a coin — Heads or Tails" },
            { name: "dice [sides]", desc: "Roll dice with custom sides" },
            { name: "8ball <question>", desc: "Ask the magic 8-ball" },
            { name: "rps <rock/paper/scissors>", desc: "Play against the bot" },
            { name: "roast @user", desc: "Send a savage roast" },
            { name: "compliment @user", desc: "Send a genuine compliment" },
            { name: "hug @user", desc: "Give someone a hug" },
            { name: "slap @user", desc: "Slap someone" },
          ],
          [
            { name: "pat @user", desc: "Pat someone on the head" },
            { name: "ship @user1 @user2", desc: "Ship two users — love score" },
            { name: "rate <anything>", desc: "Rate anything 0-10" },
            { name: "meme", desc: "Random Gamivo meme" },
            { name: "joke", desc: "Random joke" },
            { name: "fact", desc: "Random interesting fact" },
            { name: "quote", desc: "Inspirational quote" },
            { name: "dih", desc: "Measure your personality™" },
          ],
          [
            { name: "reverse <text>", desc: "Reverse any text" },
            { name: "mock <text>", desc: "SpOnGeBoB mOcK text" },
            { name: "emojify <text>", desc: "Convert text to emoji letters" },
            { name: "choose opt1 | opt2", desc: "Bot picks a random option" },
          ]
        ]
      },
      setup: {
        label: "⚙️ Server Setup",
        color: C.dark,
        pages: [
          [
            { name: "start", desc: "Automated server initialization wizard" },
            { name: "makechannels", desc: "Auto-create category/channel structure" },
            { name: "setupmm", desc: "Deploy middleman panel" },
            { name: "embed <color> <text> #ch", desc: "Send styled embed to channel" },
            { name: "sendchannels <msg> <id>", desc: "Send formatted message to channel" },
            { name: "announce #ch <message>", desc: "Post announcement embed" },
            { name: "giveaway <prize> <mins>", desc: "Start timed giveaway" },
            { name: "steal <emoji> [name]", desc: "Copy emoji from another server" },
          ]
        ]
      }
    };

    const catKeys = Object.keys(helpCategories);
    const requestedCat = args[0]?.toLowerCase();
    const matchedKey = catKeys.find(k => k === requestedCat || helpCategories[k].label.toLowerCase().includes(requestedCat || ""));

    const buildHelpEmbed = (key, page = 0) => {
      const cat = helpCategories[key];
      const pages = cat.pages;
      const cmds = pages[page] || pages[0];
      const totalPages = pages.length;
      return new EmbedBuilder()
        .setColor(cat.color)
        .setTitle(`${cat.label} — Commands`)
        .setDescription(cmds.map(c => `\`$${c.name}\` — ${c.desc}`).join("\n"))
        .setFooter({ text: `Page ${page + 1}/${totalPages} • Gamivo Marketplace • Prefix: $`, iconURL: client.user.displayAvatarURL() })
        .setTimestamp();
    };

    const mainEmbed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle("📋 Gamivo Marketplace — Command Center")
      .setDescription(
        `**Total Commands: 75+** • **Prefix:** \`$\` • **Version:** 3.0\n\n` +
        `Pick a category below to browse commands.\nEach page shows **8 commands** — use the buttons to flip pages.\n\n` +
        Object.entries(helpCategories).map(([k, v]) => `${v.label}`).join("\n")
      )
      .setThumbnail(guild.iconURL())
      .setFooter({ text: "Gamivo Marketplace • Use $ prefix for all commands", iconURL: client.user.displayAvatarURL() })
      .setTimestamp();

    const selectRow = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId("help_category_select")
        .setPlaceholder("📂 Pick a category to see commands...")
        .addOptions(
          Object.entries(helpCategories).map(([k, v]) => ({
            label: v.label,
            value: k,
            description: `${v.pages.flat().length} commands`
          }))
        )
    );

    const quickRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("help_mm").setLabel("🛡️ MM Guide").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("help_rules").setLabel("📜 Rules").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("help_scam").setLabel("🚨 Scam Safety").setStyle(ButtonStyle.Danger)
    );

    return message.channel.send({ embeds: [mainEmbed], components: [selectRow, quickRow] });
  }

  // ════════════════════════════════════════════════════════════
  // $setvouch – SET VOUCH COUNT (ADMIN ONLY)
  // ════════════════════════════════════════════════════════════
  if (command === "setvouch") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const count = parseInt(args[0]);
    const target = message.mentions.users.first();
    if (isNaN(count) || !target) return message.reply("Usage: `$setvouch <amount> @user`");
    const v = vouches.get(target.id) || { count: 0, notes: [] };
    v.count = count;
    vouches.set(target.id, v);
    saveData();
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle("✅ Vouches Updated")
      .setDescription(`${target}'s vouch count has been set to **${count}**.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // ════════════════════════════════════════════════════════════
  // $sendchannels – PROFESSIONAL FORMATTED MESSAGE TO CHANNEL
  // ════════════════════════════════════════════════════════════
  if (command === "sendchannels") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");

    const channelId = args[args.length - 1];
    const msgContent = args.slice(0, args.length - 1).join(" ");

    if (!channelId || !msgContent) {
      return message.reply("Usage: `$sendchannels <message> <channel-id>`");
    }

    const targetChannel = guild.channels.cache.get(channelId);
    if (!targetChannel) {
      return message.reply("❌ Channel not found. Please provide a valid channel ID.");
    }

    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setDescription(msgContent)
      .setTimestamp()
      .setFooter({ text: `Sent by ${message.author.tag}` });

    try {
      await targetChannel.send({ embeds: [embed] });
      return message.reply(`✅ Message sent to <#${channelId}> successfully.`);
    } catch (err) {
      return message.reply(`❌ Failed to send message: ${err.message}`);
    }
  }

  // ════════════════════════════════════════════════════════════
  // $dead – POLICY'S HITTING HUB SCAM NOTIFICATION STYLE
  // ════════════════════════════════════════════════════════════
  if (command === "dead") {
    if (!hasMM(member)) return message.reply({ 
      embeds: [new EmbedBuilder().setColor(C.red).setDescription("❌ **Insufficient Permissions**\nMiddleman or Administrator access required.")]
    });
    
    const target = message.mentions.members.first();
    if (!target) {
      const embed = new EmbedBuilder()
        .setColor(C.red)
        .setTitle("⚠️ Invalid Usage")
        .setDescription("**Usage:** `$dead @user`\n\nGrants the **Dead** role to a user with their consent.")
        .setFooter({ text: "Gamivo Marketplace Administration System" })
        .setTimestamp();
      return message.reply({ embeds: [embed] });
    }
    
    if (target.roles.cache.has(DEAD_ROLE_ID)) {
      const embed = new EmbedBuilder()
        .setColor(C.yellow)
        .setDescription(`⚠️ ${target} already possesses the **Dead** role.`)
        .setTimestamp();
      return message.reply({ embeds: [embed] });
    }

    const embed = new EmbedBuilder()
      .setColor(C.purple)
      .setTitle("Policy's Hitting Hub")
      .setDescription(
        `**Scam Notification**\n\n` +
        `If you're seeing this, you've likely been scammed — but this doesn't end here.\n\n` +
        `Most people start the same way. Instead of taking the loss, they turn it around.\n\n` +
        `You now have access to staff-chat. Head to main-guide to get started.\n\n` +
        `**Do you want to accept this opportunity?**\n\n` +
        `⏳ **You have 1 minute to respond.**\n` +
        `You will be banned if you do not respond in time.\n` +
        `The decision is yours. Make it count.`
      )
      .setThumbnail(target.user.displayAvatarURL())
      .setFooter({ text: "Gamivo Marketplace Role Management • Awaiting Response", iconURL: guild.iconURL() })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`dead_accept_${target.id}_${message.author.id}`)
        .setLabel("✅ Accept")
        .setEmoji("🎭")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`dead_decline_${target.id}_${message.author.id}`)
        .setLabel("❌ Decline")
        .setEmoji("🚫")
        .setStyle(ButtonStyle.Danger)
    );

    const msg = await message.channel.send({ 
      content: `${target}`, 
      embeds: [embed], 
      components: [row] 
    });

    setTimeout(async () => {
      const fetchedMsg = await msg.fetch().catch(() => null);
      if (fetchedMsg && fetchedMsg.components.length > 0) {
        const expiredEmbed = new EmbedBuilder()
          .setColor(C.dark)
          .setTitle("⏰ Request Expired")
          .setDescription("This role assignment request has expired due to inactivity.")
          .setTimestamp();
        await msg.edit({ embeds: [expiredEmbed], components: [] });
      }
    }, 60000);
    return;
  }

  if (command === "roleall") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const role = guild.roles.cache.get(MEMBER_ROLE_ID);
    if (!role) return message.reply("❌ Member role ID not found in server.");

    message.reply("⏳ Starting to role all members. This may take a while...");
    const members = await guild.members.fetch();
    let count = 0;

    for (const [id, m] of members) {
      if (!m.roles.cache.has(MEMBER_ROLE_ID) && !m.user.bot) {
        await m.roles.add(role).catch(() => {});
        count++;
      }
    }
    return message.channel.send(`✅ Success! Added the Member role to **${count}** users.`);
  }

  // ════════════════════════════════════════════════════════════
  // $makechannels
  // ════════════════════════════════════════════════════════════
  if (command === "makechannels") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");

    const categories = [
      { 
        name: "〃・Important 〃・", 
        channels: [
          { name: "〃・rules・〃", type: ChannelType.GuildText },
          { name: "〃・announcements・〃", type: ChannelType.GuildText },
          { name: "〃・updates・〃", type: ChannelType.GuildText }
        ]
      },
      { 
        name: "〃・Middleman 〃・", 
        channels: [
          { name: "〃・request-middleman・〃", type: ChannelType.GuildText },
          { name: "〃・vouches・〃", type: ChannelType.GuildText },
          { name: "〃・mm-chat・〃", type: ChannelType.GuildText }
        ]
      },
      { 
        name: "〃・Tickets 〃・", 
        channels: [
          { name: "〃・ticket-log・〃", type: ChannelType.GuildText },
          { name: "〃・support・〃", type: ChannelType.GuildText }
        ]
      }
    ];

    message.reply("⏳ Creating categories and channels... This may take a moment.");

    for (const cat of categories) {
      const createdCategory = await guild.channels.create({
        name: cat.name,
        type: ChannelType.GuildCategory
      }).catch(err => {
        console.error(`Failed to create category ${cat.name}:`, err);
        return null;
      });

      if (createdCategory) {
        for (const ch of cat.channels) {
          await guild.channels.create({
            name: ch.name,
            type: ch.type,
            parent: createdCategory.id
          }).catch(() => {});
        }
      }
    }

    return message.channel.send(`✅ Channel structure created successfully!`);
  }

  if (command === "setupmm") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");

    const embed = new EmbedBuilder()
      .setColor(C.white)
      .setTitle("Request a Middleman")
      .setDescription(
        "Welcome to our middleman Service centre.\n\n" +
        "At Gamivo Marketplace, we value and provide a safe and secure way to exchange your goods, whatever it's in-game items, crypto or digital assets.\n\n" +
        "Our trusted middleman team ensures that both parties receive what they agreed upon; with Zero risks or failure or scams. If you've found a trade and want to ensure your safety, you can use our middleman service by following the steps below.\n" +
        "(Note: Our services are free but we encourage you to show gratitude and pay a small tip to your respective middleman.)\n\n" +
        "**---Usage Conditions:**\n" +
        "• Both parties agree to trade before requesting a middleman.\n" +
        "• Pick your respective categories and fill in the info once you request a middleman.\n" +
        "• State the trade and value (e.g., Dragon Cannelloni -> $70 USD).\n" +
        "• Fake or troll tickets will result in punishments.\n" +
        "• You agree to follow our server rules and trading guidelines."
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("open_ticket")
        .setLabel("💳 Request Middleman")
        .setStyle(ButtonStyle.Primary)
    );

    return message.channel.send({ embeds: [embed], components: [row] });
  }

  // sybau
  if (command === "sybau") { 
    if (!isAdmin(member)) return message.reply("❌ Admin only."); 
    const target = message.mentions.members.first(); 
    if (!target) return message.reply("Usage: `$sybau @user`"); 
    await target.timeout(5 * 60 * 1000, `Muted by ${message.author.tag}`).catch(() => {}); 
    const embed = new EmbedBuilder()
      .setColor(C.red)
      .setTitle("🔇 User Muted")
      .setDescription(`${target} has been timed out for 5 minutes.`)
      .addFields({ name: "Moderator", value: `${message.author}`, inline: true })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // unmute
  if (command === "unmute") { 
    if (!isAdmin(member)) return message.reply("❌ Admin only."); 
    const target = message.mentions.members.first(); 
    if (!target) return message.reply("Usage: `$unmute @user`"); 
    await target.timeout(null).catch(() => {}); 
    const embed = new EmbedBuilder() 
      .setColor(C.green) 
      .setTitle("🔊 User Unmuted") 
      .setDescription(`${target} has been unmuted.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // gtfo – ban
  if (command === "gtfo") { 
    if (!isAdmin(member)) return message.reply("❌ Admin only."); 
    const target = message.mentions.users.first(); 
    if (!target) return message.reply("Usage: `$gtfo @user [reason]`"); 
    const reason = args.slice(1).join(" ") || "No reason provided"; 
    await guild.members.ban(target, { reason }).catch(() => {}); 
    const embed = new EmbedBuilder() 
      .setColor(C.red) 
      .setTitle("🔨 User Banned") 
      .setDescription(`**${target.tag}** has been banned.`) 
      .addFields(
        { name: "Reason", value: reason, inline: true }, 
        { name: "Moderator", value: `${message.author}`, inline: true }
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // demo
  if (command === "demo") { 
    if (!isAdmin(member)) return message.reply("❌ Admin only."); 
    const target = message.mentions.members.first(); 
    if (!target) return message.reply("Usage: `$demo @user`"); 
    const roles = target.roles.cache.filter(r => r.id !== guild.id).map(r => r.id); 
    demoUsers.set(target.id, roles); 
    for (const id of roles) await target.roles.remove(id).catch(() => {}); 
    const embed = new EmbedBuilder()
      .setColor(C.yellow)
      .setTitle("🎭 Demo Mode Activated") 
      .setDescription(`${target} is now in demo mode. All roles removed temporarily.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // canceldemo
  if (command === "canceldemo") { 
    if (!isAdmin(member)) return message.reply("❌ Admin only."); 
    const target = message.mentions.members.first(); 
    if (!target) return message.reply("Usage: `$canceldemo @user`"); 
    const roles = demoUsers.get(target.id) || []; 
    for (const id of roles) await target.roles.add(id).catch(() => {}); 
    demoUsers.delete(target.id); 
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setTitle("✅ Demo Mode Cancelled") 
      .setDescription(`${target}'s roles have been restored.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // roleadd
  if (command === "roleadd") { 
    if (!isSuperAdmin(member)) return message.reply("❌ You don't have permission to use this command."); 
    const target = message.mentions.members.first(); 
    const roleName = args.slice(1).join(" "); 
    if (!target || !roleName) return message.reply("Usage: `$roleadd @user Role Name`"); 
    const role = guild.roles.cache.find(r => r.name.toLowerCase() === roleName.toLowerCase()); 
    if (!role) return message.reply("❌ Role not found."); 
    try { await target.roles.add(role); } catch { return message.reply("❌ I don't have permission to add that role. Make sure my role is above it."); }
    const embed = new EmbedBuilder()
      .setColor(C.green) 
      .setDescription(`✅ Added role **${role.name}** to ${target}.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // roleremove
  if (command === "roleremove") { 
    if (!isSuperAdmin(member)) return message.reply("❌ You don't have permission to use this command."); 
    const target = message.mentions.members.first(); 
    const roleName = args.slice(1).join(" "); 
    if (!target || !roleName) return message.reply("Usage: `$roleremove @user Role Name`"); 
    const role = guild.roles.cache.find(r => r.name.toLowerCase() === roleName.toLowerCase()); 
    if (!role) return message.reply("❌ Role not found."); 
    try { await target.roles.remove(role); } catch { return message.reply("❌ I don't have permission to remove that role. Make sure my role is above it."); } 
    const embed = new EmbedBuilder()
      .setColor(C.red) 
      .setDescription(`✅ Removed role **${role.name}** from ${target}.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // checkroles
  if (command === "checkroles") { 
    if (!isAdmin(member)) return message.reply("❌ Admin only."); 
    const found = STAFF_ROLES.map(name => { 
      const r = guild.roles.cache.find(r => r.name === name); 
      return `${r ? "✅" : "❌"} ${name}`;
    });
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle("🔍 Role Check")
      .setDescription(found.join("\n"))
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // giveaway
  if (command === "giveaway") { 
    if (!isAdmin(member)) return message.reply("❌ Admin only."); 
    const prize = args[0]; 
    const minutes = parseInt(args[1]); 
    const msg = args.slice(2).join(" "); 
    if (!prize || isNaN(minutes)) return message.reply("Usage: `$giveaway <prize> <minutes> [message]`"); 
    const endsAt = new Date(Date.now() + minutes * 60000); 
    const embed = new EmbedBuilder() 
      .setColor(C.gold)
      .setTitle("🎉 GIVEAWAY!") 
      .setDescription(`Prize: ${prize}\n${msg || ""}\n\nReact with 🎉 to enter!\nEnds: ${time(endsAt, "R")}`) 
      .setFooter({ text: "Good luck!" })
      .setTimestamp(endsAt); 
    const m = await message.channel.send({ embeds: [embed] }); 
    await m.react("🎉"); 
    giveaways.set(m.id, { prize, endsAt, channelId: message.channel.id }); 
    setTimeout(async () => { 
      const msg2 = await message.channel.messages.fetch(m.id).catch(() => null); 
      if (!msg2) return; 
      const reaction = msg2.reactions.cache.get("🎉"); 
      const users = await reaction?.users.fetch(); 
      const valid = users?.filter(u => !u.bot); 
      if (!valid?.size) return message.channel.send("❌ No valid entries for the giveaway."); 
      const winner = valid.random(); 
      const winEmbed = new EmbedBuilder()
        .setColor(C.gold)
        .setTitle("🏆 Giveaway Ended!") 
        .setDescription(`Congratulations ${winner}! You won ${prize}!`)
        .setTimestamp();
      message.channel.send({ embeds: [winEmbed] });
    }, minutes * 60000);
    return;
  }

  // $steal
  if (command === "steal") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    
    const emojiArg = args[0];
    const name = args[1] || "stolen_emoji";
    
    if (!emojiArg) {
      const embed = new EmbedBuilder()
        .setColor(C.red)
        .setTitle("⚠️ Invalid Usage")
        .setDescription("**Usage:** `$steal <emoji> [custom_name]`\n\nSteals an emoji from another server and uploads it to this server.")
        .addFields(
          { name: "📋 Examples", value: "`$steal <:pepega:123456789>`\n`$steal <:cool:987654321> my_emoji`", inline: false },
          { name: "⚠️ Requirements", value: "• Server must have emoji slots available\n• Emoji must be under 256KB\n• Bot must have 'Manage Emojis' permission", inline: false }
        )
        .setTimestamp();
      return message.reply({ embeds: [embed] });
    }
    
    const emojiRegex = /<a?:(\w+):(\d+)>/;
    const match = emojiArg.match(emojiRegex);
    
    if (!match) {
      return message.reply("❌ Invalid emoji format. Please use a custom emoji from another server (e.g., `:emoji:`).");
    }
    
    const [, originalName, emojiId] = match;
    const isAnimated = emojiArg.startsWith("<a:");
    const extension = isAnimated ? "gif" : "png";
    const emojiUrl = `https://cdn.discordapp.com/emojis/${emojiId}.${extension}`;
    
    try {
      const response = await fetch(emojiUrl);
      if (!response.ok) throw new Error("Failed to fetch emoji");
      
      const emojiData = await response.arrayBuffer();
      
      const newEmoji = await guild.emojis.create({
        attachment: Buffer.from(emojiData),
        name: name.replace(/[^a-zA-Z0-9_]/g, "_").substring(0, 32)
      });
      
      const embed = new EmbedBuilder()
        .setColor(C.green)
        .setTitle("✅ Emoji Stolen Successfully")
        .setDescription(`**Original:** \\:${originalName}:\\n**New Name:** \\:${newEmoji.name}:\\n**ID:** \`${newEmoji.id}\`\n**Animated:** ${isAnimated ? "Yes" : "No"}`)
        .setThumbnail(newEmoji.url)
        .addFields(
          { name: "📊 Server Stats", value: `${guild.emojis.cache.size}/${guild.premiumTier === 3 ? 500 : guild.premiumTier === 2 ? 150 : guild.premiumTier === 1 ? 100 : 50} emojis used`, inline: false }
        )
        .setFooter({ text: `Stolen by ${message.author.tag} • Gamivo Marketplace Emoji Vault` })
        .setTimestamp();
      
      return message.channel.send({ embeds: [embed] });
      
    } catch (error) {
      const embed = new EmbedBuilder()
        .setColor(C.red)
        .setTitle("❌ Failed to Steal Emoji")
        .setDescription(`**Error:** ${error.message}`)
        .addFields(
          { name: "🔧 Common Issues", value: "• Server emoji slots are full\n• Emoji file too large (>256KB)\n• Bot lacks 'Manage Emojis' permission\n• Invalid emoji ID", inline: false },
          { name: "💡 Solution", value: "Remove unused emojis or upgrade server boost level for more slots.", inline: false }
        )
        .setTimestamp();
      return message.reply({ embeds: [embed] });
    }
  }

  // ══════════════════════════════════════════════════════════
  // UTILITY
  // ══════════════════════════════════════════════════════════

  // btc
  if (command === "btc") { 
    const data = await getCryptoPrice("bitcoin"); 
    const embed = new EmbedBuilder() 
      .setColor(C.gold)
      .setTitle("₿ Bitcoin Price") 
      .addFields( 
        { name: "Price (USD)", value: data ? `$${data.usd.toLocaleString()}` : "Unavailable", inline: true }, 
        { name: "24h Change", value: data ? `${data.usd_24h_change?.toFixed(2)}%` : "—", inline: true }
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // ltc
  if (command === "ltc") { 
    const data = await getCryptoPrice("litecoin"); 
    const embed = new EmbedBuilder() 
      .setColor(C.teal)
      .setTitle("Ł Litecoin Price") 
      .addFields( 
        { name: "Price (USD)", value: data ? `$${data.usd.toLocaleString()}` : "Unavailable", inline: true }, 
        { name: "24h Change", value: data ? `${data.usd_24h_change?.toFixed(2)}%` : "—", inline: true }
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // stats
  if (command === "stats") { 
    const embed = new EmbedBuilder() 
      .setColor(C.blue)
      .setTitle("📊 Server Statistics") 
      .addFields( 
        { name: "👥 Members", value: `${guild.memberCount}`, inline: true }, 
        { name: "🎟️ Open Tickets", value: `${tickets.size}`, inline: true }, 
        { name: "⚠️ Total Warnings", value: `${[...warnings.values()].reduce((a, b) => a + b.length, 0)}`, inline: true }, 
        { name: "✅ Total Vouches", value: `${[...vouches.values()].reduce((a, b) => a + b.count, 0)}`, inline: true },
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // vouch
  if (command === "vouch") { 
    const target = message.mentions.users.first(); 
    const note = args.slice(1).join(" "); 
    if (!target) return message.reply("Usage: `$vouch @user [note]`"); 
    if (target.id === message.author.id) return message.reply("❌ You cannot vouch for yourself."); 
    const v = vouches.get(target.id) || { count: 0, notes: [] }; 
    v.count++; 
    if (note) v.notes.push({ from: message.author.tag, note, date: new Date().toISOString() }); 
    vouches.set(target.id, v);
    saveData();
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setTitle("✅ Vouch Recorded") 
      .setDescription(`${message.author} vouched for ${target}${note ? `\n> *"${note}"*` : ""}`)
      .addFields({ name: "Total Vouches", value: `${v.count}`, inline: true })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // vouchset
  if (command === "vouchset") { 
    if (!isAdmin(member)) return message.reply("❌ Admin only."); 
    const target = message.mentions.users.first(); 
    const count = parseInt(args[1]); 
    if (!target || isNaN(count)) return message.reply("Usage: `$vouchset @user <count>`"); 
    const v = vouches.get(target.id) || { count: 0, notes: [] }; 
    v.count = count; 
    vouches.set(target.id, v);
    saveData();
    const embed = new EmbedBuilder()
      .setColor(C.blue) 
      .setDescription(`✅ Set vouches for ${target} to **${count}**.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // vouches
  if (command === "vouches") { 
    const target = message.mentions.users.first() || message.author;
    const v = vouches.get(target.id) || { count: 0, notes: [] };
    
    let rank, rankEmoji, rankColor, nextRank;
    if (v.count >= 100) {
      rank = "Legendary"; rankEmoji = "👑"; rankColor = 0xFFD700; nextRank = "Max Rank";
    } else if (v.count >= 50) {
      rank = "Diamond"; rankEmoji = "💎"; rankColor = 0xB9F2FF; nextRank = "👑 Legendary (100)";
    } else if (v.count >= 25) {
      rank = "Gold"; rankEmoji = "🥇"; rankColor = 0xFFD700; nextRank = "💎 Diamond (50)";
    } else if (v.count >= 10) {
      rank = "Silver"; rankEmoji = "🥈"; rankColor = 0xC0C0C0; nextRank = "🥇 Gold (25)";
    } else if (v.count >= 5) {
      rank = "Bronze"; rankEmoji = "🥉"; rankColor = 0xCD7F32; nextRank = "🥈 Silver (10)";
    } else {
      rank = "Newcomer"; rankEmoji = "🌱"; rankColor = 0x95A5A6; nextRank = "🥉 Bronze (5)";
    }

    const progressToNext = v.count >= 100 ? 100 : Math.min(100, (v.count % 25) / 25 * 100);
    const progressBar = "█".repeat(Math.floor(progressToNext / 10)) + "░".repeat(10 - Math.floor(progressToNext / 10));
    
    const recentNotes = v.notes.slice(-5).map((n, i) => 
      `**${i+1}.** "${n.note}" — *${n.from}* • <t:${Math.floor(new Date(n.date).getTime()/1000)}:R>`
    ).join("\n") || "*No written testimonials yet. Be the first to leave a review!*";
    
    const embed = new EmbedBuilder()
      .setColor(rankColor)
      .setTitle(`${rankEmoji} Reputation Profile — ${target.username}`)
      .setThumbnail(target.displayAvatarURL({ size: 256 }))
      .addFields( 
        { name: "⭐ Total Vouches", value: `\`\`\`${v.count.toLocaleString()}\`\`\``, inline: true }, 
        { name: "🏆 Current Rank", value: `\`\`\`${rank}\`\`\``, inline: true },
        { name: "📊 Trust Score", value: `\`\`\`${Math.min(100, v.count * 2)}%\`\`\``, inline: true },
        { name: "📈 Progress to Next Rank", value: `${progressBar} ${Math.floor(progressToNext)}%\n*${nextRank}*`, inline: false },
        { name: "📝 Recent Testimonials", value: recentNotes, inline: false },
      )
      .setFooter({ text: `ID: ${target.id} • Gamivo Marketplace Reputation System`, iconURL: guild.iconURL() })
      .setTimestamp();
      
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`vouch_refresh_${target.id}`)
        .setLabel("Refresh")
        .setEmoji("🔄")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`vouch_history_${target.id}`)
        .setLabel("View History")
        .setEmoji("📜")
        .setStyle(ButtonStyle.Primary)
    );
      
    return message.channel.send({ embeds: [embed], components: [row] });
  }

  // vacation
  if (command === "vacation") { 
    vacationUsers.set(message.author.id, new Date()); 
    const embed = new EmbedBuilder()
      .setColor(C.teal)
      .setTitle("🏖️ Vacation Mode Enabled") 
      .setDescription(`${message.author} is now on vacation. Use \`$vacationcancel\` to return.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // vacationcancel
  if (command === "vacationcancel") { 
    vacationUsers.delete(message.author.id); 
    const embed = new EmbedBuilder()
      .setColor(C.green) 
      .setDescription(`✅ Welcome back, ${message.author}! Vacation mode cancelled.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // afk
  if (command === "afk") { 
    const reason = args.join(" ") || "No reason provided"; 
    afkUsers.set(message.author.id, { reason, since: new Date() }); 
    const embed = new EmbedBuilder() 
      .setColor(C.green) 
      .setTitle("💤 AFK Status Set") 
      .setDescription(`You are now marked as **AFK**.`) 
      .addFields( 
        { name: "👤 User", value: `${message.author}`, inline: true }, 
        { name: "📝 Reason", value: reason, inline: true }, 
        { name: "⏰ Since", value: time(new Date(), "T"), inline: true },
      )
      .setThumbnail(message.author.displayAvatarURL())
      .setFooter({ text: "You'll be unmarked automatically when you send a message." })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // w (whois)
  if (command === "w") { 
    const target = message.mentions.members.first() || member; 
    const v = vouches.get(target.id) || { count: 0 }; 
    const w = warnings.get(target.id) || []; 
    const embed = new EmbedBuilder() 
      .setColor(C.blue)
      .setTitle(`👤 Profile — ${target.user.tag}`) 
      .setThumbnail(target.user.displayAvatarURL()) 
      .addFields( 
        { name: "🆔 ID", value: target.id, inline: true }, 
        { name: "📅 Joined Server", value: time(target.joinedAt, "D"), inline: true }, 
        { name: "📅 Account Created", value: time(target.user.createdAt, "D"), inline: true }, 
        { name: "⭐ Vouches", value: `${v.count}`, inline: true }, 
        { name: "⚠️ Warnings", value: `${w.length}`, inline: true },
        { name: "🎭 AFK", value: afkUsers.has(target.id) ? "Yes" : "No", inline: true }, 
        { name: "🏷️ Roles", value: target.roles.cache.filter(r => r.id !== guild.id).map(r => r.toString()).join(", ") || "None", inline: false },
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // rules
  if (command === "rules") { 
    const rulesList = [ 
      { title: "📜 Follow Discord ToS and Guidelines", body: "We're on Discord's platform, therefore we follow their regulations. Make sure you don't violate their terms and guidelines." }, 
      { title: "🔒 Personal Information", body: "Do not post personal information about anyone without their consent. Any impersonation of MMs or other members is not allowed." }, 
      { title: "🖼️ Content Appropriate", body: "All content must be safe for work and appropriate for the server's community. No NSFW, graphic, or disturbing content." }, 
      { title: "📂 Use the Correct Channels", body: "Post messages, images, and discussions in the appropriate channels. Read channel descriptions to avoid clutter." }, 
      { title: "🚫 No Illegal Activities", body: "Sharing, discussing, or promoting illegal activities is strictly prohibited. This includes piracy, hacking, and any other form of illegal behaviour." }, 
    ]; 
    for (const r of rulesList) { 
      const embed = new EmbedBuilder()
        .setColor(C.blue)
        .setTitle(r.title) 
        .setDescription(`${r.body}\n\nPlease follow all server rules.`);
      await message.channel.send({ embeds: [embed] });
    }
    return;
  }

  // $scamsafety
  if (command === "scamsafety") {
    const tips = [
      { title: "🛡️ Use Trusted Middlemen", body: "Use a trusted middleman, especially for high-value trades or when dealing with new users. Keep all transactions within the server and avoid rushing into deals that seem too good to be true." },
      { title: "🚨 Recognise Common Scams", body: "Fake Payment Screenshots: Always verify payments directly in your account.\nImpersonation: Confirm user identities carefully.\nPhishing Links: Do not click unknown or suspicious links." },
      { title: "🔐 Protect Your Account", body: "Enable two-factor authentication (2FA) and use a strong, unique password. Do not share personal or sensitive account information with anyone." },
      { title: "✅ Trade Verification Checklist", body: "• Check user feedback in the vouches channel before trading.\n• Keep screenshots of all conversations and payment confirmations as evidence." },
    ];
    for (const t of tips) {
      const embed = new EmbedBuilder()
        .setColor(C.red)
        .setTitle(t.title)
        .setDescription(t.body);
      await message.channel.send({ embeds: [embed] });
    }
    return;
  }

  // howtoalt
  if (command === "howtoalt") { 
    const embed = new EmbedBuilder() 
      .setColor(C.blue)
      .setTitle("👥 Alt Account Policy") 
      .addFields( 
        { name: "1️⃣ Disclosure", value: "You must disclose all alt accounts to the administration. Open a support ticket to register your alt account. Both accounts must follow all server rules.", inline: false }, 
        { name: "2️⃣ No Reputation Sharing", value: "Vouches and warnings are tied to individual accounts. You cannot transfer reputation between accounts.", inline: false }, 
        { name: "3️⃣ No Ban Evasion", value: "Using an alt to evade a ban is a permanent ban on all accounts. Play fair.", inline: false }, 
        { name: "4️⃣ One Ticket at a Time", value: "You may not open multiple simultaneous tickets across alt accounts for the same trade.", inline: false }, 
        { name: "5️⃣ Contact Support", value: `If you have questions, open a ticket in the ${SUPPORT_CHANNEL_NAME} channel.`, inline: false },
      )
      .setFooter({ text: "Breaking these rules may result in a ban on all associated accounts." })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // ══════════════════════════════════════════════════════════
  // MIDDLEMAN / TICKETS
  // ══════════════════════════════════════════════════════════

  if (command === "setup") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    let category = guild.channels.cache.get(TICKET_CATEGORY_ID);
    if (!category) category = await guild.channels.create({ name: TICKET_CATEGORY_NAME, type: ChannelType.GuildCategory });

    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle("🎟️ Open a Ticket")
      .setDescription("Click the button below to start a secure trade or support session.");

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("open_ticket")
        .setLabel("💳 Request Middleman")
        .setStyle(ButtonStyle.Primary)
    );
    return message.channel.send({ embeds: [embed], components: [row] });
  }

  // mmfee
  if (command === "mmfee") { 
    const embed = new EmbedBuilder() 
      .setColor(C.blue)
      .setTitle("💳 Middleman Fee Schedule") 
      .setDescription("Standard fees for middleman services at Gamivo Marketplace.") 
      .addFields( 
        { name: "Under $50", value: "$5 flat fee", inline: true }, 
        { name: "$50 – $500", value: "10% of trade value", inline: true }, 
        { name: "Above $500", value: "5% of trade value", inline: true },
        { name: "❓ Who pays?", value: "Either party can pay, or you can split the fee 50/50.", inline: false },
      )
      .setFooter({ text: "All fees are in USD/Crypto equivalent." })
      .setTimestamp();
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("fee_50")
        .setLabel("Split 50/50")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId("fee_100")
        .setLabel("One Party 100%")
        .setStyle(ButtonStyle.Secondary),
    );
    return message.channel.send({ embeds: [embed], components: [row] });
  }

  // $mminfo
  if (command === "mminfo") {
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle("🛡️ What is an Official Middleman?")
      .setDescription(
        "An Official Middleman (MM) is a highly vetted, handpicked member of the Gamivo Marketplace Administration team. " +
        "Their primary objective is to act as a neutral third party to ensure the absolute security of high-value exchanges."
      )
      .addFields(
        { name: "🔒 Security", value: "Our MMs have a verified history of high-value trades.", inline: false },
        { name: "⚖️ Impartiality", value: "We ensure both parties fulfil their end of the agreement simultaneously.", inline: false },
        { name: "🛡️ Fraud Prevention", value: "We verify the legitimacy of digital assets before they reach the recipient.", inline: false },
      )
      .setFooter({ text: "Gamivo Marketplace • Official Middleman Programme" })
      .setTimestamp();
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("mminfo_understood")
        .setLabel("✅ Understood")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId("mminfo_notunderstood")
        .setLabel("❓ Not Understood")
        .setStyle(ButtonStyle.Danger),
    );
    return message.channel.send({ embeds: [embed], components: [row] });
  }

  // mminfo2
  if (command === "mminfo2") { 
    const embed = new EmbedBuilder() 
      .setColor(C.teal)
      .setTitle("📋 Detailed Middleman Process") 
      .setDescription("Step-by-step guide to using our middleman service.") 
      .addFields( 
        { name: "Step 1 – Open a Ticket", value: "Use `setup` panel to open a ticket. Describe the trade clearly.", inline: false },
        { name: "Step 2 – MM Joins", value: "An official MM will join and confirm the trade details.", inline: false },
        { name: "Step 3 – Deposit Assets", value: "The sender deposits assets or funds to the MM's secure wallet/account.", inline: false },
        { name: "Step 4 – Verification", value: "The MM verifies the assets and confirms receipt to both parties.", inline: false },
        { name: "Step 5 – Release", value: "Once both parties confirm, the MM releases assets to the intended recipient.", inline: false },
      )
      .setFooter({ text: "Gamivo Marketplace • Safe Trading Guaranteed" })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $confirm
  if (command === "confirm") {
    const embed = new EmbedBuilder()
      .setColor(C.yellow)
      .setTitle("⚠️ Confirmation Required")
      .setDescription("Please confirm that you have read and understood the terms of this trade.")
      .setFooter({ text: "This action is irreversible once both parties confirm." })
      .setTimestamp();
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("confirm_yes")
        .setLabel("✅ Confirm")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId("confirm_no")
        .setLabel("❌ Decline")
        .setStyle(ButtonStyle.Danger),
    );
    return message.channel.send({ embeds: [embed], components: [row] });
  }

  // confirmtrade
  if (command === "confirmtrade") { 
    const target = message.mentions.users.first(); 
    if (!target) return message.reply("Usage: `$confirmtrade @user [trade details]`"); 
    const details = args.slice(1).join(" ") || "Not specified"; 
    const embed = new EmbedBuilder() 
      .setColor(C.teal)
      .setTitle("💱 Trade Confirmation Request") 
      .setDescription(`${message.author} wants to confirm a trade with ${target}.`) 
      .addFields( 
        { name: "📦 Trade Details", value: details, inline: false }, 
        { name: "👤 Requesting User", value: `${message.author}`, inline: true }, 
        { name: "👤 Other Party", value: `${target}`, inline: true }, 
      )
      .setFooter({ text: "Both parties must confirm. Trade is only valid when both click Confirm." })
      .setTimestamp(); 
    const row = new ActionRowBuilder().addComponents( 
      new ButtonBuilder()
        .setCustomId(`ctrade_yes_${message.author.id}_${target.id}`)
        .setLabel("✅ Confirm Trade")
        .setStyle(ButtonStyle.Success), 
      new ButtonBuilder()
        .setCustomId(`ctrade_no_${message.author.id}_${target.id}`)
        .setLabel("❌ Decline Trade")
        .setStyle(ButtonStyle.Danger),
    );
    return message.channel.send({ embeds: [embed], components: [row] });
  }

  // add
  if (command === "add") { 
    const target = message.mentions.users.first(); 
    if (!target) return message.reply("Usage: `$add @user`."); 
    await message.channel.permissionOverwrites.edit(target, { ViewChannel: true, SendMessages: true }); 
    return message.channel.send(`✅ Added ${target} to this ticket.`);
  }

  // transfer
  if (command === "transfer") { 
    if (!hasMM(member)) return message.reply("❌ Middleman role required."); 
    const target = message.mentions.members.first(); 
    if (!target || !hasMM(target)) return message.reply("Usage: `$transfer @middleman`"); 
    const ticket = tickets.get(message.channel.id); 
    if (!ticket) return message.reply("❌ Not a ticket channel."); 
    
    if (ticket.mm !== message.author.id && !isAdmin(member)) {
      return message.reply("❌ Only the currently assigned Middleman can transfer this ticket.");
    }
    
    if (ticket.mm) {
      await message.channel.permissionOverwrites.delete(ticket.mm).catch(() => {});
    }
    
    ticket.mm = target.id; 
    tickets.set(message.channel.id, ticket); 
    
    await message.channel.permissionOverwrites.edit(target.id, {
      ViewChannel: true,
      SendMessages: true,
      ReadMessageHistory: true
    }).catch(() => {});
    
    const embed = new EmbedBuilder() 
      .setColor(C.blue)
      .setTitle("🔄 Ticket Transferred") 
      .setDescription(`This ticket has been transferred to ${target}.`) 
      .addFields( 
        { name: "Previous MM", value: `${message.author}`, inline: true }, 
        { name: "New MM", value: `${target}`, inline: true },
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // close
  if (command === "close") { 
    const ticket = tickets.get(message.channel.id); 
    if (!ticket && !hasMM(member)) return message.reply("❌ Not a ticket channel or insufficient permissions."); 
    
    if (ticket && ticket.mm && ticket.mm !== message.author.id && !isAdmin(member)) {
      return message.reply("❌ Only the assigned Middleman can close this ticket.");
    }
    
    if (ticket) {
      const owner = await client.users.fetch(ticket.owner).catch(() => null);
      if (owner) {
        const closeDate = new Date();
        const openDate = ticket.openDate ? new Date(ticket.openDate) : new Date();
        const dmEmbed = new EmbedBuilder()
          .setColor(C.blue)
          .setTitle("Ticket Closed")
          .setDescription(`Your ticket has been closed in **${guild.name}**!`)
          .addFields(
            { 
              name: "Ticket Information", 
              value: `• **Open Date:** ${openDate.toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric', hour12: true })}\n• **Panel Name:** Support\n• **Ticket Name:** ${message.channel.name}`,
              inline: false 
            },
            { 
              name: "Close Information", 
              value: `• **Closed By:** ${message.author.tag}\n• **Close Date:** ${closeDate.toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric', hour12: true })}\n• **Close Reason:** No further action required.`,
              inline: false 
            }
          )
          .setFooter({ text: "Gamivo Marketplace • Ticketing System" })
          .setTimestamp();
        
        await owner.send({ embeds: [dmEmbed] }).catch(() => {});
      }
    }
    
    const embed = new EmbedBuilder() 
      .setColor(C.red)
      .setTitle("🔒 Ticket Closing") 
      .setDescription("This ticket will be closed in **5 seconds**.\nIf this was a mistake, react fast — otherwise the channel will be deleted.") 
      .addFields( 
        { name: "Closed by", value: `${message.author}`, inline: true },
        { name: "Time", value: time(new Date(), "F"), inline: true },
      )
      .setFooter({ text: "Thank you for using Gamivo Marketplace Middleman Service." })
      .setTimestamp();
    await message.channel.send({ embeds: [embed] });
    setTimeout(() => message.channel.delete().catch(() => {}), 5000);
    tickets.delete(message.channel.id);
    return;
  }

  // $complete
  if (command === "complete") {
    if (!hasMM(member)) return message.reply("❌ Middleman role required.");
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setTitle("✅ Trade Completed")
      .setDescription("This trade session has been successfully completed. Please vouch for your middleman!")
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // rename
  if (command === "rename") { 
    if (!hasMM(member)) return message.reply("❌ Middleman role required."); 
    const newName = args.join("-"); 
    if (!newName) return message.reply("Usage: `$rename new-channel-name`."); 
    await message.channel.setName(newName); 
    return message.channel.send(`✅ Channel renamed to ${newName}.`);
  }

  // ══════════════════════════════════════════════════════════
  // ROLE MANAGEMENT
  // ══════════════════════════════════════════════════════════

  if (command === "manageroles") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const target = message.mentions.members.first();
    if (!target) return message.reply("Usage: $manageroles @user");
    const options = STAFF_ROLES.map((name, i) => ({
      label: name,
      value: `role_${i}`,
      description: `Toggle ${name} role`,
    }));
    const row = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`manageroles_${target.id}`)
        .setPlaceholder("Select a role to toggle")
        .addOptions(options)
    );
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle(`🎭 Manage Roles — ${target.user.tag}`)
      .setDescription("Select a role to promote or demote this member.")
      .setTimestamp();
    return message.channel.send({ embeds: [embed], components: [row] });
  }

  if (command === "demote") {
    const target = (isAdmin(member) && message.mentions.members.first()) || member;
    const roles = target.roles.cache.filter(r => STAFF_ROLES.includes(r.name)).map(r => r.id);
    strippedRoles.set(target.id, roles);
    for (const id of roles) await target.roles.remove(id).catch(() => {});
    const embed = new EmbedBuilder()
      .setColor(C.yellow)
      .setTitle("⬇️ Staff Roles Temporarily Removed")
      .setDescription(`${target}'s staff roles have been stripped temporarily. Use \\$restore to restore them.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  if (command === "restore") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const target = message.mentions.members.first();
    if (!target) return message.reply("Usage: $restore @user.");
    const roles = strippedRoles.get(target.id) || [];
    for (const id of roles) await target.roles.add(id).catch(() => {});
    strippedRoles.delete(target.id);
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setTitle("⬆️ Staff Roles Restored")
      .setDescription(`${target}'s staff roles have been successfully restored.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // ══════════════════════════════════════════════════════════
  // WARN SYSTEM
  // ══════════════════════════════════════════════════════════

  if (command === "warn") {
    if (!hasWarn(member)) return message.reply("❌ Staff only.");
    const target = message.mentions.users.first();
    const reason = args.slice(1).join(" ") || "No reason provided";
    if (!target) return message.reply("Usage: $warn @user [reason]");
    const w = warnings.get(target.id) || [];
    w.push({ reason, by: message.author.tag, date: new Date().toISOString() });
    warnings.set(target.id, w);
    saveData();
    const embed = new EmbedBuilder()
      .setColor(C.red)
      .setTitle("⚠️ User Warned")
      .setDescription(`${target} has been warned. Total warnings: **${w.length}**`)
      .addFields({ name: "Reason", value: reason })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  if (command === "warns" || command === "warnings") {
    const target = message.mentions.users.first() || message.author;
    const w = warnings.get(target.id) || [];
    const list = w.map((x, i) => `**#${i+1}** | ${x.reason} — *${x.by}*`).join("\n") || "No warnings.";
    const embed = new EmbedBuilder()
      .setColor(C.yellow)
      .setTitle(`⚠️ Warnings — ${target.tag}`)
      .setDescription(list)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  if (command === "deletewarn") {
    if (!hasWarn(member)) return message.reply("❌ Staff only.");
    const target = message.mentions.users.first();
    const num = parseInt(args[1]);
    if (!target || isNaN(num)) return message.reply("Usage: $deletewarn @user <number>");
    const w = warnings.get(target.id) || [];
    if (num < 1 || num > w.length) return message.reply("❌ Invalid warning number.");
    w.splice(num - 1, 1);
    warnings.set(target.id, w);
    saveData();
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setDescription(`✅ Warning #${num} removed from ${target}.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  if (command === "clearwarns") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const target = message.mentions.users.first();
    if (!target) return message.reply("Usage: $clearwarns @user");
    warnings.delete(target.id);
    saveData();
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setDescription(`✅ All warnings cleared for ${target}.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // ══════════════════════════════════════════════════════════
  // ANTI-NUKE
  // ══════════════════════════════════════════════════════════

  if (command === "antinuke") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const sub = args[0]?.toLowerCase();
    if (!sub) {
      const embed = new EmbedBuilder()
        .setColor(C.blue)
        .setTitle("🔒 Anti-Nuke Dashboard")
        .addFields(
          { name: "Status", value: antinukeConfig.enabled ? "✅ Enabled" : "❌ Disabled", inline: true },
          { name: "Whitelisted", value: `${antinukeConfig.whitelist.size} users`, inline: true },
          { name: "Snapshot", value: antinukeConfig.snapshot ? "✅ Available" : "❌ None", inline: true },
        )
        .setTimestamp();
      return message.channel.send({ embeds: [embed] });
    }
    if (sub === "on") { antinukeConfig.enabled = true; return message.reply("✅ AntiNuke enabled."); }
    if (sub === "off") { antinukeConfig.enabled = false; return message.reply("✅ AntiNuke disabled."); }
    if (sub === "whitelist") {
      const action = args[1]?.toLowerCase();
      const target = message.mentions.users.first();
      if (!target) return message.reply("Usage: $antinuke whitelist add/remove @user");
      if (action === "add") { antinukeConfig.whitelist.add(target.id); return message.reply(`✅ ${target.tag} whitelisted.`); }
      if (action === "remove") { antinukeConfig.whitelist.delete(target.id); return message.reply(`✅ ${target.tag} removed from whitelist.`); }
    }
    if (sub === "snapshot") {
      antinukeConfig.snapshot = {
        channels: guild.channels.cache.map(c => ({ id: c.id, name: c.name, type: c.type })),
        roles: guild.roles.cache.map(r => ({ id: r.id, name: r.name })),
        taken: new Date(),
      };
      return message.reply("✅ Server snapshot saved.");
    }
    if (sub === "restore") {
      if (!antinukeConfig.snapshot) return message.reply("❌ No snapshot found. Run $antinuke snapshot first.");
      return message.reply("⚠️ Restore would re-create deleted channels/roles. (Full implementation requires persistent storage.)");
    }
    if (sub === "logs") { return message.reply("📋 AntiNuke log tracking requires a database integration."); }
    return message.reply("Unknown subcommand. Use $antinuke, on/off, whitelist add/remove @user, snapshot, restore, logs.");
  }

  // ══════════════════════════════════════════════════════════
  // MASS DM
  // ══════════════════════════════════════════════════════════

  if (command === "massdm") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const role = message.mentions.roles.first();
    const text = args.slice(1).join(" ");
    if (!role || !text) return message.reply("Usage: $massdm @role <message>");
    const targets = role.members.map(m => m);
    message.reply(`⏳ Sending DM to ${targets.length} members...`);
    let count = 0;
    for (const m of targets) {
      await m.send(text).then(() => count++).catch(() => {});
    }
    return message.channel.send(`✅ Done! Successfully messaged **${count}** users.`);
  }

  // ══════════════════════════════════════════════════════════
  // MODERATION
  // ══════════════════════════════════════════════════════════

  if (command === "purge") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const num = parseInt(args[0]);
    if (isNaN(num) || num < 1 || num > 500) return message.reply("Usage: $purge <1-500>");
    await message.channel.bulkDelete(num, true);
    return message.channel.send(`✅ Purged **${num}** messages.`).then(m => setTimeout(() => m.delete(), 3000));
  }

  if (command === "manageban") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const action = args[0]?.toLowerCase();
    const target = message.mentions.users.first();
    if (!target || !["ban","unban"].includes(action)) return message.reply("Usage: $manageban ban/unban @user");
    if (action === "ban") {
      await guild.members.ban(target, { reason: `Banned by ${message.author.tag}` });
      return message.reply(`✅ ${target.tag} has been banned.`);
    }
    if (action === "unban") {
      await guild.members.unban(target.id).catch(() => {});
      return message.reply(`✅ ${target.tag} has been unbanned.`);
    }
  }

  // ══════════════════════════════════════════════════════════
  // FUN COMMANDS
  // ══════════════════════════════════════════════════════════

  // coinflip
  if (command === "coinflip") {
    const result = Math.random() < 0.5 ? "Heads" : "Tails";
    const emoji = result === "Heads" ? "👑" : "💰";
    const embed = new EmbedBuilder()
      .setColor(result === "Heads" ? C.gold : C.blue)
      .setTitle(`${emoji} Coin Flip`)
      .setDescription(`**Result:** ${result}\n\n*Flipped by ${message.author}*`)
      .setFooter({ text: "Gamivo Marketplace Casino • Fair & Verified" })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // dice
  if (command === "dice") {
    const sides = parseInt(args[0]) || 6;
    if (sides < 2 || sides > 100) return message.reply("❌ Dice must have 2-100 sides.");
    const roll = Math.floor(Math.random() * sides) + 1;
    const embed = new EmbedBuilder()
      .setColor(C.purple)
      .setTitle("🎲 Dice Roll")
      .setDescription(`**Rolling d${sides}...**\n\n**Result:** \`${roll}\``)
      .addFields(
        { name: "Roll Range", value: `1-${sides}`, inline: true },
        { name: "Percentage", value: `${Math.floor((roll/sides)*100)}%`, inline: true }
      )
      .setFooter({ text: `Rolled by ${message.author.tag}` })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // 8ball
  if (command === "8ball") {
    const question = args.join(" ");
    if (!question) return message.reply("❌ You must ask a question! Usage: `$8ball Will I get rich?`");
    
    const responses = [
      { text: "It is certain.", color: C.green, emoji: "✅" },
      { text: "Without a doubt.", color: C.green, emoji: "✅" },
      { text: "You may rely on it.", color: C.green, emoji: "✅" },
      { text: "Yes definitely.", color: C.green, emoji: "✅" },
      { text: "As I see it, yes.", color: C.teal, emoji: "☑️" },
      { text: "Most likely.", color: C.teal, emoji: "☑️" },
      { text: "Outlook good.", color: C.teal, emoji: "☑️" },
      { text: "Yes.", color: C.teal, emoji: "☑️" },
      { text: "Reply hazy, try again.", color: C.yellow, emoji: "🌫️" },
      { text: "Ask again later.", color: C.yellow, emoji: "⏰" },
      { text: "Better not tell you now.", color: C.yellow, emoji: "🤐" },
      { text: "Cannot predict now.", color: C.yellow, emoji: "🔮" },
      { text: "Don't count on it.", color: C.red, emoji: "❌" },
      { text: "My reply is no.", color: C.red, emoji: "❌" },
      { text: "My sources say no.", color: C.red, emoji: "❌" },
      { text: "Outlook not so good.", color: C.red, emoji: "⛈️" },
      { text: "Very doubtful.", color: C.red, emoji: "⛈️" }
    ];
    
    const response = responses[Math.floor(Math.random() * responses.length)];
    const embed = new EmbedBuilder()
      .setColor(response.color)
      .setTitle("🔮 Magic 8-Ball")
      .addFields(
        { name: "❓ Question", value: `*"${question}"*`, inline: false },
        { name: `${response.emoji} Answer`, value: `**${response.text}**`, inline: false }
      )
      .setFooter({ text: `Asked by ${message.author.tag} • Gamivo Marketplace Fortune Teller` })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // roast
  if (command === "roast") {
    const target = message.mentions.members.first() || member;
    if (target.id === message.author.id) return message.reply("❌ You can't roast yourself! That's just sad.");
    
    const roasts = [
      "You're like a software update. Nobody wants you, but we tolerate you because we have to.",
      "You're not stupid; you just have bad luck thinking.",
      "I'd roast you, but my mom said not to burn trash.",
      "You're the reason we have warning labels on everything.",
      "You're not dumb. You just have terrible ideas... constantly.",
      "If laughter is the best medicine, your face is curing the world.",
      "You're like a cloud. When you disappear, it's a beautiful day.",
      "I'd explain it to you, but I left my crayons at home.",
      "You're proof that evolution can go in reverse.",
      "You're not ugly, you're just... creatively assembled.",
      "You're so slow, you make dial-up internet look like fiber optic.",
      "You're the reason why the gene pool needs a lifeguard.",
      "I'd agree with you but then we'd both be wrong.",
      "You're about as useful as a chocolate teapot.",
      "You bring everyone so much joy... when you leave the room.",
      "You're not short, you're just concentrated awesome... except you're not awesome.",
      "You're the type of person who puts the 'dis' in 'disappointment'.",
      "Your brain has two parts: left and right. In your left brain, nothing is right. In your right brain, nothing is left.",
      "You're like a slinky — not really good for much, but you bring a smile to my face when you fall down stairs.",
      "I'd tell you to go outside and play, but you'd probably get lost in your own backyard.",
      "You're the human equivalent of a participation trophy.",
      "You have something on your chin... no, the third one down.",
      "You're so dense, light bends around you.",
    ];
    
    const roast = roasts[Math.floor(Math.random() * roasts.length)];
    const embed = new EmbedBuilder()
      .setColor(C.red)
      .setTitle("🔥 Certified Roast")
      .setDescription(`**${target}**, ${roast}`)
      .setFooter({ text: `Roasted by ${message.author.tag} • Gamivo Marketplace Comedy Central` })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // compliment
  if (command === "compliment") {
    const target = message.mentions.members.first() || member;
    
    const compliments = [
      "You're more fun than bubble wrap.",
      "You're like a breath of fresh air in a room full of toxicity.",
      "You're the reason someone smiles today.",
      "Your energy is absolutely contagious.",
      "You're proof that good people still exist.",
      "You have the perfect face for radio... and the perfect voice for silent film. Just kidding, you're great!",
      "You're cooler than the other side of the pillow.",
      "You're the human version of a Sunday morning.",
      "You're more valuable than a Bitcoin in 2021.",
      "Your creativity knows no bounds."
    ];
    
    const compliment = compliments[Math.floor(Math.random() * compliments.length)];
    const embed = new EmbedBuilder()
      .setColor(C.emerald)
      .setTitle("💚 Genuine Compliment")
      .setDescription(`**${target}**, ${compliment}`)
      .setFooter({ text: `Complimented by ${message.author.tag} • Gamivo Marketplace Positivity Zone` })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // rate
  if (command === "rate") {
    const target = args.join(" ") || message.author.username;
    const rating = Math.floor(Math.random() * 11);
    
    const stars = "⭐".repeat(rating) + "☆".repeat(10 - rating);
    const comments = {
      10: "Perfect! Absolutely flawless!",
      9: "Excellent! Nearly perfect!",
      8: "Great! Very impressive!",
      7: "Good! Above average!",
      6: "Not bad! Decent effort!",
      5: "Average. Middle of the road.",
      4: "Below average. Needs improvement.",
      3: "Poor. Major flaws detected.",
      2: "Bad. Very disappointing.",
      1: "Terrible. Almost worthless.",
      0: "Abysmal. Complete failure."
    };
    
    const embed = new EmbedBuilder()
      .setColor(rating >= 7 ? C.green : rating >= 4 ? C.yellow : C.red)
      .setTitle("📊 Official Rating")
      .addFields(
        { name: "Target", value: `\`${target}\``, inline: true },
        { name: "Score", value: `${rating}/10`, inline: true },
        { name: "Stars", value: stars, inline: false },
        { name: "Verdict", value: comments[rating], inline: false }
      )
      .setFooter({ text: `Rated by ${message.author.tag} • Gamivo Marketplace Rating Bureau` })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // meme
  if (command === "meme") {
    const memes = [
      { title: "When the trade goes through smoothly", desc: "*visible happiness*" },
      { title: "When someone says 'trust me bro'", desc: "🚩🚩🚩 Red flag city" },
      { title: "Me checking crypto prices at 3am", desc: "It's a lifestyle, not a choice" },
      { title: "When the middleman confirms the payment", desc: "Finally, inner peace" },
      { title: "Scammer: 'Send first, I'm trusted'\nMe:", desc: "Absolutely not" },
      { title: "My wallet after buying too many alts", desc: "It's not empty, it's just... efficient" }
    ];
    
    const meme = memes[Math.floor(Math.random() * memes.length)];
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle("🤣 Gamivo Marketplace Meme Hub")
      .setDescription(`**${meme.title}**\n\n${meme.desc}`)
      .setFooter({ text: `Requested by ${message.author.tag} • Meme #${Math.floor(Math.random() * 9999)}` })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // dih
  if (command === "dih") {
    const sizes = ["3cm", "5cm", "8cm", "10cm", "13cm", "15cm", "18cm", "20cm", "23cm", "25cm"];
    const size = sizes[Math.floor(Math.random() * sizes.length)];
    const bar = "8" + "=".repeat(Math.floor(Math.random() * 10)) + "D";
    const embed = new EmbedBuilder()
      .setColor(C.purple)
      .setTitle("📏 Dih Size Measurer 3000™")
      .setDescription(`${message.author}'s result:\n\`${bar}\`\n\n**Size: ${size}**`)
      .setFooter({ text: "100% scientific accuracy™" })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // ══════════════════════════════════════════════════════════
  // SERVER SETUP
  // ══════════════════════════════════════════════════════════

  if (command === "start") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const phases = [
      "Phase 1 – Roles\nCreating staff roles: Middleman, Head Middleman, Staff, Moderator…",
      "Phase 2 – Categories\nSetting up Marketplace, Middleman, Scams & Support categories…",
      "Phase 3 – Channels\nFormatting channels: 》・market, 》・middleman, 》・support…",
      "Phase 4 – Permissions\nLocking down staff-only areas and setting public view access…",
    ];
    for (const p of phases) {
      await message.channel.send(p);
      await new Promise(r => setTimeout(r, 1000));
    }
    return message.channel.send("✅ Server setup initialisation complete.");
  }

  // ══════════════════════════════════════════════════════════
  // NEW MODERATION COMMANDS
  // ══════════════════════════════════════════════════════════

  // $kick
  if (command === "kick") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const target = message.mentions.members.first();
    if (!target) return message.reply("Usage: `$kick @user [reason]`");
    const reason = args.slice(1).join(" ") || "No reason provided";
    if (!target.kickable) return message.reply("❌ I cannot kick that user (they may have higher permissions).");
    await target.kick(reason);
    const embed = new EmbedBuilder()
      .setColor(C.orange)
      .setTitle("👢 User Kicked")
      .addFields(
        { name: "User", value: `${target.user.tag}`, inline: true },
        { name: "Moderator", value: `${message.author.tag}`, inline: true },
        { name: "Reason", value: reason, inline: false }
      )
      .setThumbnail(target.user.displayAvatarURL())
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $unban
  if (command === "unban") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const userId = args[0]?.replace(/[<@!>]/g, "");
    if (!userId) return message.reply("Usage: `$unban <user ID or @user>`");
    await guild.members.unban(userId).catch(() => {});
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setTitle("✅ User Unbanned")
      .setDescription(`User \`${userId}\` has been unbanned.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $timed – mute for custom duration
  if (command === "timed") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const target = message.mentions.members.first();
    const mins = parseInt(args[1]);
    if (!target || isNaN(mins) || mins < 1) return message.reply("Usage: `$timed @user <minutes>`");
    if (mins > 40320) return message.reply("❌ Maximum timeout is 28 days (40320 minutes).");
    await target.timeout(mins * 60 * 1000, `Timed out by ${message.author.tag}`);
    const embed = new EmbedBuilder()
      .setColor(C.red)
      .setTitle("⏱️ User Timed Out")
      .addFields(
        { name: "User", value: `${target}`, inline: true },
        { name: "Duration", value: `${mins} minute${mins !== 1 ? "s" : ""}`, inline: true },
        { name: "Moderator", value: `${message.author}`, inline: true }
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $lock
  if (command === "lock") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const target = message.mentions.channels.first() || message.channel;
    await target.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false });
    const embed = new EmbedBuilder()
      .setColor(C.red)
      .setTitle("🔒 Channel Locked")
      .setDescription(`${target} has been locked. Nobody can send messages.`)
      .addFields({ name: "Locked by", value: `${message.author}`, inline: true })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $unlock
  if (command === "unlock") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const target = message.mentions.channels.first() || message.channel;
    await target.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null });
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setTitle("🔓 Channel Unlocked")
      .setDescription(`${target} has been unlocked. Members can send messages again.`)
      .addFields({ name: "Unlocked by", value: `${message.author}`, inline: true })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $slowmode
  if (command === "slowmode") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const secs = parseInt(args[0]);
    if (isNaN(secs) || secs < 0 || secs > 21600) return message.reply("Usage: `$slowmode <0-21600>` (0 = off)");
    await message.channel.setRateLimitPerUser(secs);
    const embed = new EmbedBuilder()
      .setColor(secs === 0 ? C.green : C.yellow)
      .setTitle("🐌 Slowmode Updated")
      .setDescription(secs === 0 ? "Slowmode has been **disabled** for this channel." : `Slowmode set to **${secs} seconds** in ${message.channel}.`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $clearchannel
  if (command === "clearchannel") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const ch = message.channel;
    const cloneMsg = await message.channel.send("⏳ Clearing channel...");
    const newCh = await ch.clone();
    await ch.delete().catch(() => {});
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setTitle("🗑️ Channel Cleared")
      .setDescription(`Channel was fully wiped by ${message.author}.`)
      .setTimestamp();
    return newCh.send({ embeds: [embed] });
  }

  // $say
  if (command === "say") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const text = args.join(" ");
    if (!text) return message.reply("Usage: `$say <message>`");
    await message.delete().catch(() => {});
    return message.channel.send(text);
  }

  // $announce
  if (command === "announce") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const targetCh = message.mentions.channels.first();
    const text = args.slice(1).join(" ");
    if (!targetCh || !text) return message.reply("Usage: `$announce #channel <message>`");
    const embed = new EmbedBuilder()
      .setColor(C.gold)
      .setTitle("📣 Announcement")
      .setDescription(text)
      .setFooter({ text: `Announced by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() })
      .setTimestamp();
    await targetCh.send({ embeds: [embed] });
    return message.reply(`✅ Announcement sent to ${targetCh}`);
  }

  // $nick
  if (command === "nick") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const target = message.mentions.members.first();
    const newNick = args.slice(1).join(" ");
    if (!target || !newNick) return message.reply("Usage: `$nick @user <new nickname>`");
    const old = target.displayName;
    await target.setNickname(newNick).catch(() => {});
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle("✏️ Nickname Changed")
      .addFields(
        { name: "User", value: `${target}`, inline: true },
        { name: "Before", value: old, inline: true },
        { name: "After", value: newNick, inline: true }
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $topic
  if (command === "topic") {
    if (!isAdmin(member)) return message.reply("❌ Admin only.");
    const text = args.join(" ");
    if (!text) return message.reply("Usage: `$topic <new topic>`");
    await message.channel.setTopic(text);
    const embed = new EmbedBuilder()
      .setColor(C.teal)
      .setTitle("📌 Channel Topic Updated")
      .setDescription(`**New topic:** ${text}`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // ══════════════════════════════════════════════════════════
  // NEW UTILITY COMMANDS
  // ══════════════════════════════════════════════════════════

  // $ping
  if (command === "ping") {
    const sent = await message.channel.send("🏓 Pinging...");
    const latency = sent.createdTimestamp - message.createdTimestamp;
    const apiLatency = Math.round(client.ws.ping);
    const embed = new EmbedBuilder()
      .setColor(latency < 100 ? C.green : latency < 250 ? C.yellow : C.red)
      .setTitle("🏓 Pong!")
      .addFields(
        { name: "📡 Message Latency", value: `\`${latency}ms\``, inline: true },
        { name: "💓 API Heartbeat", value: `\`${apiLatency}ms\``, inline: true },
        { name: "📶 Status", value: latency < 100 ? "🟢 Excellent" : latency < 250 ? "🟡 Good" : "🔴 Slow", inline: true }
      )
      .setTimestamp();
    return sent.edit({ content: null, embeds: [embed] });
  }

  // $uptime
  if (command === "uptime") {
    const totalSecs = Math.floor(process.uptime());
    const days = Math.floor(totalSecs / 86400);
    const hours = Math.floor((totalSecs % 86400) / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    const embed = new EmbedBuilder()
      .setColor(C.green)
      .setTitle("⏰ Bot Uptime")
      .setDescription(`\`\`\`${days}d ${hours}h ${mins}m ${secs}s\`\`\``)
      .addFields(
        { name: "📅 Started At", value: `<t:${Math.floor(Date.now() / 1000 - totalSecs)}:F>`, inline: false }
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $botinfo
  if (command === "botinfo") {
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle("🤖 Bot Information")
      .setThumbnail(client.user.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: "🏷️ Name", value: client.user.tag, inline: true },
        { name: "🆔 ID", value: client.user.id, inline: true },
        { name: "📅 Created", value: `<t:${Math.floor(client.user.createdTimestamp / 1000)}:D>`, inline: true },
        { name: "🏠 Servers", value: `${client.guilds.cache.size}`, inline: true },
        { name: "👥 Users", value: `${client.users.cache.size}`, inline: true },
        { name: "⚡ Commands", value: "75+", inline: true },
        { name: "📡 Ping", value: `${Math.round(client.ws.ping)}ms`, inline: true },
        { name: "🔧 Library", value: "discord.js v14", inline: true },
        { name: "🟢 Node.js", value: process.version, inline: true },
      )
      .setFooter({ text: "Gamivo Marketplace Bot • Version 3.0" })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $serverinfo
  if (command === "serverinfo") {
    const g = guild;
    await g.members.fetch().catch(() => {});
    const bots = g.members.cache.filter(m => m.user.bot).size;
    const humans = g.memberCount - bots;
    const online = g.members.cache.filter(m => m.presence?.status === "online").size;
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle(`🏰 ${g.name}`)
      .setThumbnail(g.iconURL({ size: 256 }))
      .addFields(
        { name: "🆔 Server ID", value: g.id, inline: true },
        { name: "👑 Owner", value: `<@${g.ownerId}>`, inline: true },
        { name: "📅 Created", value: `<t:${Math.floor(g.createdTimestamp / 1000)}:D>`, inline: true },
        { name: "👥 Total Members", value: `${g.memberCount}`, inline: true },
        { name: "🧑 Humans", value: `${humans}`, inline: true },
        { name: "🤖 Bots", value: `${bots}`, inline: true },
        { name: "💬 Text Channels", value: `${g.channels.cache.filter(c => c.type === 0).size}`, inline: true },
        { name: "🔊 Voice Channels", value: `${g.channels.cache.filter(c => c.type === 2).size}`, inline: true },
        { name: "🎭 Roles", value: `${g.roles.cache.size}`, inline: true },
        { name: "😄 Emojis", value: `${g.emojis.cache.size}`, inline: true },
        { name: "🚀 Boost Level", value: `Level ${g.premiumTier}`, inline: true },
        { name: "💎 Boosters", value: `${g.premiumSubscriptionCount || 0}`, inline: true },
      )
      .setImage(g.bannerURL({ size: 1024 }))
      .setFooter({ text: "Gamivo Marketplace", iconURL: client.user.displayAvatarURL() })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $avatar
  if (command === "avatar") {
    const target = message.mentions.users.first() || message.author;
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle(`🖼️ ${target.username}'s Avatar`)
      .setDescription(`[PNG](${target.displayAvatarURL({ extension: "png", size: 1024 })}) | [JPG](${target.displayAvatarURL({ extension: "jpg", size: 1024 })}) | [WEBP](${target.displayAvatarURL({ extension: "webp", size: 1024 })})`)
      .setImage(target.displayAvatarURL({ size: 1024, dynamic: true }))
      .setFooter({ text: `ID: ${target.id}` })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $roleinfo
  if (command === "roleinfo") {
    const role = message.mentions.roles.first() || guild.roles.cache.find(r => r.name.toLowerCase() === args.join(" ").toLowerCase());
    if (!role) return message.reply("Usage: `$roleinfo @role` or `$roleinfo Role Name`");
    const embed = new EmbedBuilder()
      .setColor(role.color || C.blue)
      .setTitle(`🎭 Role: ${role.name}`)
      .addFields(
        { name: "🆔 Role ID", value: role.id, inline: true },
        { name: "🎨 Color", value: `\`${role.hexColor}\``, inline: true },
        { name: "👥 Members", value: `${role.members.size}`, inline: true },
        { name: "📅 Created", value: `<t:${Math.floor(role.createdTimestamp / 1000)}:D>`, inline: true },
        { name: "📌 Position", value: `${role.position}`, inline: true },
        { name: "🔔 Mentionable", value: role.mentionable ? "Yes" : "No", inline: true },
        { name: "🏷️ Hoisted", value: role.hoist ? "Yes" : "No", inline: true },
        { name: "🤖 Managed", value: role.managed ? "Yes" : "No", inline: true },
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $count
  if (command === "count") {
    await guild.members.fetch().catch(() => {});
    const bots = guild.members.cache.filter(m => m.user.bot).size;
    const humans = guild.memberCount - bots;
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle("👥 Member Count")
      .addFields(
        { name: "🧑 Humans", value: `\`${humans}\``, inline: true },
        { name: "🤖 Bots", value: `\`${bots}\``, inline: true },
        { name: "📊 Total", value: `\`${guild.memberCount}\``, inline: true }
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $leaderboard
  if (command === "leaderboard") {
    const sorted = [...vouches.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 10);
    if (!sorted.length) return message.reply("❌ No vouches recorded yet.");
    const medals = ["🥇", "🥈", "🥉"];
    const list = sorted.map(([id, v], i) => `${medals[i] || `**${i + 1}.**`} <@${id}> — \`${v.count}\` vouches`).join("\n");
    const embed = new EmbedBuilder()
      .setColor(C.gold)
      .setTitle("🏆 Vouch Leaderboard")
      .setDescription(list)
      .setFooter({ text: "Gamivo Marketplace • Top Traders" })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $poll
  if (command === "poll") {
    const fullText = args.join(" ");
    const parts = fullText.split("|").map(p => p.trim()).filter(Boolean);
    if (parts.length < 3) return message.reply("Usage: `$poll <question> | option1 | option2 [| option3 ...]`\nExample: `$poll Best crypto? | BTC | ETH | SOL`");
    const [question, ...options] = parts;
    if (options.length > 9) return message.reply("❌ Maximum 9 options per poll.");
    const numberEmojis = ["1️⃣","2️⃣","3️⃣","4️⃣","5️⃣","6️⃣","7️⃣","8️⃣","9️⃣"];
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle(`📊 Poll: ${question}`)
      .setDescription(options.map((o, i) => `${numberEmojis[i]} ${o}`).join("\n"))
      .setFooter({ text: `Poll by ${message.author.tag}` })
      .setTimestamp();
    const pollMsg = await message.channel.send({ embeds: [embed] });
    for (let i = 0; i < options.length; i++) await pollMsg.react(numberEmojis[i]).catch(() => {});
    return;
  }

  // $remind
  if (command === "remind") {
    const mins = parseInt(args[0]);
    const reminder = args.slice(1).join(" ");
    if (isNaN(mins) || mins < 1 || !reminder) return message.reply("Usage: `$remind <minutes> <reminder>`\nExample: `$remind 30 Check the trade`");
    if (mins > 1440) return message.reply("❌ Max reminder time is 24 hours (1440 minutes).");
    const embed = new EmbedBuilder()
      .setColor(C.teal)
      .setTitle("⏰ Reminder Set!")
      .setDescription(`I'll remind you in **${mins} minute${mins !== 1 ? "s" : ""}**.`)
      .addFields({ name: "📝 Reminder", value: reminder })
      .setTimestamp();
    await message.channel.send({ embeds: [embed] });
    setTimeout(async () => {
      const remEmbed = new EmbedBuilder()
        .setColor(C.gold)
        .setTitle("⏰ Reminder!")
        .setDescription(`${message.author}, here's your reminder:`)
        .addFields({ name: "📝 Note", value: reminder })
        .setFooter({ text: `Set ${mins} minute${mins !== 1 ? "s" : ""} ago` })
        .setTimestamp();
      await message.author.send({ embeds: [remEmbed] }).catch(() => message.channel.send({ content: `${message.author}`, embeds: [remEmbed] }));
    }, mins * 60 * 1000);
    return;
  }

  // $calc
  if (command === "calc") {
    const expr = args.join(" ");
    if (!expr) return message.reply("Usage: `$calc <expression>` — e.g. `$calc 250 * 0.05`");
    try {
      const safe = expr.replace(/[^0-9+\-*/.() %]/g, "");
      const result = Function(`"use strict"; return (${safe})`)();
      if (typeof result !== "number" || !isFinite(result)) throw new Error();
      const embed = new EmbedBuilder()
        .setColor(C.teal)
        .setTitle("🧮 Calculator")
        .addFields(
          { name: "Expression", value: `\`${expr}\``, inline: true },
          { name: "Result", value: `\`${result}\``, inline: true }
        )
        .setTimestamp();
      return message.channel.send({ embeds: [embed] });
    } catch {
      return message.reply("❌ Invalid expression. Example: `$calc 250 * 0.05`");
    }
  }

  // $snipe
  if (command === "snipe") {
    const snipe = lastDeleted.get(message.channel.id);
    if (!snipe) return message.reply("❌ No recently deleted messages in this channel.");
    const embed = new EmbedBuilder()
      .setColor(C.orange)
      .setTitle("👻 Sniped Message")
      .setDescription(snipe.content || "*[No text content]*")
      .addFields(
        { name: "Author", value: `${snipe.author.tag}`, inline: true },
        { name: "Deleted", value: `<t:${Math.floor(snipe.deletedAt / 1000)}:R>`, inline: true }
      )
      .setFooter({ text: `In #${message.channel.name}` })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $role – toggle role
  if (command === "role") {
    if (!isSuperAdmin(member)) return message.reply("❌ You don't have permission to use this command.");
    const target = message.mentions.members.first();
    const roleName = args.slice(1).join(" ");
    if (!target || !roleName) return message.reply("Usage: `$role @user Role Name`");
    const role = guild.roles.cache.find(r => r.name.toLowerCase() === roleName.toLowerCase());
    if (!role) return message.reply(`❌ Role \`${roleName}\` not found.`);
    if (role.position >= member.roles.highest.position && !member.permissions.has(PermissionFlagsBits.Administrator)) {
      return message.reply("❌ You cannot assign a role higher than or equal to your own.");
    }
    if (target.roles.cache.has(role.id)) {
      try { await target.roles.remove(role); } catch { return message.reply("❌ I don't have permission to remove that role. Make sure my role is above it."); }
      const embed = new EmbedBuilder().setColor(C.orange).setDescription(`✅ Removed **${role.name}** from ${target}.`).setTimestamp();
      return message.channel.send({ embeds: [embed] });
    } else {
      try { await target.roles.add(role); } catch { return message.reply("❌ I don't have permission to add that role. Make sure my role is above it."); }
      const embed = new EmbedBuilder().setColor(C.green).setDescription(`✅ Added **${role.name}** to ${target}.`).setTimestamp();
      return message.channel.send({ embeds: [embed] });
    }
  }

  // ══════════════════════════════════════════════════════════
  // NEW CRYPTO COMMANDS
  // ══════════════════════════════════════════════════════════

  // $eth
  if (command === "eth") {
    const data = await getCryptoPrice("ethereum");
    const embed = new EmbedBuilder()
      .setColor(0x627EEA)
      .setTitle("⟠ Ethereum Price")
      .addFields(
        { name: "💵 Price (USD)", value: data ? `$${data.usd.toLocaleString()}` : "Unavailable", inline: true },
        { name: "📊 24h Change", value: data ? `${data.usd_24h_change?.toFixed(2)}%` : "—", inline: true }
      )
      .setFooter({ text: "Data from CoinGecko" })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $sol
  if (command === "sol") {
    const data = await getCryptoPrice("solana");
    const embed = new EmbedBuilder()
      .setColor(0x9945FF)
      .setTitle("◎ Solana Price")
      .addFields(
        { name: "💵 Price (USD)", value: data ? `$${data.usd.toLocaleString()}` : "Unavailable", inline: true },
        { name: "📊 24h Change", value: data ? `${data.usd_24h_change?.toFixed(2)}%` : "—", inline: true }
      )
      .setFooter({ text: "Data from CoinGecko" })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $crypto – any coin
  if (command === "crypto") {
    const coinId = args[0]?.toLowerCase();
    if (!coinId) return message.reply("Usage: `$crypto <coin>` — e.g. `$crypto dogecoin` or `$crypto ethereum`");
    const data = await getCryptoPrice(coinId);
    if (!data) return message.reply(`❌ Coin \`${coinId}\` not found. Use the full CoinGecko ID (e.g. \`bitcoin\`, \`ethereum\`, \`dogecoin\`).`);
    const change = data.usd_24h_change?.toFixed(2);
    const embed = new EmbedBuilder()
      .setColor(change >= 0 ? C.green : C.red)
      .setTitle(`💰 ${coinId.charAt(0).toUpperCase() + coinId.slice(1)} Price`)
      .addFields(
        { name: "💵 Price (USD)", value: `$${data.usd.toLocaleString()}`, inline: true },
        { name: "📊 24h Change", value: `${change >= 0 ? "📈" : "📉"} ${change}%`, inline: true }
      )
      .setFooter({ text: "Data from CoinGecko" })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // ══════════════════════════════════════════════════════════
  // NEW FUN COMMANDS
  // ══════════════════════════════════════════════════════════

  // $rps – rock paper scissors
  if (command === "rps") {
    const choices = ["rock", "paper", "scissors"];
    const emojis = { rock: "🪨", paper: "📄", scissors: "✂️" };
    const userChoice = args[0]?.toLowerCase();
    if (!choices.includes(userChoice)) return message.reply("Usage: `$rps <rock/paper/scissors>`");
    const botChoice = choices[Math.floor(Math.random() * 3)];
    let result, color;
    if (userChoice === botChoice) { result = "It's a **Tie!** 🤝"; color = C.yellow; }
    else if ((userChoice === "rock" && botChoice === "scissors") || (userChoice === "paper" && botChoice === "rock") || (userChoice === "scissors" && botChoice === "paper")) {
      result = "You **Win!** 🎉"; color = C.green;
    } else { result = "You **Lose!** 😈"; color = C.red; }
    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle("🎮 Rock Paper Scissors")
      .addFields(
        { name: "Your Pick", value: `${emojis[userChoice]} ${userChoice}`, inline: true },
        { name: "Bot's Pick", value: `${emojis[botChoice]} ${botChoice}`, inline: true },
        { name: "Result", value: result, inline: false }
      )
      .setFooter({ text: `Played by ${message.author.tag}` })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $joke
  if (command === "joke") {
    const jokes = [
      { setup: "Why don't scientists trust atoms?", punchline: "Because they make up everything!" },
      { setup: "Why did the Bitcoin go to therapy?", punchline: "It had too many emotional swings." },
      { setup: "What do you call a trader who never loses?", punchline: "A liar." },
      { setup: "Why do programmers prefer dark mode?", punchline: "Because light attracts bugs." },
      { setup: "What did the crypto investor say to his wife?", punchline: "'Honey, we're either buying a yacht or ramen next month.'" },
      { setup: "Why can't Bitcoin play hide and seek?", punchline: "Because it's always on the blockchain." },
      { setup: "How do you know if someone trades crypto?", punchline: "Don't worry, they'll tell you." },
      { setup: "Why did the scammer get a job?", punchline: "He needed a legit source of income to explain to his mum." },
      { setup: "What's a ghost's favourite cryptocurrency?", punchline: "BOO-tcoin." },
      { setup: "Why did the developer go broke?", punchline: "Because he used up all his cache." }
    ];
    const joke = jokes[Math.floor(Math.random() * jokes.length)];
    const embed = new EmbedBuilder()
      .setColor(C.yellow)
      .setTitle("😂 Random Joke")
      .addFields(
        { name: "Setup", value: joke.setup, inline: false },
        { name: "Punchline", value: `||${joke.punchline}||`, inline: false }
      )
      .setFooter({ text: "Click the spoiler to reveal the punchline!" })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $fact
  if (command === "fact") {
    const facts = [
      "Bitcoin was worth less than $0.01 when it launched in 2009.",
      "The first real-world Bitcoin transaction was 10,000 BTC for two pizzas in 2010.",
      "There will only ever be 21 million Bitcoins in existence.",
      "Satoshi Nakamoto, Bitcoin's creator, has never been publicly identified.",
      "Ethereum was proposed by Vitalik Buterin when he was just 19 years old.",
      "Discord was originally built as a gaming chat app before becoming general-purpose.",
      "The word 'scam' dates back to 1963 and originally meant a confidence trick.",
      "Litecoin was created in 2011 as the 'silver to Bitcoin's gold'.",
      "More than $1 billion worth of cryptocurrency is stolen in scams every year.",
      "The longest Discord username allowed is 32 characters.",
      "Solana can process up to 65,000 transactions per second.",
      "The term 'HODL' came from a typo in a 2013 Bitcoin forum post.",
    ];
    const fact = facts[Math.floor(Math.random() * facts.length)];
    const embed = new EmbedBuilder()
      .setColor(C.teal)
      .setTitle("💡 Random Fact")
      .setDescription(`> ${fact}`)
      .setFooter({ text: `Requested by ${message.author.tag}` })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $quote
  if (command === "quote") {
    const quotes = [
      { text: "The stock market is filled with individuals who know the price of everything, but the value of nothing.", author: "Philip Fisher" },
      { text: "In investing, what is comfortable is rarely profitable.", author: "Robert Arnott" },
      { text: "The best investment you can make is in yourself.", author: "Warren Buffett" },
      { text: "Risk comes from not knowing what you're doing.", author: "Warren Buffett" },
      { text: "Don't look for the needle in the haystack. Just buy the haystack.", author: "John Bogle" },
      { text: "The four most dangerous words in investing are: 'This time it's different.'", author: "Sir John Templeton" },
      { text: "Success is not final, failure is not fatal: it is the courage to continue that counts.", author: "Winston Churchill" },
      { text: "Be fearful when others are greedy and greedy only when others are fearful.", author: "Warren Buffett" },
    ];
    const q = quotes[Math.floor(Math.random() * quotes.length)];
    const embed = new EmbedBuilder()
      .setColor(C.purple)
      .setTitle("💬 Quote of the Moment")
      .setDescription(`*"${q.text}"*`)
      .addFields({ name: "— Author", value: q.author, inline: false })
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $ship
  if (command === "ship") {
    const u1 = message.mentions.users.first();
    const u2 = message.mentions.users.at(1) || message.author;
    if (!u1) return message.reply("Usage: `$ship @user1 @user2`");
    const score = Math.floor(Math.random() * 101);
    const hearts = "❤️".repeat(Math.floor(score / 20)) + "🖤".repeat(5 - Math.floor(score / 20));
    const comment = score >= 90 ? "Soulmates 💕" : score >= 70 ? "Great match! 💖" : score >= 50 ? "It could work... 🤔" : score >= 30 ? "Meh. 😐" : "Absolutely not. 💔";
    const shipName = u1.username.slice(0, Math.floor(u1.username.length / 2)) + u2.username.slice(Math.floor(u2.username.length / 2));
    const embed = new EmbedBuilder()
      .setColor(C.pink)
      .setTitle("💘 Love Ship")
      .setDescription(`**${u1.username}** + **${u2.username}** = **${shipName}**`)
      .addFields(
        { name: "💞 Love Score", value: `\`${score}%\` ${hearts}`, inline: false },
        { name: "💬 Verdict", value: comment, inline: false }
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $hug
  if (command === "hug") {
    const target = message.mentions.members.first();
    if (!target) return message.reply("Usage: `$hug @user`");
    const embed = new EmbedBuilder()
      .setColor(C.pink)
      .setTitle("🤗 Hug!")
      .setDescription(`${message.author} gave ${target} a big warm hug! 🥰`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $slap
  if (command === "slap") {
    const target = message.mentions.members.first();
    if (!target) return message.reply("Usage: `$slap @user`");
    const embed = new EmbedBuilder()
      .setColor(C.red)
      .setTitle("👋 Slap!")
      .setDescription(`${message.author} slapped ${target} across the face! 😤`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $pat
  if (command === "pat") {
    const target = message.mentions.members.first();
    if (!target) return message.reply("Usage: `$pat @user`");
    const embed = new EmbedBuilder()
      .setColor(C.emerald)
      .setTitle("✋ Pat Pat!")
      .setDescription(`${message.author} gently patted ${target} on the head. 🌟`)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $choose
  if (command === "choose") {
    const fullText = args.join(" ");
    const options = fullText.split("|").map(o => o.trim()).filter(Boolean);
    if (options.length < 2) return message.reply("Usage: `$choose option1 | option2 | option3`");
    const picked = options[Math.floor(Math.random() * options.length)];
    const embed = new EmbedBuilder()
      .setColor(C.blue)
      .setTitle("🎲 Random Choice")
      .addFields(
        { name: "Options", value: options.map((o, i) => `${i + 1}. ${o}`).join("\n"), inline: false },
        { name: "🏆 Chosen", value: `**${picked}**`, inline: false }
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $reverse
  if (command === "reverse") {
    const text = args.join(" ");
    if (!text) return message.reply("Usage: `$reverse <text>`");
    const reversed = text.split("").reverse().join("");
    const embed = new EmbedBuilder()
      .setColor(C.purple)
      .setTitle("🔄 Reversed Text")
      .addFields(
        { name: "Original", value: text, inline: false },
        { name: "Reversed", value: reversed, inline: false }
      )
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $mock
  if (command === "mock") {
    const text = args.join(" ");
    if (!text) return message.reply("Usage: `$mock <text>`");
    const mocked = text.split("").map((c, i) => i % 2 === 0 ? c.toLowerCase() : c.toUpperCase()).join("");
    const embed = new EmbedBuilder()
      .setColor(C.yellow)
      .setTitle("🧽 SpOnGeBoB MoCk")
      .setDescription(`\`${mocked}\``)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

  // $emojify
  if (command === "emojify") {
    const text = args.join(" ").toLowerCase();
    if (!text) return message.reply("Usage: `$emojify <text>`");
    const emojiMap = {
      a:"🇦",b:"🇧",c:"🇨",d:"🇩",e:"🇪",f:"🇫",g:"🇬",h:"🇭",i:"🇮",
      j:"🇯",k:"🇰",l:"🇱",m:"🇲",n:"🇳",o:"🇴",p:"🇵",q:"🇶",r:"🇷",
      s:"🇸",t:"🇹",u:"🇺",v:"🇻",w:"🇼",x:"🇽",y:"🇾",z:"🇿",
      "0":"0️⃣","1":"1️⃣","2":"2️⃣","3":"3️⃣","4":"4️⃣","5":"5️⃣","6":"6️⃣","7":"7️⃣","8":"8️⃣","9":"9️⃣"," ":"  "
    };
    const result = text.split("").map(c => emojiMap[c] || c).join(" ");
    if (result.length > 1000) return message.reply("❌ Text too long — try something shorter.");
    const embed = new EmbedBuilder()
      .setColor(C.cyan)
      .setTitle("🔤 Emojified")
      .setDescription(result)
      .setTimestamp();
    return message.channel.send({ embeds: [embed] });
  }

});

// ════════════════════════════════════════════════════════════
// MESSAGE DELETE – SNIPE TRACKER
// ════════════════════════════════════════════════════════════
client.on("messageDelete", (message) => {
  if (message.author?.bot) return;
  if (message.content) {
    lastDeleted.set(message.channel.id, {
      content: message.content,
      author: message.author,
      deletedAt: Date.now()
    });
  }
});

// ════════════════════════════════════════════════════════════
// INTERACTION HANDLER
// ════════════════════════════════════════════════════════════
client.on("interactionCreate", async (interaction) => {
  const { guild, user, member } = interaction;

  // ── MODAL SUBMIT ─────────────────────────────────────────
  if (interaction.isModalSubmit()) {
    if (interaction.customId === "trade_details_modal") {
      const tradeDetails = interaction.fields.getTextInputValue("trade_details_input");
      const tradeValue = interaction.fields.getTextInputValue("trade_value_input");
      const otherParty = interaction.fields.getTextInputValue("other_party_input");
      
      const channelName = `ticket-${user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, '');
      const existing = guild.channels.cache.find(c => c.name === channelName);
      if (existing) {
        return interaction.reply({ content: `❌ You already have an open ticket: ${existing}`, ephemeral: true });
      }

      const category = guild.channels.cache.get(TICKET_CATEGORY_ID);
      
      const permissionOverwrites = [
        { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      ];
      
      for (const mmRoleId of MM_ROLE_IDS) {
        const mmRole = guild.roles.cache.get(mmRoleId);
        if (mmRole) {
          permissionOverwrites.push({
            id: mmRoleId,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
          });
        }
      }

      const ch = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: category?.id,
        permissionOverwrites: permissionOverwrites,
      });

      const now = new Date();
      tickets.set(ch.id, { 
        owner: user.id, 
        mm: null, 
        status: "open",
        openDate: now.toISOString(),
        ticketName: channelName,
        tradeDetails: tradeDetails,
        tradeValue: tradeValue,
        otherParty: otherParty,
        addedUsers: []
      });

      const embed = new EmbedBuilder()
        .setColor(C.blue)
        .setTitle("🛡️ Gamivo Marketplace Secure Ticket")
        .setDescription(
            `Welcome, ${user}! A middleman will be with you shortly.\n\n` +
            "**Trade Details Submitted:**\n" +
            `• **Item/Service:** ${tradeDetails}\n` +
            `• **Estimated Value:** ${tradeValue}\n` +
            `• **Other Party:** ${otherParty || "Not specified"}\n\n` +
            "**Controls:**\n" +
            "✅ **Claim:** Middleman takes this trade (only MM + traders can see).\n" +
            "🔓 **Unclaim:** Release the ticket back to staff pool.\n" +
            "🔄 **Transfer:** Move to another Middleman.\n" +
            "🔒 **Close:** Ends the session (Middleman Only)."
        )
        .setFooter({ text: "Gamivo Marketplace • Professional Middleman Service" })
        .setTimestamp();

      const controlPanel = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("btn_claim").setLabel("Claim").setEmoji("✅").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId("btn_unclaim").setLabel("Unclaim").setEmoji("🔓").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("btn_transfer").setLabel("Transfer").setEmoji("🔄").setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId("btn_close").setLabel("Close").setEmoji("🔒").setStyle(ButtonStyle.Danger)
      );

      await ch.send({ 
        content: `${user} | <@&${MM_PING_ROLE_ID}>`, 
        embeds: [embed], 
        components: [controlPanel] 
      });

      return interaction.reply({ content: `✅ Ticket created: ${ch}\n\nUse \`$add @user\` to add the other trader if needed.`, ephemeral: true });
    }
  }

  // ── Button interactions ───────────────────────────────────
  if (interaction.isButton()) {

    if (interaction.customId.startsWith("dead_accept_")) {
      const [, , targetId, requesterId] = interaction.customId.split("_");
      const target = await guild.members.fetch(targetId).catch(() => null);
      
      if (!target) {
        return interaction.reply({ content: "❌ Target user not found or left server.", ephemeral: true });
      }
      
      if (user.id !== targetId) {
        return interaction.reply({ content: "❌ Only the target user can accept this role.", ephemeral: true });
      }
      
      const role = guild.roles.cache.get(DEAD_ROLE_ID);
      if (!role) {
        return interaction.reply({ content: "❌ Dead role not found. Contact administrator.", ephemeral: true });
      }
      
      await target.roles.add(role).catch(() => {});
      
      const embed = new EmbedBuilder()
        .setColor(C.green)
        .setTitle("✅ Role Assignment Confirmed")
        .setDescription(`**User:** ${target}\n**Role Assigned:** <@&${DEAD_ROLE_ID}>\n**Processed by:** ${user}\n**Requested by:** <@${requesterId}>\n**Time:** <t:${Math.floor(Date.now()/1000)}:F>`)
        .setFooter({ text: "Gamivo Marketplace Role Management • Action Logged" })
        .setTimestamp();
      
      await interaction.message.edit({ embeds: [embed], components: [] });
      return interaction.reply({ content: "✅ Role accepted and assigned successfully.", ephemeral: true });
    }

    if (interaction.customId.startsWith("dead_decline_")) {
      const [, , targetId, requesterId] = interaction.customId.split("_");
      const target = await guild.members.fetch(targetId).catch(() => null);
      
      if (user.id !== targetId) {
        return interaction.reply({ content: "❌ Only the target user can decline this role.", ephemeral: true });
      }
      
      const embed = new EmbedBuilder()
        .setColor(C.red)
        .setTitle("❌ Role Assignment Declined")
        .setDescription(`**User:** ${target || "Unknown"}\n**Role:** <@&${DEAD_ROLE_ID}>\n**Status:** Declined by user\n**Time:** <t:${Math.floor(Date.now()/1000)}:F>`)
        .setFooter({ text: "Gamivo Marketplace Role Management • Action Logged" })
        .setTimestamp();
      
      await interaction.message.edit({ embeds: [embed], components: [] });
      return interaction.reply({ content: "Role offer declined.", ephemeral: true });
    }

    // ── HELP BUTTONS ─────────────────────────────────────────
    if (interaction.customId === "help_mm") {
      const embed = new EmbedBuilder()
        .setColor(C.blue)
        .setTitle("🛡️ Middleman Quick Guide")
        .setDescription("Everything you need to know about our middleman services.")
        .addFields(
          { name: "Opening a Ticket", value: "Click **Request Middleman** and fill in your trade details in the popup form.", inline: false },
          { name: "Fee Structure", value: "• Under $50: $5 flat\n• $50-$500: 10%\n• Over $500: 5%\nUse `$mmfee` for details.", inline: false },
          { name: "The Process", value: "1. Submit trade details via form\n2. Wait for an MM to claim\n3. Deposit assets to MM\n4. MM verifies with both parties\n5. MM releases assets to recipient", inline: false },
          { name: "Privacy", value: "When an MM **claims** a ticket, only that MM and the traders can see it. Other MMs are locked out until unclaimed.", inline: false }
        )
        .setFooter({ text: "Gamivo Marketplace • Trusted Trading", iconURL: guild.iconURL() })
        .setTimestamp();
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (interaction.customId === "help_rules") {
      const embed = new EmbedBuilder()
        .setColor(C.blue)
        .setTitle("📜 Server Rules")
        .setDescription("Breaking rules may result in warnings, timeouts, or bans.")
        .addFields(
          { name: "1️⃣ Follow Discord ToS", value: "All Discord Terms of Service and Community Guidelines must be followed.", inline: false },
          { name: "2️⃣ No Doxxing/Impersonation", value: "Don't share personal info without consent. No impersonating staff or MMs.", inline: false },
          { name: "3️⃣ Content Standards", value: "Keep all content SFW. No NSFW, graphic, or disturbing content.", inline: false },
          { name: "4️⃣ Use Correct Channels", value: "Read channel descriptions and post in appropriate channels only.", inline: false },
          { name: "5️⃣ No Illegal Activity", value: "No piracy, hacking, fraud, or promotion of illegal services.", inline: false }
        )
        .setFooter({ text: "Gamivo Marketplace • Safe Community", iconURL: guild.iconURL() })
        .setTimestamp();
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (interaction.customId === "help_scam") {
      const embed = new EmbedBuilder()
        .setColor(C.red)
        .setTitle("🛡️ Anti-Scam Safety Guide")
        .setDescription("Protect yourself from common trading scams.")
        .addFields(
          { name: "🚨 Common Scams", value: "• Fake payment screenshots\n• Impersonators (check IDs carefully!)\n• Phishing links and fake bots\n• 'Send first, I'm trusted' claims", inline: false },
          { name: "✅ Verification Steps", value: "• Always verify payments in your actual account\n• Check vouch history with `$vouches`\n• Keep screenshots of all conversations\n• Use official MMs only (check their role)", inline: false },
          { name: "🔐 Account Security", value: "• Enable 2FA on all accounts\n• Never share passwords or sensitive info\n• Use unique, strong passwords\n• Report suspicious users immediately", inline: false },
          { name: "🆘 Reporting", value: "If you encounter a scammer, report immediately to staff with evidence.", inline: false }
        )
        .setFooter({ text: "Gamivo Marketplace • Stay Safe", iconURL: guild.iconURL() })
        .setTimestamp();
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // ── OPEN TICKET MODAL ─────────────────────────────────────
    if (interaction.customId === "open_ticket") {
      const modal = new ModalBuilder()
        .setCustomId("trade_details_modal")
        .setTitle("Trade Details");

      const tradeDetailsInput = new TextInputBuilder()
        .setCustomId("trade_details_input")
        .setLabel("What are you trading?")
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder("e.g., Dragon Cannelloni, 1000 Robux, Crypto...")
        .setRequired(true)
        .setMaxLength(1000);

      const tradeValueInput = new TextInputBuilder()
        .setCustomId("trade_value_input")
        .setLabel("Estimated Value")
        .setStyle(TextInputStyle.Short)
        .setPlaceholder("e.g., $70 USD, 0.5 BTC...")
        .setRequired(true)
        .setMaxLength(100);

      const otherPartyInput = new TextInputBuilder()
        .setCustomId("other_party_input")
        .setLabel("Other Party (optional)")
        .setStyle(TextInputStyle.Short)
        .setPlaceholder("Discord username of the person you're trading with")
        .setRequired(false)
        .setMaxLength(100);

      modal.addComponents(
        new ActionRowBuilder().addComponents(tradeDetailsInput),
        new ActionRowBuilder().addComponents(tradeValueInput),
        new ActionRowBuilder().addComponents(otherPartyInput)
      );

      await interaction.showModal(modal);
    }

    // ── TICKET CONTROL ────────────────────────────────────────
    if (interaction.customId === "btn_claim") {
      if (!hasMM(member)) {
        return interaction.reply({ content: "❌ Only Middlemen can claim tickets.", ephemeral: true });
      }
      
      const ticket = tickets.get(interaction.channel.id);
      if (!ticket) {
        return interaction.reply({ content: "❌ This is not a valid ticket channel.", ephemeral: true });
      }
      
      if (ticket.mm) {
        return interaction.reply({ content: "❌ This ticket is already claimed by another Middleman.", ephemeral: true });
      }
      
      ticket.mm = user.id;
      ticket.status = "claimed";
      tickets.set(interaction.channel.id, ticket);
      
      const channel = interaction.channel;
      
      for (const mmRoleId of MM_ROLE_IDS) {
        await channel.permissionOverwrites.delete(mmRoleId).catch(() => {});
      }
      await channel.permissionOverwrites.delete(MM_PING_ROLE_ID).catch(() => {});
      
      await channel.permissionOverwrites.edit(user.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true
      }).catch(() => {});
      
      await channel.permissionOverwrites.edit(ticket.owner, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true
      }).catch(() => {});
      
      const embed = new EmbedBuilder()
        .setColor(C.green)
        .setTitle("✅ Ticket Claimed & Locked")
        .setDescription(`${user} has claimed this ticket.\n\n🔒 **Channel is now PRIVATE**\nOnly **${user}** (Middleman) and the traders can see this channel.\n\nOther Middlemen have been locked out. Use **Unclaim** to reopen to all MMs.`)
        .setTimestamp();
        
      await interaction.channel.send({ embeds: [embed] });
      return interaction.reply({ content: "✅ You have claimed this ticket. Other MMs can no longer see this channel.", ephemeral: true });
    }

    if (interaction.customId === "btn_unclaim") {
      if (!hasMM(member)) {
        return interaction.reply({ content: "❌ Only Middlemen can unclaim tickets.", ephemeral: true });
      }
      
      const ticket = tickets.get(interaction.channel.id);
      if (!ticket) {
        return interaction.reply({ content: "❌ This is not a valid ticket channel.", ephemeral: true });
      }
      
      if (ticket.mm !== user.id && !isAdmin(member)) {
        return interaction.reply({ content: "❌ Only the Middleman who claimed this ticket can unclaim it.", ephemeral: true });
      }
      
      ticket.mm = null;
      ticket.status = "open";
      tickets.set(interaction.channel.id, ticket);
      
      const channel = interaction.channel;
      
      await channel.permissionOverwrites.delete(user.id).catch(() => {});
      
      for (const mmRoleId of MM_ROLE_IDS) {
        const mmRole = guild.roles.cache.get(mmRoleId);
        if (mmRole) {
          await channel.permissionOverwrites.edit(mmRoleId, {
            ViewChannel: true,
            SendMessages: true,
            ReadMessageHistory: true
          }).catch(() => {});
        }
      }
      
      await channel.permissionOverwrites.edit(ticket.owner, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true
      }).catch(() => {});
      
      await channel.permissionOverwrites.edit(DEAD_ROLE_ID, {
        ViewChannel: true,
        SendMessages: false,
        ReadMessageHistory: true
      }).catch(() => {});
      
      const embed = new EmbedBuilder()
        .setColor(C.yellow)
        .setTitle("🔓 Ticket Released to Pool")
        .setDescription(`${user} has unclaimed this ticket.\n\n✅ **Channel is now OPEN to all Middlemen**\nAny Middleman can now view and claim this ticket.`)
        .setTimestamp();
        
      await interaction.channel.send({ embeds: [embed] });
      return interaction.reply({ content: "🔓 You have unclaimed this ticket. Channel reopened to all MMs.", ephemeral: true });
    }

    if (interaction.customId === "btn_transfer") {
      if (!hasMM(member)) {
        return interaction.reply({ content: "❌ Only Middlemen can transfer tickets.", ephemeral: true });
      }
      return interaction.reply({ content: "🔄 Use `$transfer @middleman` command to transfer this ticket to another MM.", ephemeral: true });
    }

    if (interaction.customId === "btn_close") {
      if (!hasMM(member)) {
        return interaction.reply({ content: "❌ Only Middlemen can close tickets.", ephemeral: true });
      }
      
      const ticket = tickets.get(interaction.channel.id);
      if (!ticket) {
        return interaction.reply({ content: "❌ This is not a valid ticket channel.", ephemeral: true });
      }
      
      if (ticket.mm && ticket.mm !== user.id && !isAdmin(member)) {
        return interaction.reply({ content: "❌ Only the assigned Middleman can close this ticket.", ephemeral: true });
      }
      
      if (ticket) {
        const owner = await client.users.fetch(ticket.owner).catch(() => null);
        if (owner) {
          const closeDate = new Date();
          const openDate = ticket.openDate ? new Date(ticket.openDate) : new Date();
          const dmEmbed = new EmbedBuilder()
            .setColor(C.blue)
            .setTitle("Ticket Closed")
            .setDescription(`Your ticket has been closed in **${guild.name}**!`)
            .addFields(
              { 
                name: "Ticket Information", 
                value: `• **Open Date:** ${openDate.toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric', hour12: true })}\n• **Panel Name:** Support\n• **Ticket Name:** ${interaction.channel.name}`,
                inline: false 
              },
              { 
                name: "Close Information", 
                value: `• **Closed By:** ${user.tag}\n• **Close Date:** ${closeDate.toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric', hour12: true })}\n• **Close Reason:** No further action required.`,
                inline: false 
              }
            )
            .setFooter({ text: "Gamivo Marketplace • Ticketing System" })
            .setTimestamp();
          
          await owner.send({ embeds: [dmEmbed] }).catch(() => {});
        }
      }
      
      await interaction.deferReply();
      await interaction.editReply("🔒 Closing ticket in 5 seconds...");
      
      setTimeout(async () => {
        tickets.delete(interaction.channel.id);
        await interaction.channel.delete().catch(() => {});
      }, 5000);
      return;
    }

    // ── MM Info buttons ──────────────────────────────────────
    if (interaction.customId === "mminfo_understood") {
      return interaction.reply({ content: "✅ Great! You can now proceed with the trade. A middleman will assist you.", ephemeral: true });
    }
    if (interaction.customId === "mminfo_notunderstood") {
      return interaction.reply({ content: "❓ No worries! Please open a ticket using the **Request Middleman** button and ask a middleman to explain further.", ephemeral: true });
    }

    // ── Fee buttons ──────────────────────────────────────────
    if (interaction.customId === "fee_50") {
      const embed = new EmbedBuilder().setColor(C.blue).setTitle("💳 50% Fee Split")
        .setDescription("Both parties each pay **50%** of the applicable middleman fee.\n\nExample: 5% fee on a $100 trade = **$5 total** → each party pays $2.50.");
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
    if (interaction.customId === "fee_100") {
      const embed = new EmbedBuilder().setColor(C.blue).setTitle("💳 100% Fee Payer")
        .setDescription("One party covers the entire middleman fee.\n\nExample: 5% fee on a $100 trade = **$5 total** → one party pays $5.");
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // ── Confirmation buttons ─────────────────────────────────
    if (interaction.customId === "confirm_yes") return interaction.reply({ content: `✅ ${user} has confirmed the terms.` });
    if (interaction.customId === "confirm_no") return interaction.reply({ content: `❌ ${user} has declined the terms.` });

    // ── Trade Confirmation ────────────────────────────────────
    if (interaction.customId.startsWith("ctrade_")) {
      const [_, action, authId, targetId] = interaction.customId.split("_");
      if (user.id !== authId && user.id !== targetId) return interaction.reply({ content: "❌ You are not part of this trade.", ephemeral: true });
      if (action === "yes") return interaction.reply({ content: `✅ ${user} has **confirmed** the trade.` });
      if (action === "no") return interaction.reply({ content: `❌ ${user} has **declined** the trade.` });
    }
  }

  // ── Select menu interactions ──────────────────────────────

  // Help category select
  if (interaction.isStringSelectMenu() && interaction.customId === "help_category_select") {
    const key = interaction.values[0];
    const helpCategories = {
      staff: { label: "🛡️ Staff & Moderation", color: 0xED4245, pages: [[{name:"dead",desc:"Consent-based Dead role assignment"},{name:"sybau @user",desc:"Timeout user 5 min"},{name:"unmute @user",desc:"Remove timeout"},{name:"gtfo @user [reason]",desc:"Permanently ban user"},{name:"kick @user [reason]",desc:"Kick user from server"},{name:"unban @user",desc:"Unban a user"},{name:"timed @user <mins>",desc:"Custom duration timeout"},{name:"lock [#ch]",desc:"Lock channel"}],[{name:"unlock [#ch]",desc:"Unlock channel"},{name:"slowmode <secs>",desc:"Set slowmode (0=off)"},{name:"purge <1-500>",desc:"Bulk delete messages"},{name:"clearchannel",desc:"Wipe entire channel"},{name:"demo @user",desc:"Strip all roles"},{name:"canceldemo @user",desc:"Restore roles"},{name:"massdm @role <text>",desc:"DM role members"},{name:"manageban ban/unban @user",desc:"Ban/unban"}],[{name:"antinuke on/off",desc:"Toggle anti-nuke"},{name:"antinuke whitelist add/remove @user",desc:"Manage whitelist"},{name:"antinuke snapshot",desc:"Save server state"},{name:"say <msg>",desc:"Bot says (Admin)"},{name:"announce #ch <msg>",desc:"Announcement embed"},{name:"nick @user <name>",desc:"Change nickname"},{name:"topic <text>",desc:"Set channel topic"},{name:"steal <emoji> [name]",desc:"Copy emoji from server"}]] },
      utility: { label: "🔧 Utility & Info", color: 0x5865F2, pages: [[{name:"ping",desc:"Bot latency"},{name:"uptime",desc:"Bot uptime"},{name:"botinfo",desc:"Bot details"},{name:"serverinfo",desc:"Server details"},{name:"avatar [@user]",desc:"Display avatar"},{name:"w [@user]",desc:"User profile"},{name:"roleinfo <@role>",desc:"Role details"},{name:"count",desc:"Member breakdown"}],[{name:"stats",desc:"Server metrics"},{name:"leaderboard",desc:"Top vouch leaderboard"},{name:"vouches [@user]",desc:"Reputation profile"},{name:"vouch @user [note]",desc:"Leave a review"},{name:"afk [reason]",desc:"Set AFK"},{name:"vacation",desc:"Vacation mode"},{name:"poll <q>|opt1|opt2",desc:"Create poll"},{name:"remind <mins> <msg>",desc:"Set reminder"}],[{name:"calc <expr>",desc:"Calculator"},{name:"choose opt1|opt2",desc:"Random choice"},{name:"snipe",desc:"Last deleted message"},{name:"rules",desc:"Server rules"},{name:"scamsafety",desc:"Anti-scam guide"},{name:"howtoalt",desc:"Alt policy"}]] },
      crypto: { label: "💰 Crypto & Economy", color: 0xF1C40F, pages: [[{name:"btc",desc:"Bitcoin price"},{name:"eth",desc:"Ethereum price"},{name:"ltc",desc:"Litecoin price"},{name:"sol",desc:"Solana price"},{name:"crypto <coinid>",desc:"Any coin price"},{name:"mmfee",desc:"Middleman fee structure"},{name:"leaderboard",desc:"Top traders"},{name:"vouches [@user]",desc:"Trust score"}]] },
      tickets: { label: "🎟️ Tickets & Middleman", color: 0x1ABC9C, pages: [[{name:"setupmm",desc:"Deploy MM panel"},{name:"setup",desc:"Open MM ticket"},{name:"mminfo",desc:"About middlemen"},{name:"mminfo2",desc:"Trade process guide"},{name:"mmfee",desc:"Fee structure"},{name:"confirm",desc:"Trade confirmation"},{name:"confirmtrade @user",desc:"Request confirmation"},{name:"claim",desc:"MM: Claim ticket"}],[{name:"unclaim",desc:"MM: Release ticket"},{name:"add @user",desc:"Add user to ticket"},{name:"transfer @mm",desc:"Transfer ticket"},{name:"close",desc:"MM: Close ticket"},{name:"complete",desc:"MM: Mark trade done"},{name:"rename <name>",desc:"Rename ticket channel"}]] },
      roles: { label: "👥 Role Management", color: 0x9B59B6, pages: [[{name:"role @user <name>",desc:"Toggle role on/off"},{name:"roleadd @user <role>",desc:"Add role (Super Admin)"},{name:"roleremove @user <role>",desc:"Remove role"},{name:"manageroles @user",desc:"Interactive role panel"},{name:"roleall",desc:"Give Member to all"},{name:"demote [@user]",desc:"Strip staff roles"},{name:"restore @user",desc:"Restore staff roles"},{name:"checkroles",desc:"Verify roles exist"}]] },
      warnings: { label: "⚠️ Warning System", color: 0xFEE75C, pages: [[{name:"warn @user [reason]",desc:"Issue warning"},{name:"warns [@user]",desc:"View warnings"},{name:"warnings [@user]",desc:"Alias for warns"},{name:"deletewarn @user <#>",desc:"Remove a warning"},{name:"clearwarns @user",desc:"Clear all warnings"}]] },
      fun: { label: "🎉 Fun & Games", color: 0xFF69B4, pages: [[{name:"coinflip",desc:"Heads or Tails"},{name:"dice [sides]",desc:"Roll dice"},{name:"8ball <q>",desc:"Magic 8-ball"},{name:"rps <choice>",desc:"Rock paper scissors"},{name:"roast @user",desc:"Send a roast"},{name:"compliment @user",desc:"Send compliment"},{name:"hug @user",desc:"Give a hug"},{name:"slap @user",desc:"Slap someone"}],[{name:"pat @user",desc:"Pat someone"},{name:"ship @u1 @u2",desc:"Love ship"},{name:"rate <thing>",desc:"Rate anything"},{name:"meme",desc:"Random meme"},{name:"joke",desc:"Random joke"},{name:"fact",desc:"Random fact"},{name:"quote",desc:"Inspirational quote"},{name:"dih",desc:"Personality measurer™"}],[{name:"reverse <text>",desc:"Reverse text"},{name:"mock <text>",desc:"SpOnGeBoB mock"},{name:"emojify <text>",desc:"Text to emojis"},{name:"choose opt1|opt2",desc:"Pick random option"}]] },
      setup: { label: "⚙️ Server Setup", color: 0x2C3E50, pages: [[{name:"start",desc:"Server init wizard"},{name:"makechannels",desc:"Create channel structure"},{name:"setupmm",desc:"Deploy MM panel"},{name:"embed <color> <text> #ch",desc:"Send styled embed"},{name:"sendchannels <msg> <id>",desc:"Send to channel"},{name:"announce #ch <msg>",desc:"Post announcement"},{name:"giveaway <prize> <mins>",desc:"Start giveaway"},{name:"steal <emoji> [name]",desc:"Copy emoji"}]] }
    };

    const cat = helpCategories[key];
    if (!cat) return interaction.reply({ content: "❌ Unknown category.", ephemeral: true });

    const pageIndex = 0;
    const page = cat.pages[pageIndex];
    const totalPages = cat.pages.length;

    const embed = new EmbedBuilder()
      .setColor(cat.color)
      .setTitle(`${cat.label}`)
      .setDescription(page.map(c => `\`$${c.name}\` — ${c.desc}`).join("\n"))
      .setFooter({ text: `Page 1/${totalPages} • Use buttons below to navigate • Gamivo Marketplace`, iconURL: interaction.client.user.displayAvatarURL() })
      .setTimestamp();

    const navRow = new ActionRowBuilder();
    if (totalPages > 1) {
      navRow.addComponents(
        new ButtonBuilder().setCustomId(`help_page_${key}_0_prev`).setLabel("◀ Prev").setStyle(ButtonStyle.Secondary).setDisabled(true),
        new ButtonBuilder().setCustomId(`help_page_${key}_0_next`).setLabel("Next ▶").setStyle(ButtonStyle.Primary).setDisabled(totalPages <= 1)
      );
      return interaction.reply({ embeds: [embed], components: [navRow], ephemeral: true });
    }
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }

  // Help page navigation buttons
  if (interaction.isButton() && interaction.customId.startsWith("help_page_")) {
    const parts = interaction.customId.split("_");
    const key = parts[2];
    const currentPage = parseInt(parts[3]);
    const direction = parts[4];
    const newPage = direction === "next" ? currentPage + 1 : currentPage - 1;

    const helpCatPages = {
      staff: { label: "🛡️ Staff & Moderation", color: 0xED4245, pages: [[{name:"dead",desc:"Consent-based Dead role"},{name:"sybau @user",desc:"5 min timeout"},{name:"unmute @user",desc:"Remove timeout"},{name:"gtfo @user [reason]",desc:"Permanent ban"},{name:"kick @user [reason]",desc:"Kick from server"},{name:"unban @user",desc:"Unban user"},{name:"timed @user <mins>",desc:"Custom timeout"},{name:"lock [#ch]",desc:"Lock channel"}],[{name:"unlock [#ch]",desc:"Unlock channel"},{name:"slowmode <secs>",desc:"Set slowmode"},{name:"purge <1-500>",desc:"Bulk delete"},{name:"clearchannel",desc:"Wipe channel"},{name:"demo @user",desc:"Strip all roles"},{name:"canceldemo @user",desc:"Restore roles"},{name:"massdm @role <text>",desc:"DM members"},{name:"manageban ban/unban @user",desc:"Ban/unban"}],[{name:"antinuke on/off",desc:"Toggle anti-nuke"},{name:"antinuke whitelist add/remove @u",desc:"Whitelist"},{name:"say <msg>",desc:"Bot says"},{name:"announce #ch <msg>",desc:"Announcement"},{name:"nick @user <name>",desc:"Nickname"},{name:"topic <text>",desc:"Channel topic"},{name:"steal <emoji>",desc:"Steal emoji"},{name:"embed <color> <text> #ch",desc:"Send embed"}]] },
      utility: { label: "🔧 Utility & Info", color: 0x5865F2, pages: [[{name:"ping",desc:"Latency"},{name:"uptime",desc:"Uptime"},{name:"botinfo",desc:"Bot info"},{name:"serverinfo",desc:"Server info"},{name:"avatar [@user]",desc:"Show avatar"},{name:"w [@user]",desc:"User profile"},{name:"roleinfo <@role>",desc:"Role info"},{name:"count",desc:"Member count"}],[{name:"stats",desc:"Server metrics"},{name:"leaderboard",desc:"Vouch leaderboard"},{name:"vouches [@user]",desc:"Rep profile"},{name:"vouch @user [note]",desc:"Leave review"},{name:"afk [reason]",desc:"Set AFK"},{name:"vacation",desc:"Vacation mode"},{name:"poll <q>|opt1|opt2",desc:"Create poll"},{name:"remind <mins> <msg>",desc:"Reminder"}],[{name:"calc <expr>",desc:"Calculator"},{name:"choose opt1|opt2",desc:"Random choice"},{name:"snipe",desc:"Last deleted msg"},{name:"rules",desc:"Server rules"},{name:"scamsafety",desc:"Scam guide"},{name:"howtoalt",desc:"Alt policy"}]] },
      crypto: { label: "💰 Crypto & Economy", color: 0xF1C40F, pages: [[{name:"btc",desc:"Bitcoin"},{name:"eth",desc:"Ethereum"},{name:"ltc",desc:"Litecoin"},{name:"sol",desc:"Solana"},{name:"crypto <id>",desc:"Any coin"},{name:"mmfee",desc:"MM fees"},{name:"leaderboard",desc:"Top traders"},{name:"vouches",desc:"Trust score"}]] },
      tickets: { label: "🎟️ Tickets", color: 0x1ABC9C, pages: [[{name:"setupmm",desc:"MM panel"},{name:"setup",desc:"Open ticket"},{name:"mminfo",desc:"About MMs"},{name:"mminfo2",desc:"Trade process"},{name:"mmfee",desc:"Fees"},{name:"confirm",desc:"Confirm trade"},{name:"confirmtrade @user",desc:"Request confirm"},{name:"claim",desc:"Claim ticket"}],[{name:"unclaim",desc:"Release ticket"},{name:"add @user",desc:"Add to ticket"},{name:"transfer @mm",desc:"Transfer ticket"},{name:"close",desc:"Close ticket"},{name:"complete",desc:"Mark done"},{name:"rename <name>",desc:"Rename ticket"}]] },
      roles: { label: "👥 Role Management", color: 0x9B59B6, pages: [[{name:"role @user <name>",desc:"Toggle role"},{name:"roleadd @user <r>",desc:"Add role"},{name:"roleremove @user <r>",desc:"Remove role"},{name:"manageroles @user",desc:"Role panel"},{name:"roleall",desc:"Mass give Member"},{name:"demote [@user]",desc:"Strip staff roles"},{name:"restore @user",desc:"Restore roles"},{name:"checkroles",desc:"Check roles"}]] },
      warnings: { label: "⚠️ Warnings", color: 0xFEE75C, pages: [[{name:"warn @user [reason]",desc:"Warn user"},{name:"warns [@user]",desc:"View warns"},{name:"warnings [@user]",desc:"View warns"},{name:"deletewarn @user <#>",desc:"Delete warn"},{name:"clearwarns @user",desc:"Clear all warns"}]] },
      fun: { label: "🎉 Fun & Games", color: 0xFF69B4, pages: [[{name:"coinflip",desc:"Flip coin"},{name:"dice [sides]",desc:"Roll dice"},{name:"8ball <q>",desc:"8-ball"},{name:"rps <choice>",desc:"Rock paper scissors"},{name:"roast @user",desc:"Roast"},{name:"compliment @user",desc:"Compliment"},{name:"hug @user",desc:"Hug"},{name:"slap @user",desc:"Slap"}],[{name:"pat @user",desc:"Pat"},{name:"ship @u1 @u2",desc:"Ship"},{name:"rate <thing>",desc:"Rate"},{name:"meme",desc:"Meme"},{name:"joke",desc:"Joke"},{name:"fact",desc:"Fact"},{name:"quote",desc:"Quote"},{name:"dih",desc:"Personality™"}],[{name:"reverse <text>",desc:"Reverse"},{name:"mock <text>",desc:"Mock"},{name:"emojify <text>",desc:"Emojify"},{name:"choose opt1|opt2",desc:"Random pick"}]] },
      setup: { label: "⚙️ Server Setup", color: 0x2C3E50, pages: [[{name:"start",desc:"Init wizard"},{name:"makechannels",desc:"Create channels"},{name:"setupmm",desc:"MM panel"},{name:"embed <c> <t> #ch",desc:"Send embed"},{name:"sendchannels <m> <id>",desc:"Send to channel"},{name:"announce #ch <msg>",desc:"Announcement"},{name:"giveaway <p> <m>",desc:"Giveaway"},{name:"steal <emoji>",desc:"Steal emoji"}]] }
    };

    const cat = helpCatPages[key];
    if (!cat || newPage < 0 || newPage >= cat.pages.length) return interaction.reply({ content: "❌ Invalid page.", ephemeral: true });

    const page = cat.pages[newPage];
    const embed = new EmbedBuilder()
      .setColor(cat.color)
      .setTitle(`${cat.label}`)
      .setDescription(page.map(c => `\`$${c.name}\` — ${c.desc}`).join("\n"))
      .setFooter({ text: `Page ${newPage + 1}/${cat.pages.length} • Gamivo Marketplace`, iconURL: interaction.client.user.displayAvatarURL() })
      .setTimestamp();

    const navRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`help_page_${key}_${newPage}_prev`).setLabel("◀ Prev").setStyle(ButtonStyle.Secondary).setDisabled(newPage === 0),
      new ButtonBuilder().setCustomId(`help_page_${key}_${newPage}_next`).setLabel("Next ▶").setStyle(ButtonStyle.Primary).setDisabled(newPage >= cat.pages.length - 1)
    );

    return interaction.update({ embeds: [embed], components: [navRow] });
  }

  if (interaction.isStringSelectMenu() && interaction.customId.startsWith("manageroles_")) {
    if (!isAdmin(member)) return interaction.reply({ content: "❌ Admin only.", ephemeral: true });
    const targetId = interaction.customId.split("_")[1];
    const target = await interaction.guild.members.fetch(targetId).catch(() => null);
    if (!target) return interaction.reply({ content: "❌ Member not found.", ephemeral: true });
    const idx = parseInt(interaction.values[0].split("_")[1]);
    const roleName = STAFF_ROLES[idx];
    const role = interaction.guild.roles.cache.find(r => r.name === roleName);
    if (!role) return interaction.reply({ content: `❌ Role "${roleName}" not found.`, ephemeral: true });
    if (target.roles.cache.has(role.id)) {
      try { await target.roles.remove(role); } catch { return interaction.reply({ content: "❌ Missing permissions to remove that role.", ephemeral: true }); }
      return interaction.reply({ content: `✅ Removed **${roleName}** from ${target.user.tag}.`, ephemeral: true });
    } else {
      try { await target.roles.add(role); } catch { return interaction.reply({ content: "❌ Missing permissions to add that role.", ephemeral: true }); }
      return interaction.reply({ content: `✅ Added **${roleName}** to ${target.user.tag}.`, ephemeral: true });
    }
  }
});

// ════════════════════════════════════════════════════════════
// READY
// ════════════════════════════════════════════════════════════
client.once("clientReady", () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  loadData();
  client.user.setActivity("$help | Gamivo Marketplace", { type: 3 });
});

// ════════════════════════════════════════════════════════════

client.login(TOKEN).catch(err => {
  console.error("❌ Failed to login:", err.message);
  process.exit(1);
});