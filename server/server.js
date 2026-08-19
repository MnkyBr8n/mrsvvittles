require("dotenv").config();
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());

const { TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, PORT = 3000 } = process.env;
const PENDING_FILE = path.join(__dirname, "pending-orders.json");
const RETRY_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1500; // between the 3 immediate attempts
const QUEUE_FLUSH_INTERVAL_MS = 5 * 60 * 1000; // background retry for orders that failed 3x

if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
  console.error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in environment. See .env.example.");
  process.exit(1);
}

function readPending() {
  try {
    return JSON.parse(fs.readFileSync(PENDING_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writePending(list) {
  fs.writeFileSync(PENDING_FILE, JSON.stringify(list, null, 2));
}

function buildMessage(order) {
  const {
    firstName, lastName, location, note,
    paymentMethod, quantity, unitPrice, total, product
  } = order;

  const paymentLabel = paymentMethod === "cashapp" ? "Cash App" : paymentMethod === "paypal" ? "PayPal" : paymentMethod;

  return (
    `New order\n` +
    `Product: ${product || "N/A"}\n` +
    `Qty: ${quantity}\n` +
    `Unit price: $${Number(unitPrice).toFixed(2)}\n` +
    `Total: $${Number(total).toFixed(2)}\n` +
    `Payment method (customer-checked): ${paymentLabel}\n` +
    `Customer: ${firstName} ${lastName}\n` +
    `Location: ${location}` +
    (note ? `\nNote: ${note}` : "")
  );
}

async function sendToTelegram(text) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const tgRes = await fetch(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text }),
        signal: controller.signal
      }
    );
    const tgData = await tgRes.json();
    return tgData.ok === true;
  } catch (err) {
    console.error("Telegram send attempt failed:", err.message);
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Try up to RETRY_ATTEMPTS times before giving up for this request cycle.
async function sendWithRetries(text) {
  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt++) {
    const ok = await sendToTelegram(text);
    if (ok) return { ok: true, attempts: attempt };
    if (attempt < RETRY_ATTEMPTS) await sleep(RETRY_DELAY_MS * attempt);
  }
  return { ok: false, attempts: RETRY_ATTEMPTS };
}

app.post("/api/order", async (req, res) => {
  const {
    firstName, lastName, location, note,
    paymentMethod, quantity, unitPrice, total, product
  } = req.body || {};

  if (!firstName || !lastName || !location || !paymentMethod || !quantity || !total) {
    return res.status(400).json({ ok: false, error: "Missing required order fields." });
  }
  if (paymentMethod !== "cashapp" && paymentMethod !== "paypal") {
    return res.status(400).json({ ok: false, error: "Invalid payment method." });
  }

  const order = { firstName, lastName, location, note, paymentMethod, quantity, unitPrice, total, product };
  const text = buildMessage(order);

  const result = await sendWithRetries(text);

  if (result.ok) {
    return res.json({ ok: true, attempts: result.attempts });
  }

  // 3 attempts failed — queue for background retry, tell the customer now.
  const pending = readPending();
  pending.push({ ...order, queuedAt: new Date().toISOString() });
  writePending(pending);

  return res.status(202).json({
    ok: false,
    queued: true,
    error: "Could not confirm delivery after 3 attempts. Order saved and will retry automatically."
  });
});

// Background sweep: retry any orders that failed their initial 3 attempts.
setInterval(async () => {
  const pending = readPending();
  if (pending.length === 0) return;

  const stillPending = [];
  for (const order of pending) {
    const result = await sendWithRetries(buildMessage(order));
    if (!result.ok) stillPending.push(order);
  }
  writePending(stillPending);
}, QUEUE_FLUSH_INTERVAL_MS);

// ---------- Reviews & comments ----------
const REVIEWS_FILE = path.join(__dirname, "reviews.json");

function readReviews() {
  try {
    return JSON.parse(fs.readFileSync(REVIEWS_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writeReviews(list) {
  fs.writeFileSync(REVIEWS_FILE, JSON.stringify(list, null, 2));
}

app.get("/api/reviews", (req, res) => {
  const reviews = readReviews().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ ok: true, reviews });
});

app.post("/api/reviews", (req, res) => {
  const { name, rating, comment } = req.body || {};
  const ratingProvided = rating !== undefined && rating !== null && rating !== "";
  const ratingNum = ratingProvided ? Number(rating) : null;

  if (!name || !comment) {
    return res.status(400).json({ ok: false, error: "Name and a comment are required." });
  }
  if (ratingProvided && (!Number.isFinite(ratingNum) || ratingNum < 1 || ratingNum > 5)) {
    return res.status(400).json({ ok: false, error: "Rating must be between 1 and 5." });
  }

  const review = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: String(name).slice(0, 80),
    rating: ratingProvided ? Math.round(ratingNum) : null,
    comment: String(comment).slice(0, 500),
    createdAt: new Date().toISOString()
  };

  const reviews = readReviews();
  reviews.push(review);
  writeReviews(reviews);

  res.status(201).json({ ok: true, review });
});

app.listen(PORT, () => console.log(`Order relay listening on port ${PORT}`));
