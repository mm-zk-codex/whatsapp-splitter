const makeWASocket = require("@whiskeysockets/baileys").default;
const {
  useMultiFileAuthState,
  DisconnectReason,
  makeCacheableSignalKeyStore,
} = require("@whiskeysockets/baileys");
const pino = require("pino");
const { createServer } = require("./server");
const { Router } = require("./router");
const fs = require("fs");
const path = require("path");

const logger = pino({ level: "info" });
const configPath = path.join(__dirname, "..", "config.json");
const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
const authDir = path.join(__dirname, "..", "auth_state");

async function startWhatsApp() {
  const { state, saveCreds } = await useMultiFileAuthState(authDir);

  const router = new Router(config.tokens, logger);

  const sock = makeWASocket({
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    logger: pino({ level: "silent" }),
    printQRInTerminal: true,
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code !== DisconnectReason.loggedOut) {
        logger.info("Reconnecting...");
        startWhatsApp();
      } else {
        logger.error("Logged out. Delete auth_state/ and scan QR again.");
      }
    } else if (connection === "open") {
      logger.info("WhatsApp connected");
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      if (msg.key.fromMe) continue;
      await router.routeIncoming(msg);
    }
  });

  const app = createServer(sock, router, config, logger);
  app.listen(config.port || 3000, () => {
    logger.info(`API listening on port ${config.port || 3000}`);
  });
}

startWhatsApp().catch((err) => {
  logger.error(err, "Failed to start");
  process.exit(1);
});
