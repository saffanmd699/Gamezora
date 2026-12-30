const DEFAULT_ALLOWED_ORIGINS = [
  "https://saffanmd699.github.io",
  "https://nmd699.github.io",
  "http://localhost:3000",
  "http://127.0.0.1:5500"
];

const DEFAULT_BKASH = "01354055665";
const DEFAULT_NAGAD = "01812986899";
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
    .split(",").map(s => s.trim()).filter(Boolean);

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

  if (!Number.isSafeInteger(paisa) ||
      paisa <= 0 ||
      paisa > MAX_AMOUNT_PAISA) return null;

  return paisa;
}

function normalizeBdPhone(value) {
  if (typeof value !== "string") return null;

  let digits = value.replace(/\D/g, "");

  if (digits.startsWith("880")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);

  if (digits.length === 10 && digits.startsWith("1")) {
    return "0" + digits;
  }

  return null;
}

function normalizePaymentMethod(value) {
  const method = String(value || "").trim().toLowerCase();
  return method === "nagad" ? "nagad" : "bkash";
}

function paymentMethodLabel(method) {
  return normalizePaymentMethod(method) === "nagad" ? "Nagad" : "bKash";
}

function base64UrlDecode(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

function decodeJwtPayload(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new AuthError("Invalid token format.");

  return JSON.parse(
    new TextDecoder().decode(base64UrlDecode(parts[1]))
  );
}

let jwksCache = { keys: null, expiresAt: 0 };

async function getGoogleJwks() {
  const now = Date.now();

  if (jwksCache.keys && now < jwksCache.expiresAt) {
    return jwksCache.keys;
  }

  const resp = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  );

  if (!resp.ok) return null;

  const data = await resp.json();

  if (!data || !Array.isArray(data.keys)) return null;

  jwksCache = {
    keys: data.keys,
    expiresAt: now + 3600 * 1000
  };

  return data.keys;
}

async function verifyFirebaseIdToken(token, env) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new AuthError("Invalid token.");

  const header = JSON.parse(
    new TextDecoder().decode(base64UrlDecode(parts[0]))
  );

  const payload = decodeJwtPayload(token);
  const projectId = (env && env.FIREBASE_PROJECT_ID) || "gamezora-496ce";
  const nowSec = Math.floor(Date.now() / 1000);

  if (header.alg !== "RS256") throw new AuthError("Invalid token algorithm.");
  if (payload.aud !== projectId) throw new AuthError("Invalid token audience.");

  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new AuthError("Invalid token issuer.");
  }

  if (!payload.sub || typeof payload.sub !== "string") {
    throw new AuthError("Missing subject.");
  }

  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new AuthError("Token expired.");
  }

  const keys = await getGoogleJwks();

  if (!keys || !header.kid) {
    throw new AuthError("Unable to verify token keys.");
  }

  const jwk = keys.find(k => k.kid === header.kid);
  if (!jwk) throw new AuthError("Signing key not found.");

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const signedData = new TextEncoder().encode(
    `${parts[0]}.${parts[1]}`
  );

  const sig = base64UrlDecode(parts[2]);

  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    sig,
    signedData
  );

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
    .split(",").map(s => s.trim()).filter(Boolean);

  const adminEmails = String((env && env.ADMIN_EMAILS) || "")
    .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);

  if (adminUids.includes(user.uid)) return true;

  if (user.email && adminEmails.includes(user.email.toLowerCase())) {
    return true;
  }

  return false;
}

async function getWalletSettings(env) {
  let bkashNumber = (env && env.ADMIN_BKASH) || DEFAULT_BKASH;
  let nagadNumber = (env && env.ADMIN_NAGAD) || DEFAULT_NAGAD;

  if (env && env.DB) {
    try {
      const row = await env.DB.prepare(
        "SELECT bkash_number, nagad_number FROM wallet_settings WHERE id = 1"
      ).first();

      if (row && row.bkash_number) {
        bkashNumber = String(row.bkash_number);
      }

      if (row && row.nagad_number) {
        nagadNumber = String(row.nagad_number);
      }
    } catch (_) {
      const row = await env.DB.prepare(
        "SELECT bkash_number FROM wallet_settings WHERE id = 1"
      ).first();

      if (row && row.bkash_number) {
        bkashNumber = String(row.bkash_number);
      }
    }
  }

  return { bkashNumber, nagadNumber };
}

