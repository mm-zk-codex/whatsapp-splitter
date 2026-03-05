class Router {
  constructor(tokens, logger) {
    this.tokens = tokens;
    this.logger = logger;

    // Build reverse index: group JID -> list of tokens that care about it
    this.groupToTokens = {};
    for (const [token, cfg] of Object.entries(tokens)) {
      for (const group of cfg.groups || []) {
        if (!this.groupToTokens[group]) this.groupToTokens[group] = [];
        this.groupToTokens[group].push(token);
      }
    }
  }

  // Find which tokens should receive this message
  getTargetTokens(jid) {
    return this.groupToTokens[jid] || [];
  }

  // Validate a token and check if it's allowed to message a given JID
  canAccess(token, jid) {
    const cfg = this.tokens[token];
    if (!cfg) return false;
    return (cfg.groups || []).includes(jid);
  }

  getConfig(token) {
    return this.tokens[token] || null;
  }

  // Route an incoming WhatsApp message to the appropriate bot webhooks
  async routeIncoming(msg) {
    const jid = msg.key.remoteJid;
    const tokens = this.getTargetTokens(jid);

    if (tokens.length === 0) {
      this.logger.debug({ jid }, "No route for message");
      return;
    }

    const payload = {
      event: "message",
      data: {
        key: msg.key,
        message: msg.message,
        messageTimestamp: msg.messageTimestamp,
        pushName: msg.pushName,
        remoteJid: jid,
        participant: msg.key.participant || null,
        text: extractText(msg),
      },
    };

    for (const token of tokens) {
      const cfg = this.tokens[token];
      if (!cfg.webhook) continue;

      try {
        const res = await fetch(cfg.webhook, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Token": token,
          },
          body: JSON.stringify(payload),
        });
        this.logger.info(
          { bot: cfg.name, status: res.status },
          "Webhook delivered"
        );
      } catch (err) {
        this.logger.error({ bot: cfg.name, err: err.message }, "Webhook failed");
      }
    }
  }
}

function extractText(msg) {
  const m = msg.message;
  if (!m) return null;
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    null
  );
}

module.exports = { Router };
