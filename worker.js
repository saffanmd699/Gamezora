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
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Device-Id",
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

async function getBkashNumber(env) {
  if (env && env.DB) {
    const row = await env.DB.prepare("SELECT bkash_number FROM wallet_settings WHERE id = 1").first();
    if (row && row.bkash_number) return String(row.bkash_number);
  }
  return (env && env.ADMIN_BKASH) || DEFAULT_BKASH;
}

async function setBkashNumber(env, number) {
  if (env && env.DB) {
    const now = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO wallet_settings (id, bkash_number, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET bkash_number = excluded.bkash_number, updated_at = excluded.updated_at"
    )
      .bind(number, now)
      .run();
  }
}

async function getOrCreateWallet(env, userId) {
  const now = new Date().toISOString();
  if (env && env.DB) {
    let row = await env.DB.prepare(
      "SELECT user_id, available_balance_paisa, pending_balance_paisa, COALESCE(status, 'active') AS status, lock_reason FROM wallets WHERE user_id = ?"
    )
      .bind(userId)
      .first();

    if (!row) {
      await env.DB.prepare(
        "INSERT INTO wallets (user_id, available_balance_paisa, pending_balance_paisa, status, updated_at) VALUES (?, 0, 0, 'active', ?)"
      )
        .bind(userId, now)
        .run();
      row = {
        user_id: userId,
        available_balance_paisa: 0,
        pending_balance_paisa: 0,
        status: "active",
        lock_reason: null
      };
    }

    return {
      userId: row.user_id,
      available_balance_paisa: Number(row.available_balance_paisa || 0),
      pending_balance_paisa: Number(row.pending_balance_paisa || 0),
      availableBalance: Number(row.available_balance_paisa || 0) / 100,
      pendingBalance: Number(row.pending_balance_paisa || 0) / 100,
      status: row.status || "active",
      lockReason: row.lock_reason || null,
      currency: "BDT"
    };
  }

  return {
    userId,
    available_balance_paisa: 0,
    pending_balance_paisa: 0,
    availableBalance: 0,
    pendingBalance: 0,
    status: "active",
    lockReason: null,
    currency: "BDT"
  };
}

async function assertUserCanTransact(env, userId, deviceId) {
  const wallet = await env.DB.prepare(
    "SELECT status, lock_reason FROM wallets WHERE user_id = ?"
  )
    .bind(userId)
    .first();

  if (wallet && wallet.status && wallet.status !== "active") {
    return {
      blocked: true,
      code: 403,
      payload: {
        success: false,
        error: "ACCOUNT_RESTRICTED",
        status: wallet.status,
        reason: wallet.lock_reason || "Account restricted by admin",
        user_id: userId,
        device_id: deviceId || null
      }
    };
  }

  if (deviceId) {
    const dev = await env.DB.prepare(
      "SELECT is_active, reason FROM blocked_devices WHERE device_id = ? AND is_active = 1"
    )
      .bind(deviceId)
      .first();

    if (dev) {
      return {
        blocked: true,
        code: 403,
        payload: {
          success: false,
          error: "DEVICE_BLOCKED",
          status: "blocked",
          reason: dev.reason || "Device blocked by admin",
          user_id: userId,
          device_id: deviceId
        }
      };
    }

    const now = new Date().toISOString();
    await env.DB.prepare(`
      INSERT INTO user_devices (user_id, device_id, first_seen_at, last_seen_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id, device_id) DO UPDATE SET last_seen_at = excluded.last_seen_at
    `)
      .bind(userId, deviceId, now, now)
      .run();
  }

  return { blocked: false };
}

async function listTransactions(env, userId) {
  if (!env || !env.DB) return [];
  const res = await env.DB.prepare(
    "SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
  )
    .bind(userId)
    .all();
  return (res && res.results) || [];
}

