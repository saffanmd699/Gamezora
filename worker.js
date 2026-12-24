const DEFAULT_ALLOWED_ORIGINS = [
  "https://saffanmd699.github.io",
  "https://nmd699.github.io",
  "http://localhost:3000",
  "http://127.0.0.1:5500"
];

const DEFAULT_BKASH = "01354055665";
const MAX_AMOUNT_PAISA = 10000000;

class AuthError extends Error {
  constructor(message) {
    super(message);
    this.name = "AuthError";
    this.status = 401;
  }
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const extra = String((env && env.ALLOWED_ORIGINS) || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowed = new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra]);

  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin",
    "Cache-Control": "no-store"
  };

  if (allowed.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(request, env, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders(request, env)
  });
}

function parseAmountToPaisa(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num <= 0) return null;
  const paisa = Math.round(num * 100);
  if (!Number.isSafeInteger(paisa) || paisa <= 0 || paisa > MAX_AMOUNT_PAISA) return null;
  return paisa;
}

function normalizeBdPhone(value) {
  if (typeof value !== "string") return null;
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("880")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10 && digits.startsWith("1")) return "0" + digits;
  return null;
}

function base64UrlDecode(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeJwtPayload(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new AuthError("Invalid token format.");
  return JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1])));
}

let jwksCache = { keys: null, expiresAt: 0 };

async function getGoogleJwks() {
  const now = Date.now();
  if (jwksCache.keys && now < jwksCache.expiresAt) return jwksCache.keys;

  const resp = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  );
  if (!resp.ok) return null;
  const data = await resp.json();
  if (!data || !Array.isArray(data.keys)) return null;

  jwksCache = { keys: data.keys, expiresAt: now + 3600 * 1000 };
  return data.keys;
}

async function verifyFirebaseIdToken(token, env) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new AuthError("Invalid token.");

  const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
  const payload = decodeJwtPayload(token);

  const projectId = (env && env.FIREBASE_PROJECT_ID) || "gamezora-496ce";
  const nowSec = Math.floor(Date.now() / 1000);

  if (header.alg !== "RS256") throw new AuthError("Invalid token algorithm.");
  if (payload.aud !== projectId) throw new AuthError("Invalid token audience.");
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new AuthError("Invalid token issuer.");
  }
  if (!payload.sub || typeof payload.sub !== "string") throw new AuthError("Missing subject.");
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new AuthError("Token expired.");
  }

  const keys = await getGoogleJwks();
  if (!keys || !header.kid) throw new AuthError("Unable to verify token keys.");
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new AuthError("Signing key not found.");

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const sig = base64UrlDecode(parts[2]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, sig, signedData);
  if (!valid) throw new AuthError("Invalid token signature.");

  return {
    uid: payload.sub,
    email: payload.email || "",
    admin: Boolean(payload.admin)
  };
}

async function authenticate(request, env) {
  const authHeader = request.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    throw new AuthError("Authentication required.");
  }
  const token = authHeader.slice(7).trim();
  if (!token) throw new AuthError("Authentication required.");
  return await verifyFirebaseIdToken(token, env);
}

