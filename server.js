import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { parse } from "csv-parse/sync";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || "passid-local-dev-secret";

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function readCsv(fileName) {
  const fullPath = path.join(__dirname, "data", fileName);
  const content = fs.readFileSync(fullPath, "utf8");
  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });
}

const appUsers = readCsv("app_users.csv");
const authUsers = readCsv("auth_users.csv");
const profiles = readCsv("profiles.csv");
const linkedItems = readCsv("linked_items.csv");
const webhookEvents = readCsv("webhook_events.csv");
const customers = readCsv("customers.csv");
const accounts = readCsv("accounts.csv");
const transactions = readCsv("transactions.csv");
const rawSummaries = readCsv("raw_summaries.csv");

const appUserById = new Map(appUsers.map(u => [u.user_id, u]));
const authUserByEmail = new Map(authUsers.map(u => [u.email, u]));
const profileByUserId = new Map(profiles.map(p => [p.user_id, p]));
const customerById = new Map(customers.map(c => [c.customer_id, c]));
const rawSummaryByUserId = new Map(rawSummaries.map(r => [r.user_id, r]));

const linkedItemsByUserId = new Map();
for (const item of linkedItems) {
  if (!linkedItemsByUserId.has(item.user_id)) linkedItemsByUserId.set(item.user_id, []);
  linkedItemsByUserId.get(item.user_id).push(item);
}

const accountsByCustomerId = new Map();
for (const account of accounts) {
  if (!accountsByCustomerId.has(account.customer_id)) accountsByCustomerId.set(account.customer_id, []);
  accountsByCustomerId.get(account.customer_id).push(account);
}

const transactionsByCustomerId = new Map();
for (const txn of transactions) {
  if (!transactionsByCustomerId.has(txn.customer_id)) transactionsByCustomerId.set(txn.customer_id, []);
  transactionsByCustomerId.get(txn.customer_id).push(txn);
}
for (const [, list] of transactionsByCustomerId.entries()) {
  list.sort((a, b) => new Date(b.posted_at) - new Date(a.posted_at));
}

const webhooksByUserId = new Map();
for (const evt of webhookEvents) {
  if (!webhooksByUserId.has(evt.user_id)) webhooksByUserId.set(evt.user_id, []);
  webhooksByUserId.get(evt.user_id).push(evt);
}
for (const [, list] of webhooksByUserId.entries()) {
  list.sort((a, b) => new Date(b.occurred_at) - new Date(a.occurred_at));
}

function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing bearer token" });

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}

function getBundleForUser(userId) {
  const user = appUserById.get(userId) || null;
  const profile = profileByUserId.get(userId) || null;
  const rawSummary = rawSummaryByUserId.get(userId) || null;
  const customer = profile ? customerById.get(profile.customer_id) || null : null;
  const userAccounts = customer ? (accountsByCustomerId.get(customer.customer_id) || []) : [];
  const userTransactions = customer ? (transactionsByCustomerId.get(customer.customer_id) || []) : [];
  const userLinkedItems = linkedItemsByUserId.get(userId) || [];
  const userWebhooks = webhooksByUserId.get(userId) || [];
  return { user, profile, rawSummary, customer, userAccounts, userTransactions, userLinkedItems, userWebhooks };
}

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    users: appUsers.length,
    linked_items: linkedItems.length,
    accounts: accounts.length,
    transactions: transactions.length
  });
});

app.get("/api/demo-users", (_req, res) => {
  const rows = appUsers.slice(0, 120).map(u => {
    const profile = profileByUserId.get(u.user_id);
    const summary = rawSummaryByUserId.get(u.user_id);
    const items = linkedItemsByUserId.get(u.user_id) || [];
    return {
      user_id: u.user_id,
      email: u.email,
      full_name: u.full_name,
      city: profile?.city || "",
      state: profile?.state || "",
      linked_accounts_count: items.length,
      transactions_count: Number(summary?.transactions_count || 0),
      account_types: [...new Set(items.map(i => i.account_type))].sort()
    };
  }).sort((a, b) => b.linked_accounts_count - a.linked_accounts_count || b.transactions_count - a.transactions_count);

  res.json({
    password_for_all_users: "PassidDemo!2026",
    users: rows
  });
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "email and password are required" });
  }

  const authRow = authUserByEmail.get(email);
  if (!authRow) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const valid =
    authRow.password_plaintext_local_only === password ||
    authRow.password_sha256 === sha256(password);

  if (!valid) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const appUser = appUserById.get(authRow.user_id);
  const token = jwt.sign(
    {
      user_id: authRow.user_id,
      email: authRow.email,
      full_name: appUser?.full_name || ""
    },
    JWT_SECRET,
    { expiresIn: "12h" }
  );

  res.json({
    token,
    user: {
      user_id: authRow.user_id,
      email: authRow.email,
      full_name: appUser?.full_name || ""
    }
  });
});

app.get("/api/me", auth, (req, res) => {
  const bundle = getBundleForUser(req.user.user_id);
  res.json(bundle.user);
});

app.get("/api/profile", auth, (req, res) => {
  const bundle = getBundleForUser(req.user.user_id);
  res.json(bundle.profile);
});

app.get("/api/raw-summary", auth, (req, res) => {
  const bundle = getBundleForUser(req.user.user_id);
  res.json(bundle.rawSummary);
});

app.get("/api/linked-items", auth, (req, res) => {
  const bundle = getBundleForUser(req.user.user_id);
  res.json(bundle.userLinkedItems);
});

app.get("/api/accounts", auth, (req, res) => {
  const bundle = getBundleForUser(req.user.user_id);
  res.json(bundle.userAccounts);
});

app.get("/api/transactions", auth, (req, res) => {
  const limit = Math.min(Number(req.query.limit || 100), 2000);
  const offset = Math.max(Number(req.query.offset || 0), 0);
  const bundle = getBundleForUser(req.user.user_id);
  res.json({
    total: bundle.userTransactions.length,
    limit,
    offset,
    rows: bundle.userTransactions.slice(offset, offset + limit)
  });
});

app.get("/api/webhooks", auth, (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 500);
  const offset = Math.max(Number(req.query.offset || 0), 0);
  const bundle = getBundleForUser(req.user.user_id);
  res.json({
    total: bundle.userWebhooks.length,
    limit,
    offset,
    rows: bundle.userWebhooks.slice(offset, offset + limit)
  });
});

app.get("/api/full-bundle", auth, (req, res) => {
  const bundle = getBundleForUser(req.user.user_id);
  res.json(bundle);
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`PASSID local raw sandbox running on http://localhost:${PORT}`);
});