async function listAdminRequests(env, type = "", status = "") {
  if (!env || !env.DB) return [];
  const t = String(type || "").trim().toLowerCase();
  const st = String(status || "").trim().toLowerCase();

  const depSql = `
    SELECT id, user_id, user_id AS uid, 'deposit' AS type, amount_paisa,
           CAST(amount_paisa AS REAL) / 100.0 AS amount,
           sender_number, trx_id, status, created_at, reviewed_at
    FROM deposit_requests
  `;
  const wdSql = `
    SELECT id, user_id, user_id AS uid, 'withdraw' AS type, amount_paisa,
           CAST(amount_paisa AS REAL) / 100.0 AS amount,
           bkash_number, '' AS trx_id, status, created_at, reviewed_at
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

async function handleAdminDeposit(request, env, reqId, action) {
  const row = await env.DB.prepare("SELECT * FROM deposit_requests WHERE id = ?").bind(reqId).first();
  if (!row) return jsonResponse(request, env, { success: false, error: "Deposit request not found." }, 404);
  if (String(row.status).toLowerCase() !== "pending") {
    return jsonResponse(request, env, { success: false, error: "Request already processed." }, 409);
  }

  const userId = row.user_id;
  if (action === "approve") {
    const wallet = await env.DB.prepare("SELECT COALESCE(status, 'active') AS status FROM wallets WHERE user_id = ?").bind(userId).first();
    if (wallet && wallet.status !== "active") {
      return jsonResponse(request, env, { success: false, error: `User wallet is ${wallet.status}. Unblock/unlock first.` }, 409);
    }
  }

  const body = await request.json().catch(() => ({}));
  const note = String(body.note || body.reason || "").trim();

  const now = new Date().toISOString();
  const nextStatus = action === "approve" ? "approved" : "rejected";
  const amountPaisa = Number(row.amount_paisa || 0);

  const stmts = [
    env.DB.prepare("UPDATE deposit_requests SET status = ?, reviewed_at = ? WHERE id = ?")
      .bind(nextStatus, now, reqId)
  ];

  if (action === "approve") {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO wallets (user_id, available_balance_paisa, pending_balance_paisa, status, updated_at)
         VALUES (?, ?, 0, 'active', ?)
         ON CONFLICT(user_id) DO UPDATE SET
           available_balance_paisa = available_balance_paisa + excluded.available_balance_paisa,
           pending_balance_paisa = MAX(0, pending_balance_paisa - excluded.available_balance_paisa),
           updated_at = excluded.updated_at`
      ).bind(userId, amountPaisa, now)
    );
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO wallet_transactions (id, user_id, type, amount_paisa, reference_id, description, created_at)
         VALUES (?, ?, 'deposit', ?, ?, ?, ?)`
      ).bind(
        `tx_dep_${reqId}`,
        userId,
        amountPaisa,
        row.trx_id || reqId,
        `Deposit approved (${row.trx_id || reqId})${note ? " - " + note : ""}`,
        now
      )
    );
  } else {
    stmts.push(
      env.DB.prepare(
        `UPDATE wallets
         SET pending_balance_paisa = MAX(0, pending_balance_paisa - ?), updated_at = ?
         WHERE user_id = ?`
      ).bind(amountPaisa, now, userId)
    );
  }

  await env.DB.batch(stmts);
  return jsonResponse(request, env, { success: true, id: reqId, status: nextStatus });
}

async function handleAdminWithdraw(request, env, reqId, action) {
  const row = await env.DB.prepare("SELECT * FROM withdrawal_requests WHERE id = ?").bind(reqId).first();
  if (!row) return jsonResponse(request, env, { success: false, error: "Withdraw request not found." }, 404);
  if (String(row.status).toLowerCase() !== "pending") {
    return jsonResponse(request, env, { success: false, error: "Request already processed." }, 409);
  }

  const userId = row.user_id;
  if (action === "approve") {
    const wallet = await env.DB.prepare("SELECT COALESCE(status, 'active') AS status FROM wallets WHERE user_id = ?").bind(userId).first();
    if (wallet && wallet.status !== "active") {
      return jsonResponse(request, env, { success: false, error: `User wallet is ${wallet.status}. Unblock/unlock first.` }, 409);
    }
  }

  const body = await request.json().catch(() => ({}));
  const trxId = String(body.trxId || body.trx_id || "").trim().toUpperCase();
  const note = String(body.note || body.reason || "").trim();

  const now = new Date().toISOString();
  const nextStatus = action === "approve" ? "approved" : "rejected";
  const amountPaisa = Number(row.amount_paisa || 0);

  const stmts = [
    env.DB.prepare("UPDATE withdrawal_requests SET status = ?, reviewed_at = ? WHERE id = ?")
      .bind(nextStatus, now, reqId)
  ];

  if (action === "approve") {
    stmts.push(
      env.DB.prepare(
        `UPDATE wallets
         SET pending_balance_paisa = MAX(0, pending_balance_paisa - ?), updated_at = ?
         WHERE user_id = ?`
      ).bind(amountPaisa, now, userId)
    );
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO wallet_transactions (id, user_id, type, amount_paisa, reference_id, description, created_at)
         VALUES (?, ?, 'withdraw', ?, ?, ?, ?)`
      ).bind(
        `tx_wd_${reqId}`,
        userId,
        -Math.abs(amountPaisa),
        trxId || reqId,
        `Withdraw approved to ${row.bkash_number || ""}${trxId ? " · TrxID: " + trxId : ""}${note ? " - " + note : ""}`,
        now
      )
    );
  } else {
    stmts.push(
      env.DB.prepare(
        `UPDATE wallets
         SET available_balance_paisa = available_balance_paisa + ?,
             pending_balance_paisa = MAX(0, pending_balance_paisa - ?),
             updated_at = ?
         WHERE user_id = ?`
      ).bind(amountPaisa, amountPaisa, now, userId)
    );
  }

  await env.DB.batch(stmts);
  return jsonResponse(request, env, { success: true, id: reqId, status: nextStatus });
}