function isAdminUser(user, env) {
  if (user.admin) return true;
  const adminUids = String((env && env.ADMIN_UIDS) || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const adminEmails = String((env && env.ADMIN_EMAILS) || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (adminUids.includes(user.uid)) return true;
  if (user.email && adminEmails.includes(user.email.toLowerCase())) return true;
  return false;
}

let schemaInitialized = false;

async function ensureSchema(env) {
  if (!env || !env.DB || schemaInitialized) return;
  await env.DB.exec(`
    CREATE TABLE IF NOT EXISTS wallets (
      user_id TEXT PRIMARY KEY,
      available_balance_paisa INTEGER NOT NULL DEFAULT 0,
      pending_balance_paisa INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'BDT',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      amount_paisa INTEGER NOT NULL,
      status TEXT NOT NULL,
      trx_id TEXT,
      phone TEXT,
      description TEXT,
      note TEXT,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_deposit_trx
      ON transactions(trx_id)
      WHERE type = 'deposit' AND trx_id IS NOT NULL AND trx_id != '';
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  schemaInitialized = true;
}

async function getBkashNumber(env) {
  if (env && env.DB) {
    await ensureSchema(env);
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'bkash_number'").first();
    if (row && row.value) return String(row.value);
  }
  return (env && env.ADMIN_BKASH) || DEFAULT_BKASH;
}

async function setBkashNumber(env, number) {
  if (env && env.DB) {
    await ensureSchema(env);
    await env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES ('bkash_number', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
      .bind(number)
      .run();
  }
}

async function getOrCreateWallet(env, userId) {
  const now = new Date().toISOString();
  if (env && env.DB) {
    await ensureSchema(env);
    let row = await env.DB.prepare("SELECT * FROM wallets WHERE user_id = ?").bind(userId).first();
    if (!row) {
      await env.DB.prepare(
        "INSERT INTO wallets (user_id, available_balance_paisa, pending_balance_paisa, currency, updated_at) VALUES (?, 0, 0, 'BDT', ?)"
      )
        .bind(userId, now)
        .run();
      row = {
        user_id: userId,
        available_balance_paisa: 0,
        pending_balance_paisa: 0,
        currency: "BDT",
        updated_at: now
      };
    }
    return {
      userId: row.user_id,
      available_balance_paisa: Number(row.available_balance_paisa || 0),
      pending_balance_paisa: Number(row.pending_balance_paisa || 0),
      availableBalance: Number(row.available_balance_paisa || 0) / 100,
      pendingBalance: Number(row.pending_balance_paisa || 0) / 100,
      currency: row.currency || "BDT"
    };
  }

  return {
    userId,
    available_balance_paisa: 0,
    pending_balance_paisa: 0,
    availableBalance: 0,
    pendingBalance: 0,
    currency: "BDT"
  };
}

async function listTransactions(env, userId) {
  if (!env || !env.DB) return [];
  await ensureSchema(env);
  const res = await env.DB.prepare(
    "SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
  )
    .bind(userId)
    .all();
  return (res && res.results) || [];
}

async function listAdminRequests(env, typeFilter, statusFilter) {
  if (!env || !env.DB) return [];
  await ensureSchema(env);
  let sql = "SELECT * FROM transactions WHERE type IN ('deposit', 'withdraw')";
  const params = [];

  if (typeFilter === "deposit" || typeFilter === "withdraw") {
    sql += " AND type = ?";
    params.push(typeFilter);
  }
  if (statusFilter) {
    sql += " AND status = ?";
    params.push(statusFilter);
  }
  sql += " ORDER BY created_at DESC LIMIT 100";

  const stmt = env.DB.prepare(sql);
  const res = params.length ? await stmt.bind(...params).all() : await stmt.all();
  return (res && res.results) || [];
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      const user = await authenticate(request, env);

      if (request.method === "GET" && path === "/wallet") {
        const wallet = await getOrCreateWallet(env, user.uid);
        return jsonResponse(request, env, { success: true, wallet });
      }

      if (request.method === "GET" && path === "/wallet/transactions") {
        const transactions = await listTransactions(env, user.uid);
        return jsonResponse(request, env, { success: true, transactions });
      }

      if (request.method === "GET" && path === "/wallet/settings") {
        const bkashNumber = await getBkashNumber(env);
        return jsonResponse(request, env, { success: true, bkashNumber });
      }

      if (request.method === "POST" && path === "/deposit/request") {
        if (!env || !env.DB) {
          return jsonResponse(request, env, { success: false, error: "Database not configured." }, 503);
        }
        const body = await request.json().catch(() => ({}));
        const paisa = parseAmountToPaisa(body.amount);
        const sender = normalizeBdPhone(body.senderNumber || body.phone || "");
        const trxId = String(body.trxId || body.trx_id || "").trim().toUpperCase();

        if (!paisa) return jsonResponse(request, env, { success: false, error: "Invalid amount." }, 400);
        if (!sender) return jsonResponse(request, env, { success: false, error: "Invalid sender bKash number." }, 400);
        if (!trxId || trxId.length < 6) {
          return jsonResponse(request, env, { success: false, error: "Valid TrxID is required." }, 400);
        }

        await ensureSchema(env);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();

        try {
          await env.DB.batch([
            env.DB.prepare(
              "INSERT INTO transactions (id, user_id, type, amount_paisa, status, trx_id, phone, description, created_at) VALUES (?, ?, 'deposit', ?, 'pending', ?, ?, 'Deposit request', ?)"
            ).bind(id, user.uid, paisa, trxId, sender, now),
            env.DB.prepare(
              "INSERT INTO wallets (user_id, available_balance_paisa, pending_balance_paisa, currency, updated_at) VALUES (?, 0, ?, 'BDT', ?) ON CONFLICT(user_id) DO UPDATE SET pending_balance_paisa = pending_balance_paisa + excluded.pending_balance_paisa, updated_at = excluded.updated_at"
            ).bind(user.uid, paisa, now)
          ]);
        } catch (dbErr) {
          const msg = String((dbErr && dbErr.message) || "");
          if (msg.includes("UNIQUE")) {
            return jsonResponse(request, env, { success: false, error: "Duplicate Transaction ID." }, 409);
          }
          throw dbErr;
        }

        return jsonResponse(request, env, {
          success: true,
          message: "Deposit submitted for admin approval."
        });
      }

      if (request.method === "POST" && path === "/withdraw/request") {
        if (!env || !env.DB) {
          return jsonResponse(request, env, { success: false, error: "Database not configured." }, 503);
        }
        const body = await request.json().catch(() => ({}));
        const paisa = parseAmountToPaisa(body.amount);
        const bkash = normalizeBdPhone(body.bkashNumber || body.phone || "");

        if (!paisa) return jsonResponse(request, env, { success: false, error: "Invalid amount." }, 400);
        if (!bkash) return jsonResponse(request, env, { success: false, error: "Invalid bKash number." }, 400);

        await ensureSchema(env);
        await getOrCreateWallet(env, user.uid);

        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const results = await env.DB.batch([
          env.DB.prepare(
            "UPDATE wallets SET available_balance_paisa = available_balance_paisa - ?, pending_balance_paisa = pending_balance_paisa + ?, updated_at = ? WHERE user_id = ? AND available_balance_paisa >= ?"
          ).bind(paisa, paisa, now, user.uid, paisa),
          env.DB.prepare(
            "INSERT INTO transactions (id, user_id, type, amount_paisa, status, phone, description, created_at) SELECT ?, ?, 'withdraw', ?, 'pending', ?, 'Withdraw request', ? WHERE EXISTS (SELECT 1 FROM wallets WHERE user_id = ? AND updated_at = ?)"
          ).bind(id, user.uid, -paisa, bkash, now, user.uid, now)
        ]);

        const walletChanges = (results[0] && results[0].meta && results[0].meta.changes) || 0;
        if (walletChanges === 0) {
          return jsonResponse(request, env, { success: false, error: "Insufficient balance." }, 400);
        }

        return jsonResponse(request, env, {
          success: true,
          message: "Withdrawal submitted for review."
        });
      }

      if (path.startsWith("/admin/")) {
        if (!isAdminUser(user, env)) {
          return jsonResponse(request, env, { success: false, error: "Admin permission denied." }, 403);
        }
        if (!env || !env.DB) {
          return jsonResponse(request, env, { success: false, error: "Database not configured." }, 503);
        }

        if (request.method === "GET" && path === "/admin/wallet/requests") {
          const type = url.searchParams.get("type") || "";
          const status = url.searchParams.get("status") || "";
          const requests = await listAdminRequests(env, type, status);
          return jsonResponse(request, env, { success: true, requests });
        }

        if (request.method === "POST" && path === "/admin/wallet/settings") {
          const body = await request.json().catch(() => ({}));
          const bkash = normalizeBdPhone(body.bkashNumber || "");
          if (!bkash) {
            return jsonResponse(request, env, { success: false, error: "Invalid bKash number." }, 400);
          }
          await setBkashNumber(env, bkash);
          return jsonResponse(request, env, { success: true, bkashNumber: bkash });
        }

        const depApprove = path.match(/^\/admin\/deposit\/([^/]+)\/approve$/);
        if (request.method === "POST" && depApprove) {
          const id = decodeURIComponent(depApprove[1]);
          const body = await request.json().catch(() => ({}));
          const note = String(body.note || "").slice(0, 200);
          const tx = await env.DB.prepare(
            "SELECT * FROM transactions WHERE id = ? AND type = 'deposit'"
          )
            .bind(id)
            .first();
          if (!tx || tx.status !== "pending") {
            return jsonResponse(request, env, { success: false, error: "Request not pending." }, 400);
          }
          const now = new Date().toISOString();
          const results = await env.DB.batch([
            env.DB.prepare(
              "UPDATE transactions SET status = 'approved', note = ? WHERE id = ? AND status = 'pending'"
            ).bind(note, id),
            env.DB.prepare(
              "UPDATE wallets SET available_balance_paisa = available_balance_paisa + ?, pending_balance_paisa = MAX(0, pending_balance_paisa - ?), updated_at = ? WHERE user_id = ? AND EXISTS (SELECT 1 FROM transactions WHERE id = ? AND status = 'approved')"
            ).bind(tx.amount_paisa, tx.amount_paisa, now, tx.user_id, id)
          ]);
          const changes = (results[0] && results[0].meta && results[0].meta.changes) || 0;
          if (changes === 0) {
            return jsonResponse(request, env, { success: false, error: "Request already processed." }, 409);
          }
          return jsonResponse(request, env, { success: true });
        }

        const depReject = path.match(/^\/admin\/deposit\/([^/]+)\/reject$/);
        if (request.method === "POST" && depReject) {
          const id = decodeURIComponent(depReject[1]);
          const body = await request.json().catch(() => ({}));
          const reason = String(body.reason || "").slice(0, 200);
          const tx = await env.DB.prepare(
            "SELECT * FROM transactions WHERE id = ? AND type = 'deposit'"
          )
            .bind(id)
            .first();
          if (!tx || tx.status !== "pending") {
            return jsonResponse(request, env, { success: false, error: "Request not pending." }, 400);
          }
          const now = new Date().toISOString();
          const results = await env.DB.batch([
            env.DB.prepare(
              "UPDATE transactions SET status = 'rejected', note = ? WHERE id = ? AND status = 'pending'"
            ).bind(reason, id),
            env.DB.prepare(
              "UPDATE wallets SET pending_balance_paisa = MAX(0, pending_balance_paisa - ?), updated_at = ? WHERE user_id = ? AND EXISTS (SELECT 1 FROM transactions WHERE id = ? AND status = 'rejected')"
            ).bind(tx.amount_paisa, now, tx.user_id, id)
          ]);
          const changes = (results[0] && results[0].meta && results[0].meta.changes) || 0;
          if (changes === 0) {
            return jsonResponse(request, env, { success: false, error: "Request already processed." }, 409);
          }
          return jsonResponse(request, env, { success: true });
        }

        const wdApprove = path.match(/^\/admin\/withdraw\/([^/]+)\/approve$/);
        if (request.method === "POST" && wdApprove) {
          const id = decodeURIComponent(wdApprove[1]);
          const body = await request.json().catch(() => ({}));
          const trxId = String(body.trxId || "").trim().toUpperCase().slice(0, 64);
          const note = String(body.note || "").slice(0, 200);
          const tx = await env.DB.prepare(
            "SELECT * FROM transactions WHERE id = ? AND type = 'withdraw'"
          )
            .bind(id)
            .first();
          if (!tx || tx.status !== "pending") {
            return jsonResponse(request, env, { success: false, error: "Request not pending." }, 400);
          }
          const absPaisa = Math.abs(Number(tx.amount_paisa || 0));
          const now = new Date().toISOString();
          const results = await env.DB.batch([
            env.DB.prepare(
              "UPDATE transactions SET status = 'approved', trx_id = ?, note = ? WHERE id = ? AND status = 'pending'"
            ).bind(trxId, note, id),
            env.DB.prepare(
              "UPDATE wallets SET pending_balance_paisa = MAX(0, pending_balance_paisa - ?), updated_at = ? WHERE user_id = ? AND EXISTS (SELECT 1 FROM transactions WHERE id = ? AND status = 'approved')"
            ).bind(absPaisa, now, tx.user_id, id)
          ]);
          const changes = (results[0] && results[0].meta && results[0].meta.changes) || 0;
          if (changes === 0) {
            return jsonResponse(request, env, { success: false, error: "Request already processed." }, 409);
          }
          return jsonResponse(request, env, { success: true });
        }

        const wdReject = path.match(/^\/admin\/withdraw\/([^/]+)\/reject$/);
        if (request.method === "POST" && wdReject) {
          const id = decodeURIComponent(wdReject[1]);
          const body = await request.json().catch(() => ({}));
          const reason = String(body.reason || "").slice(0, 200);
          const tx = await env.DB.prepare(
            "SELECT * FROM transactions WHERE id = ? AND type = 'withdraw'"
          )
            .bind(id)
            .first();
          if (!tx || tx.status !== "pending") {
            return jsonResponse(request, env, { success: false, error: "Request not pending." }, 400);
          }
          const absPaisa = Math.abs(Number(tx.amount_paisa || 0));
          const now = new Date().toISOString();
          const results = await env.DB.batch([
            env.DB.prepare(
              "UPDATE transactions SET status = 'rejected', note = ? WHERE id = ? AND status = 'pending'"
            ).bind(reason, id),
            env.DB.prepare(
              "UPDATE wallets SET available_balance_paisa = available_balance_paisa + ?, pending_balance_paisa = MAX(0, pending_balance_paisa - ?), updated_at = ? WHERE user_id = ? AND EXISTS (SELECT 1 FROM transactions WHERE id = ? AND status = 'rejected')"
            ).bind(absPaisa, absPaisa, now, tx.user_id, id)
          ]);
          const changes = (results[0] && results[0].meta && results[0].meta.changes) || 0;
          if (changes === 0) {
            return jsonResponse(request, env, { success: false, error: "Request already processed." }, 409);
          }
          return jsonResponse(request, env, { success: true });
        }
      }

      return jsonResponse(request, env, { success: false, error: "Not found." }, 404);
    } catch (err) {
      if (err instanceof AuthError || (err && err.status === 401)) {
        return jsonResponse(request, env, { success: false, error: err.message || "Unauthorized" }, 401);
      }
      return jsonResponse(request, env, { success: false, error: "Internal server error." }, 500);
    }
  }
};