async function setWalletSettings(env, bkashNumber, nagadNumber) {
  if (!env || !env.DB) return;

  const now = new Date().toISOString();

  try {
    await env.DB.prepare(
      `INSERT INTO wallet_settings
       (id, bkash_number, nagad_number, updated_at)
       VALUES (1, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
       bkash_number = excluded.bkash_number,
       nagad_number = excluded.nagad_number,
       updated_at = excluded.updated_at`
    ).bind(bkashNumber, nagadNumber, now).run();
  } catch (_) {
    await env.DB.prepare(
      `INSERT INTO wallet_settings
       (id, bkash_number, updated_at)
       VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
       bkash_number = excluded.bkash_number,
       updated_at = excluded.updated_at`
    ).bind(bkashNumber, now).run();
  }
}

async function getOrCreateWallet(env, userId) {
  const now = new Date().toISOString();

  if (!env || !env.DB) {
    return {
      userId,
      available_balance_paisa: 0,
      pending_balance_paisa: 0,
      availableBalance: 0,
      pendingBalance: 0,
      currency: "BDT"
    };
  }

  let row = await env.DB.prepare(
    `SELECT user_id, available_balance_paisa, pending_balance_paisa
     FROM wallets WHERE user_id = ?`
  ).bind(userId).first();

  if (!row) {
    await env.DB.prepare(
      `INSERT INTO wallets
       (user_id, available_balance_paisa, pending_balance_paisa, updated_at)
       VALUES (?, 0, 0, ?)`
    ).bind(userId, now).run();

    row = {
      user_id: userId,
      available_balance_paisa: 0,
      pending_balance_paisa: 0
    };
  }

  const available = Number(row.available_balance_paisa || 0);
  const pending = Number(row.pending_balance_paisa || 0);

  return {
    userId: row.user_id,
    available_balance_paisa: available,
    pending_balance_paisa: pending,
    availableBalance: available / 100,
    pendingBalance: pending / 100,
    currency: "BDT"
  };
}

async function listTransactions(env, userId) {
  if (!env || !env.DB) return [];

  const res = await env.DB.prepare(
    `SELECT * FROM wallet_transactions
     WHERE user_id = ?
     ORDER BY created_at DESC LIMIT 50`
  ).bind(userId).all();

  return (res && res.results) || [];
}

async function listAdminRequests(env, type = "", status = "") {
  if (!env || !env.DB) return [];

  const t = String(type || "").trim().toLowerCase();
  const st = String(status || "").trim().toLowerCase();

  const depSql = `
    SELECT id, user_id, user_id AS uid,
           'deposit' AS type,
           amount_paisa,
           CAST(amount_paisa AS REAL) / 100.0 AS amount,
           sender_number,
           trx_id,
           payment_method,
           payment_method AS method,
           '' AS bkash_number,
           status,
           created_at,
           reviewed_at
    FROM deposit_requests
  `;

  const wdSql = `
    SELECT id, user_id, user_id AS uid,
           'withdraw' AS type,
           amount_paisa,
           CAST(amount_paisa AS REAL) / 100.0 AS amount,
           bkash_number,
           bkash_number AS payment_number,
           payment_method,
           payment_method AS method,
           '' AS sender_number,
           '' AS trx_id,
           status,
           created_at,
           reviewed_at
    FROM withdrawal_requests
  `;

  let base = "";

  if (t === "deposit") base = depSql;
  else if (t === "withdraw") base = wdSql;
  else base = `${depSql} UNION ALL ${wdSql}`;

  let sql = `SELECT * FROM (${base}) r WHERE 1=1`;
  const binds = [];

  if (st) {
    sql += " AND LOWER(COALESCE(status, 'pending')) = ?";
    binds.push(st);
  }

  sql += " ORDER BY COALESCE(created_at, '') DESC LIMIT 200";

  const res = await env.DB.prepare(sql).bind(...binds).all();

  return (res && res.results) || [];
}

