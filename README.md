# WhatsApp Splitter

Routes a single WhatsApp account to multiple bots. Each bot gets a unique token and only sees messages from its assigned groups. Bots interact with a simple REST API as if they had their own WhatsApp connection.

```
Bot 1 (token A) ──┐
Bot 2 (token B) ──┤──→ [Splitter :3000] ←──→ WhatsApp (single account)
Bot 3 (token C) ──┘
```

## Prerequisites

- Node.js 18+
- A phone with WhatsApp linked to your account

## Installation

```bash
git clone <this-repo>
cd whatsapp-splitter
npm install
```

## Configuration

Edit `config.json`:

```json
{
  "tokens": {
    "bot1-secret-token": {
      "name": "Bot 1",
      "webhook": "http://localhost:3001/webhook",
      "groups": ["120363xxxxx@g.us"]
    },
    "bot2-secret-token": {
      "name": "Bot 2",
      "webhook": "http://localhost:3002/webhook",
      "groups": ["120363yyyyy@g.us"]
    }
  },
  "port": 3000
}
```

| Field | Description |
|---|---|
| `tokens.<key>` | The secret token the bot uses to authenticate (used as `Bearer` token) |
| `name` | Human-readable label for logs |
| `webhook` | URL where incoming messages are POSTed to this bot |
| `groups` | List of WhatsApp group JIDs this bot can see and message |

### Finding group JIDs

Group JIDs look like `120363012345678@g.us`. To find them, you can temporarily add a catch-all token with no group filter, or check the Baileys debug logs. A quick way: send a message in the target group, then check the splitter logs for the `remoteJid` value.

## Running

```bash
npm start
```

On first run, a QR code will be printed in the terminal. Scan it with WhatsApp (Settings > Linked Devices > Link a Device). The session is saved in `auth_state/` so you only need to scan once.

## API Reference

All endpoints (except health) require the header:

```
Authorization: Bearer <token>
```

The token determines which groups the bot can access.

### Send a text message

```bash
curl -X POST http://localhost:3000/api/sendMessage \
  -H "Authorization: Bearer bot1-secret-token" \
  -H "Content-Type: application/json" \
  -d '{"jid": "120363xxxxx@g.us", "text": "Hello from bot 1"}'
```

### Send an image

```bash
curl -X POST http://localhost:3000/api/sendImage \
  -H "Authorization: Bearer bot1-secret-token" \
  -H "Content-Type: application/json" \
  -d '{"jid": "120363xxxxx@g.us", "imageUrl": "https://example.com/photo.jpg", "caption": "Check this out"}'
```

### Send a document

```bash
curl -X POST http://localhost:3000/api/sendDocument \
  -H "Authorization: Bearer bot1-secret-token" \
  -H "Content-Type: application/json" \
  -d '{"jid": "120363xxxxx@g.us", "documentUrl": "https://example.com/report.pdf", "mimetype": "application/pdf", "fileName": "report.pdf"}'
```

### React to a message

```bash
curl -X POST http://localhost:3000/api/sendReaction \
  -H "Authorization: Bearer bot1-secret-token" \
  -H "Content-Type: application/json" \
  -d '{"jid": "120363xxxxx@g.us", "messageKey": {"remoteJid": "120363xxxxx@g.us", "id": "ABCDEF123", "fromMe": false}, "emoji": "👍"}'
```

### List accessible groups

```bash
curl http://localhost:3000/api/groups \
  -H "Authorization: Bearer bot1-secret-token"
```

### Health check (no auth)

```bash
curl http://localhost:3000/api/health
```

Returns `{"ok": true, "user": "5511999999@s.whatsapp.net"}` when connected.

## Incoming messages (webhooks)

When a message arrives in a group, the splitter POSTs to every bot whose token is mapped to that group:

```
POST <webhook URL>
Content-Type: application/json
X-Token: bot1-secret-token

{
  "event": "message",
  "data": {
    "key": {
      "remoteJid": "120363xxxxx@g.us",
      "fromMe": false,
      "id": "ABCDEF123",
      "participant": "5511999999@s.whatsapp.net"
    },
    "remoteJid": "120363xxxxx@g.us",
    "participant": "5511999999@s.whatsapp.net",
    "pushName": "John",
    "text": "Hello everyone",
    "message": { ... },
    "messageTimestamp": 1709654400
  }
}
```

## Example: minimal bot

A simple bot that echoes messages back:

```javascript
const express = require("express");
const app = express();
app.use(express.json());

const TOKEN = "bot1-secret-token";
const SPLITTER = "http://localhost:3000";

app.post("/webhook", async (req, res) => {
  const { data } = req.body;
  console.log(`${data.pushName}: ${data.text}`);

  // Echo the message back
  await fetch(`${SPLITTER}/api/sendMessage`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      jid: data.remoteJid,
      text: `Echo: ${data.text}`,
    }),
  });

  res.sendStatus(200);
});

app.listen(3001, () => console.log("Bot listening on :3001"));
```

## File structure

```
├── config.json       # Token and routing configuration
├── src/
│   ├── index.js      # Entry point, Baileys connection
│   ├── router.js     # Message routing logic
│   └── server.js     # Express REST API
├── auth_state/       # WhatsApp session (gitignored)
└── package.json
```
