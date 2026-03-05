const express = require("express");

function createServer(sock, router, config, logger) {
  const app = express();
  app.use(express.json({ limit: "10mb" }));

  // Auth middleware - extracts token from Bearer header
  function auth(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Missing Bearer token" });
    }
    const token = header.slice(7);
    const cfg = router.getConfig(token);
    if (!cfg) {
      return res.status(403).json({ error: "Invalid token" });
    }
    req.botToken = token;
    req.botConfig = cfg;
    next();
  }

  // Send a text message
  app.post("/api/sendMessage", auth, async (req, res) => {
    const { jid, text } = req.body;
    if (!jid || !text) {
      return res.status(400).json({ error: "jid and text are required" });
    }
    if (!router.canAccess(req.botToken, jid)) {
      return res.status(403).json({ error: "Not allowed to message this JID" });
    }
    try {
      const result = await sock.sendMessage(jid, { text });
      res.json({ success: true, key: result.key });
    } catch (err) {
      logger.error(err, "sendMessage failed");
      res.status(500).json({ error: err.message });
    }
  });

  // Send an image
  app.post("/api/sendImage", auth, async (req, res) => {
    const { jid, imageUrl, caption } = req.body;
    if (!jid || !imageUrl) {
      return res.status(400).json({ error: "jid and imageUrl are required" });
    }
    if (!router.canAccess(req.botToken, jid)) {
      return res.status(403).json({ error: "Not allowed to message this JID" });
    }
    try {
      const result = await sock.sendMessage(jid, {
        image: { url: imageUrl },
        caption: caption || "",
      });
      res.json({ success: true, key: result.key });
    } catch (err) {
      logger.error(err, "sendImage failed");
      res.status(500).json({ error: err.message });
    }
  });

  // Send a document/file
  app.post("/api/sendDocument", auth, async (req, res) => {
    const { jid, documentUrl, mimetype, fileName } = req.body;
    if (!jid || !documentUrl) {
      return res.status(400).json({ error: "jid and documentUrl are required" });
    }
    if (!router.canAccess(req.botToken, jid)) {
      return res.status(403).json({ error: "Not allowed to message this JID" });
    }
    try {
      const result = await sock.sendMessage(jid, {
        document: { url: documentUrl },
        mimetype: mimetype || "application/octet-stream",
        fileName: fileName || "file",
      });
      res.json({ success: true, key: result.key });
    } catch (err) {
      logger.error(err, "sendDocument failed");
      res.status(500).json({ error: err.message });
    }
  });

  // React to a message
  app.post("/api/sendReaction", auth, async (req, res) => {
    const { jid, messageKey, emoji } = req.body;
    if (!jid || !messageKey || !emoji) {
      return res
        .status(400)
        .json({ error: "jid, messageKey, and emoji are required" });
    }
    if (!router.canAccess(req.botToken, jid)) {
      return res.status(403).json({ error: "Not allowed to message this JID" });
    }
    try {
      const result = await sock.sendMessage(jid, {
        react: { text: emoji, key: messageKey },
      });
      res.json({ success: true, key: result.key });
    } catch (err) {
      logger.error(err, "sendReaction failed");
      res.status(500).json({ error: err.message });
    }
  });

  // List groups this token has access to
  app.get("/api/groups", auth, (req, res) => {
    res.json({ groups: req.botConfig.groups || [] });
  });

  // Health check (no auth)
  app.get("/api/health", (req, res) => {
    const connected = sock.user ? true : false;
    res.json({ ok: connected, user: sock.user?.id || null });
  });

  return app;
}

module.exports = { createServer };