async function handleAdminOverview(request, env, adminUid) {
  const ownerUid = (env && env.OWNER_UID) || adminUid;

  const [counts, balances, deposits, withdrawals, personalWallet, multiDevices, auditLogs, actionCounts] =
    await env.DB.batch([
      env.DB.prepare(`
        SELECT
          COUNT(*) AS total_users,
          COALESCE(SUM(CASE WHEN COALESCE(status, 'active') = 'active' THEN 1 ELSE 0 END), 0) AS active_users,
          COALESCE(SUM(CASE WHEN status = 'locked' THEN 1 ELSE 0 END), 0) AS locked_users,
          COALESCE(SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END), 0) AS blocked_users
        FROM wallets
      `),
      env.DB.prepare(`
        SELECT
          COALESCE(SUM(available_balance_paisa), 0) AS all_users_balance_paisa,
          COALESCE(SUM(CASE WHEN user_id != ? THEN available_balance_paisa ELSE 0 END), 0) AS players_balance_paisa
        FROM wallets
      `).bind(ownerUid),
      env.DB.prepare(`
        SELECT
          COUNT(*) AS total_deposit_requests,
          COUNT(DISTINCT user_id) AS unique_depositors,
          COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_deposits,
          COALESCE(SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END), 0) AS approved_deposits,
          COALESCE(SUM(CASE WHEN status = 'approved' THEN amount_paisa ELSE 0 END), 0) AS approved_deposit_paisa
        FROM deposit_requests
      `),
      env.DB.prepare(`
        SELECT
          COUNT(*) AS total_withdraw_requests,
          COUNT(DISTINCT user_id) AS unique_withdrawers,
          COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_withdrawals,
          COALESCE(SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END), 0) AS approved_withdrawals,
          COALESCE(SUM(CASE WHEN status = 'approved' THEN amount_paisa ELSE 0 END), 0) AS approved_withdraw_paisa
        FROM withdrawal_requests
      `),
      env.DB.prepare(`
        SELECT user_id, available_balance_paisa, pending_balance_paisa, COALESCE(status, 'active') AS status
        FROM wallets WHERE user_id = ?
      `).bind(ownerUid),
      env.DB.prepare(`
        SELECT device_id, COUNT(DISTINCT user_id) AS account_count, GROUP_CONCAT(user_id) AS user_ids
        FROM user_devices
        GROUP BY device_id
        HAVING COUNT(DISTINCT user_id) >= 2
        ORDER BY account_count DESC
        LIMIT 50
      `),
      env.DB.prepare(`
        SELECT id, user_id, device_id, action, reason, actor_id, created_at
        FROM wallet_audit_logs
        ORDER BY rowid DESC
        LIMIT 50
      `),
      env.DB.prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN action = 'UNLOCK' THEN 1 ELSE 0 END), 0) AS unlocked_events,
          COALESCE(SUM(CASE WHEN action = 'UNBLOCK' THEN 1 ELSE 0 END), 0) AS unblocked_events
        FROM wallet_audit_logs
      `)
    ]);

  const dep = (deposits.results && deposits.results[0]) || {};
  const wd = (withdrawals.results && withdrawals.results[0]) || {};
  const totalDepositPaisa = Number(dep.approved_deposit_paisa || 0);
  const totalWithdrawPaisa = Number(wd.approved_withdraw_paisa || 0);
  const logs = auditLogs.results || [];
  const actCounts = (actionCounts.results && actionCounts.results[0]) || {};

  return jsonResponse(request, env, {
    success: true,
    owner_uid: ownerUid,
    counts: (counts.results && counts.results[0]) || {},
    action_history_counts: {
      unlocked_events: Number(actCounts.unlocked_events || 0),
      unblocked_events: Number(actCounts.unblocked_events || 0)
    },
    balances: (balances.results && balances.results[0]) || {},
    deposits: dep,
    withdrawals: wd,
    totals: {
      total_deposit_paisa: totalDepositPaisa,
      total_withdraw_paisa: totalWithdrawPaisa,
      net_flow_paisa: totalDepositPaisa - totalWithdrawPaisa
    },
    personal_wallet: (personalWallet.results && personalWallet.results[0]) || {
      user_id: ownerUid,
      available_balance_paisa: 0,
      pending_balance_paisa: 0,
      status: "active"
    },
    flagged_devices: multiDevices.results || [],
    audit_logs: logs
  });
}

async function handleUserStatusAction(request, env, actorUid) {
  const body = await request.json().catch(() => ({}));
  const userId = String(body.user_id || "").trim();
  const deviceId = String(body.device_id || "").trim();
  const action = String(body.action || "").trim().toLowerCase();
  const reason = String(body.reason || "").trim();

  if (!userId || !["lock", "unlock", "block", "unblock"].includes(action)) {
    return jsonResponse(request, env, { success: false, error: "Invalid user_id or action." }, 400);
  }
  if ((action === "lock" || action === "block") && !reason) {
    return jsonResponse(request, env, { success: false, error: "Reason is required." }, 400);
  }

  const now = new Date().toISOString();
  const nextStatus = action === "lock" ? "locked" : action === "block" ? "blocked" : "active";

  const batch = [
    env.DB.prepare(`
      INSERT INTO wallets (user_id, available_balance_paisa, pending_balance_paisa, status, lock_reason, locked_at, locked_by, updated_at)
      VALUES (?, 0, 0, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        status = excluded.status,
        lock_reason = excluded.lock_reason,
        locked_at = excluded.locked_at,
        locked_by = excluded.locked_by,
        updated_at = excluded.updated_at
    `).bind(
      userId,
      nextStatus,
      nextStatus === "active" ? null : reason,
      nextStatus === "active" ? null : now,
      nextStatus === "active" ? null : actorUid,
      now
    ),
    env.DB.prepare(`
      INSERT INTO wallet_audit_logs (id, user_id, device_id, action, reason, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(crypto.randomUUID(), userId, deviceId || null, action.toUpperCase(), reason || "Admin review", actorUid, now)
  ];

  if (action === "block" && deviceId) {
    batch.push(
      env.DB.prepare(`
        INSERT INTO blocked_devices (device_id, reason, blocked_by, blocked_at, is_active)
        VALUES (?, ?, ?, ?, 1)
        ON CONFLICT(device_id) DO UPDATE SET
          reason = excluded.reason,
          blocked_by = excluded.blocked_by,
          blocked_at = excluded.blocked_at,
          is_active = 1
      `).bind(deviceId, reason, actorUid, now)
    );
  }

  if (action === "unblock" && deviceId) {
    batch.push(
      env.DB.prepare("UPDATE blocked_devices SET is_active = 0 WHERE device_id = ?").bind(deviceId)
    );
  }

  await env.DB.batch(batch);
  return jsonResponse(request, env, { success: true, user_id: userId, status: nextStatus });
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
        const deviceId = (request.headers.get("X-Device-Id") || body.device_id || "").trim();
        const guard = await assertUserCanTransact(env, user.uid, deviceId);
        if (guard.blocked) return jsonResponse(request, env, guard.payload, guard.code);

        const paisa = parseAmountToPaisa(body.amount);
        const sender = normalizeBdPhone(body.senderNumber || body.phone || "");
        const trxId = String(body.trxId || body.trx_id || "").trim().toUpperCase();

        if (!paisa) return jsonResponse(request, env, { success: false, error: "Invalid amount." }, 400);
        if (!sender) return jsonResponse(request, env, { success: false, error: "Invalid sender bKash number." }, 400);
        if (!trxId || trxId.length < 6) {
          return jsonResponse(request, env, { success: false, error: "Valid TrxID is required." }, 400);
        }

        const dup = await env.DB.prepare(
          "SELECT id FROM deposit_requests WHERE UPPER(trx_id) = ? LIMIT 1"
        )
          .bind(trxId)
          .first();
        if (dup) {
          return jsonResponse(request, env, { success: false, error: "Duplicate TrxID already submitted." }, 409);
        }

        const id = crypto.randomUUID();
        const now = new Date().toISOString();

        await env.DB.batch([
          env.DB.prepare(
            "INSERT INTO deposit_requests (id, user_id, amount_paisa, sender_number, trx_id, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)"
          ).bind(id, user.uid, paisa, sender, trxId, now),
          env.DB.prepare(
            "INSERT INTO wallet_transactions (id, user_id, type, amount_paisa, reference_id, description, created_at) VALUES (?, ?, 'deposit', ?, ?, ?, ?)"
          ).bind(`tx_${id}`, user.uid, paisa, trxId, `Deposit from ${sender} (pending)`, now),
          env.DB.prepare(
            "INSERT INTO wallets (user_id, available_balance_paisa, pending_balance_paisa, status, updated_at) VALUES (?, 0, ?, 'active', ?) ON CONFLICT(user_id) DO UPDATE SET pending_balance_paisa = pending_balance_paisa + excluded.pending_balance_paisa, updated_at = excluded.updated_at"
          ).bind(user.uid, paisa, now)
        ]);

        return jsonResponse(request, env, { success: true, id, message: "Deposit submitted for admin approval." });
      }

      if (request.method === "POST" && path === "/withdraw/request") {
        if (!env || !env.DB) {
          return jsonResponse(request, env, { success: false, error: "Database not configured." }, 503);
        }
        const body = await request.json().catch(() => ({}));
        const deviceId = (request.headers.get("X-Device-Id") || body.device_id || "").trim();
        const guard = await assertUserCanTransact(env, user.uid, deviceId);
        if (guard.blocked) return jsonResponse(request, env, guard.payload, guard.code);

        const paisa = parseAmountToPaisa(body.amount);
        const bkash = normalizeBdPhone(body.bkashNumber || body.phone || "");

        if (!paisa) return jsonResponse(request, env, { success: false, error: "Invalid amount." }, 400);
        if (!bkash) return jsonResponse(request, env, { success: false, error: "Invalid bKash number." }, 400);

        await getOrCreateWallet(env, user.uid);

        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const results = await env.DB.batch([
          env.DB.prepare(
            "UPDATE wallets SET available_balance_paisa = available_balance_paisa - ?, pending_balance_paisa = pending_balance_paisa + ?, updated_at = ? WHERE user_id = ? AND available_balance_paisa >= ?"
          ).bind(paisa, paisa, now, user.uid, paisa),
          env.DB.prepare(
            "INSERT INTO withdrawal_requests (id, user_id, amount_paisa, bkash_number, status, created_at) SELECT ?, ?, ?, ?, 'pending', ? WHERE EXISTS (SELECT 1 FROM wallets WHERE user_id = ? AND updated_at = ?)"
          ).bind(id, user.uid, paisa, bkash, now, user.uid, now),
          env.DB.prepare(
            "INSERT INTO wallet_transactions (id, user_id, type, amount_paisa, reference_id, description, created_at) SELECT ?, ?, 'withdraw', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM wallets WHERE user_id = ? AND updated_at = ?)"
          ).bind(`tx_${id}`, user.uid, -paisa, bkash, `Withdraw to ${bkash} (pending)`, now, user.uid, now)
        ]);

        const walletChanges = (results[0] && results[0].meta && results[0].meta.changes) || 0;
        if (walletChanges === 0) {
          return jsonResponse(request, env, { success: false, error: "Insufficient balance." }, 400);
        }

        return jsonResponse(request, env, { success: true, id, message: "Withdrawal submitted for review." });
      }

      if (path.startsWith("/admin/")) {
        if (!isAdminUser(user, env)) {
          return jsonResponse(request, env, { success: false, error: "Admin permission denied." }, 403);
        }

        if (request.method === "GET" && path === "/admin/wallet/requests") {
          const type = url.searchParams.get("type") || "";
          const status = url.searchParams.get("status") || "";
          const requests = await listAdminRequests(env, type, status);
          return jsonResponse(request, env, { success: true, requests });
        }

        if (request.method === "GET" && path === "/admin/wallet/settings") {
          const bkashNumber = await getBkashNumber(env);
          return jsonResponse(request, env, { success: true, bkashNumber });
        }

        if (request.method === "POST" && path === "/admin/wallet/settings") {
          const body = await request.json().catch(() => ({}));
          const bkash = normalizeBdPhone(body.bkashNumber || body.bkash_number || "");
          if (!bkash) {
            return jsonResponse(request, env, { success: false, error: "Invalid bKash number." }, 400);
          }
          await setBkashNumber(env, bkash);
          return jsonResponse(request, env, { success: true, bkashNumber: bkash });
        }

        if (request.method === "GET" && path === "/admin/overview") {
          return await handleAdminOverview(request, env, user.uid);
        }

        if (request.method === "POST" && path === "/admin/users/status") {
          return await handleUserStatusAction(request, env, user.uid);
        }

        const depMatch = path.match(/^\/admin\/deposit\/([^/]+)\/(approve|reject)$/);
        if (request.method === "POST" && depMatch) {
          return await handleAdminDeposit(request, env, decodeURIComponent(depMatch[1]), depMatch[2]);
        }

        const wdMatch = path.match(/^\/admin\/withdraw\/([^/]+)\/(approve|reject)$/);
        if (request.method === "POST" && wdMatch) {
          return await handleAdminWithdraw(request, env, decodeURIComponent(wdMatch[1]), wdMatch[2]);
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