async function ensureUserLocksTable(env) {
  if (!env || !env.DB) return;

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS user_locks (
      user_id TEXT PRIMARY KEY,
      device_id TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      reason TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    )`
  ).run();
}

async function listAdminUsers(env, limit = 150) {
  if (!env || !env.DB) return [];

  const safeLimit = Math.min(Math.max(Number(limit) || 150, 1), 300);

  try {
    await ensureUserLocksTable(env);

    const res = await env.DB.prepare(
      `SELECT DISTINCT u.user_id AS uid,
              COALESCE(l.device_id, '') AS device_id,
              COALESCE(l.status, 'active') AS status,
              COALESCE(l.reason, '') AS reason
       FROM (
         SELECT user_id FROM wallets
         UNION
         SELECT user_id FROM deposit_requests
         UNION
         SELECT user_id FROM withdrawal_requests
       ) u
       LEFT JOIN user_locks l ON l.user_id = u.user_id
       WHERE u.user_id IS NOT NULL AND u.user_id != ''
       ORDER BY u.user_id ASC
       LIMIT ?`
    ).bind(safeLimit).all();

    return (res && res.results) || [];
  } catch (_) {
    const res = await env.DB.prepare(
      "SELECT user_id AS uid, '' AS device_id, 'active' AS status FROM wallets LIMIT ?"
    ).bind(safeLimit).all();

    return (res && res.results) || [];
  }
}

async function getAdminOverview(env, adminUser) {
  const empty = {
    owner_uid: adminUser.uid,
    counts: {
      total_users: 0,
      active_users: 0,
      locked_users: 0
    },
    personal_wallet: {
      available_balance_paisa: 0
    },
    withdrawals: {
      approved_withdrawals: 0,
      approved_withdraw_paisa: 0
    },
    balances: {
      players_balance_paisa: 0
    },
    totals: {
      total_withdraw_paisa: 0,
      net_flow_paisa: 0
    }
  };

  if (!env || !env.DB) return empty;

  await ensureUserLocksTable(env);

  const usersRow = await env.DB.prepare(
    `SELECT COUNT(*) AS total_users
     FROM (
       SELECT user_id FROM wallets
       UNION
       SELECT user_id FROM deposit_requests
       UNION
       SELECT user_id FROM withdrawal_requests
     )`
  ).first();

  const lockedRow = await env.DB.prepare(
    `SELECT COUNT(*) AS locked_users
     FROM user_locks
     WHERE LOWER(status) IN ('locked', 'blocked')`
  ).first();

  const walletSumRow = await env.DB.prepare(
    `SELECT COALESCE(SUM(available_balance_paisa), 0) AS total_paisa
     FROM wallets`
  ).first();

  const ownerRow = await env.DB.prepare(
    `SELECT COALESCE(available_balance_paisa, 0) AS paisa
     FROM wallets WHERE user_id = ?`
  ).bind(adminUser.uid).first();

  const depSumRow = await env.DB.prepare(
    `SELECT COALESCE(SUM(amount_paisa), 0) AS total_paisa
     FROM deposit_requests WHERE LOWER(status) = 'approved'`
  ).first();

  const wdSumRow = await env.DB.prepare(
    `SELECT COUNT(*) AS cnt,
            COALESCE(SUM(amount_paisa), 0) AS total_paisa
     FROM withdrawal_requests WHERE LOWER(status) = 'approved'`
  ).first();

  const totalUsers = Number((usersRow && usersRow.total_users) || 0);
  const lockedUsers = Number((lockedRow && lockedRow.locked_users) || 0);
  const playersBalancePaisa = Number((walletSumRow && walletSumRow.total_paisa) || 0);
  const ownerPaisa = Number((ownerRow && ownerRow.paisa) || 0);
  const depPaisa = Number((depSumRow && depSumRow.total_paisa) || 0);
  const wdCount = Number((wdSumRow && wdSumRow.cnt) || 0);
  const wdPaisa = Number((wdSumRow && wdSumRow.total_paisa) || 0);

  return {
    owner_uid: adminUser.uid,
    counts: {
      total_users: totalUsers,
      active_users: Math.max(0, totalUsers - lockedUsers),
      locked_users: lockedUsers
    },
    personal_wallet: {
      available_balance_paisa: ownerPaisa
    },
    withdrawals: {
      approved_withdrawals: wdCount,
      approved_withdraw_paisa: wdPaisa
    },
    balances: {
      players_balance_paisa: playersBalancePaisa
    },
    totals: {
      total_withdraw_paisa: wdPaisa,
      net_flow_paisa: depPaisa - wdPaisa
    }
  };
}
