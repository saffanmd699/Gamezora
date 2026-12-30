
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
  constructor(message, status = 401) {
    super(message);
    this.status = status;
  }
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...headers
    }
  });
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = String(
    env.ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGINS.join(",")
  ).split(",").map(x => x.trim()).filter(Boolean);

  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };

  if (allowed.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return headers;
}

function response(request, env, data, status = 200) {
  return json(data, status, corsHeaders(request, env));
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    const error = new Error("Invalid JSON request.");
    error.status = 400;
    throw error;
  }
}

function parseAmountToPaisa(value) {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("সঠিক টাকার পরিমাণ লিখুন।");
  }

  const paisa = Math.round(amount * 100);

  if (paisa <= 0 || paisa > MAX_AMOUNT_PAISA) {
    throw new Error("টাকার পরিমাণ সীমার বাইরে।");
  }

  return paisa;
}

function getAmountPaisa(body) {
  if (body.amount !== undefined && body.amount !== null && body.amount !== "") {
    return parseAmountToPaisa(body.amount);
  }

  const paisa = Number(body.amount_paisa);

  if (!Number.isSafeInteger(paisa) || paisa <= 0 || paisa > MAX_AMOUNT_PAISA) {
    throw new Error("সঠিক টাকার পরিমাণ লিখুন।");
  }

  return paisa;
}

function normalizeBdPhone(value) {
  let phone = String(value || "").replace(/\D/g, "");

  if (phone.startsWith("0088")) {
    phone = phone.slice(4);
  } else if (phone.startsWith("88")) {
    phone = phone.slice(2);
  }

  if (phone.length === 11 && phone.startsWith("01")) {
    return "+88" + phone;
  }

  throw new Error("সঠিক বাংলাদেশি মোবাইল নম্বর দিন।");
}

function normalizePaymentMethod(value) {
  const method = String(value || "bkash").toLowerCase().trim();

  if (method !== "bkash" && method !== "nagad") {
    throw new Error("সঠিক Payment Method নির্বাচন করুন।");
  }

  return method;
}

function randomId(prefix = "") {
  return prefix + crypto.randomUUID().replace(/-/g, "");
}

function decodeBase64Url(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

function decodeJwtPayload(token) {
  const parts = token.split(".");

  if (parts.length !== 3) {
    throw new AuthError("Invalid login token.");
  }

  try {
    return JSON.parse(
      new TextDecoder().decode(decodeBase64Url(parts[1]))
    );
  } catch {
    throw new AuthError("Invalid login token.");
  }
}

let jwksCache = null;
let jwksCacheTime = 0;

async function getGoogleJwks() {
  if (jwksCache && Date.now() - jwksCacheTime < 3600000) {
    return jwksCache;
  }

  const res = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  );

  if (!res.ok) {
    throw new Error("Firebase verification service unavailable.");
  }

  jwksCache = await res.json();
  jwksCacheTime = Date.now();

  return jwksCache;
}

async function verifyFirebaseIdToken(token, env) {
  const projectId = env.FIREBASE_PROJECT_ID;

  if (!projectId) {
    throw new Error("FIREBASE_PROJECT_ID is missing.");
  }

  const parts = token.split(".");

  if (parts.length !== 3) {
    throw new AuthError("Invalid login token.");
  }

  let header;

  try {
    header = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(parts[0]))
    );
  } catch {
    throw new AuthError("Invalid login token.");
  }

  if (header.alg !== "RS256" || !header.kid) {
    throw new AuthError("Invalid Firebase signing algorithm.");
  }

  const payload = decodeJwtPayload(token);
  const now = Math.floor(Date.now() / 1000);

  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    !payload.sub ||
    payload.exp <= now ||
    payload.iat > now + 60
  ) {
    throw new AuthError("Login session expired. আবার লগইন করুন।");
  }

  const jwks = await getGoogleJwks();
  const key = jwks.keys.find(k => k.kid === header.kid);

  if (!key) {
    throw new AuthError("Invalid Firebase signing key.");
  }

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    key,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const signature = decodeBase64Url(parts[2]);
  const signedData = new TextEncoder().encode(
    parts[0] + "." + parts[1]
  );

  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    signature,
    signedData
  );

  if (!valid) {
    throw new AuthError("Invalid Firebase login signature.");
  }

  return payload;
}

async function authenticate(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const match = auth.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    throw new AuthError("লগইন সেশন পাওয়া যায়নি।");
  }

  return verifyFirebaseIdToken(match[1], env);
}

function isAdminUser(user, env) {
  const emails = String(env.ADMIN_EMAILS || "")
    .split(",")
    .map(x => x.trim().toLowerCase())
    .filter(Boolean);

  const uids = String(env.ADMIN_UIDS || "")
    .split(",")
    .map(x => x.trim())
    .filter(Boolean);

  return (
    (user.email && emails.includes(user.email.toLowerCase())) ||
    uids.includes(user.user_id || user.sub)
  );
}

async function requireAdmin(request, env) {
  const user = await authenticate(request, env);

  if (!isAdminUser(user, env)) {
    throw new AuthError("Admin permission required.", 403);
  }

  return user;
}

async function getWalletSettings(env) {
  const row = await env.DB.prepare(
    "SELECT bkash_number, nagad_number FROM wallet_settings WHERE id = 1"
  ).first();

  return {
    bkashNumber: row?.bkash_number || DEFAULT_BKASH,
    nagadNumber: row?.nagad_number || DEFAULT_NAGAD
  };
}

async function setWalletSettings(env, body) {
  const bkash = normalizeBdPhone(
    body.bkashNumber || body.bkash_number || DEFAULT_BKASH
  );

  const nagad = normalizeBdPhone(
    body.nagadNumber || body.nagad_number || DEFAULT_NAGAD
  );

  await env.DB.prepare(`
    INSERT INTO wallet_settings
      (id, bkash_number, nagad_number, updated_at)
    VALUES (1, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET
      bkash_number = excluded.bkash_number,
      nagad_number = excluded.nagad_number,
      updated_at = CURRENT_TIMESTAMP
  `).bind(bkash, nagad).run();

  return {
    bkashNumber: bkash,
    nagadNumber: nagad
  };
}

async function getOrCreateWallet(env, userId) {
  await env.DB.prepare(`
    INSERT OR IGNORE INTO wallets
      (user_id, available_balance_paisa, pending_balance_paisa, updated_at)
    VALUES (?, 0, 0, CURRENT_TIMESTAMP)
  `).bind(userId).run();

  return await env.DB.prepare(`
    SELECT user_id, available_balance_paisa,
           pending_balance_paisa, status
    FROM wallets
    WHERE user_id = ?
  `).bind(userId).first();
}

async function listTransactions(env, userId) {
  const result = await env.DB.prepare(`
    SELECT
      wt.type,
      wt.amount_paisa,
      wt.description,
      wt.created_at,
      wt.reference_id,
      d.payment_method,
      d.trx_id,
      COALESCE(d.status, w.status, 'completed') AS status
    FROM wallet_transactions wt
    LEFT JOIN deposit_requests d
      ON wt.reference_id = 'deposit_' || d.id
    LEFT JOIN withdrawal_requests w
      ON wt.reference_id = 'withdraw_' || w.id
    WHERE wt.user_id = ?

    UNION ALL

    SELECT
      'deposit' AS type,
      d.amount_paisa,
      'Deposit request' AS description,
      d.created_at,
      'deposit_' || d.id AS reference_id,
      d.payment_method,
      d.trx_id,
      d.status
    FROM deposit_requests d
    WHERE d.user_id = ?
      AND d.status = 'pending'
      AND NOT EXISTS (
        SELECT 1 FROM wallet_transactions wt
        WHERE wt.reference_id = 'deposit_' || d.id
      )

    UNION ALL

    SELECT
      'withdraw' AS type,
      w.amount_paisa,
      'Withdrawal request' AS description,
      w.created_at,
      'withdraw_' || w.id AS reference_id,
      w.payment_method,
      NULL AS trx_id,
      w.status
    FROM withdrawal_requests w
    WHERE w.user_id = ?
      AND w.status = 'pending'
      AND NOT EXISTS (
        SELECT 1 FROM wallet_transactions wt
        WHERE wt.reference_id = 'withdraw_' || w.id
      )

    ORDER BY created_at DESC
    LIMIT 100
  `).bind(userId, userId, userId).all();

  return result.results || [];
}

/* DEPOSIT REQUEST */

async function createDeposit(env, user, body) {
  const amount = getAmountPaisa(body);

  const sender = normalizeBdPhone(
    body.senderNumber || body.sender_number || body.phone
  );

  const trxId = String(
    body.trxId || body.trx_id || ""
  ).trim();

  const method = normalizePaymentMethod(
    body.paymentMethod || body.payment_method
  );

  if (trxId.length < 5 || trxId.length > 100) {
    throw new Error("সঠিক TrxID দিন।");
  }

  await getOrCreateWallet(env, user.user_id);

  const id = randomId("dep_");

  try {
    const results = await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO deposit_requests
          (id, user_id, amount_paisa, sender_number,
           trx_id, payment_method, status)
        VALUES (?, ?, ?, ?, ?, ?, 'pending')
      `).bind(
        id,
        user.user_id,
        amount,
        sender,
        trxId,
        method
      ),

      env.DB.prepare(`
        UPDATE wallets
        SET pending_balance_paisa =
              pending_balance_paisa + ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
          AND EXISTS (
            SELECT 1
            FROM deposit_requests
            WHERE id = ?
              AND user_id = ?
              AND status = 'pending'
          )
      `).bind(
        amount,
        user.user_id,
        id,
        user.user_id
      )
    ]);

    if (
      !results[0]?.meta?.changes ||
      !results[1]?.meta?.changes
    ) {
      throw new Error("Deposit request তৈরি করা যায়নি।");
    }
  } catch (error) {
    if (String(error.message).toLowerCase().includes("unique")) {
      throw new Error("এই TrxID দিয়ে আগেই Request করা হয়েছে।");
    }
    throw error;
  }

  return {
    requestId: id,
    status: "pending",
    message: "আপনার ডিপোজিট অনুরোধ জমা হয়েছে।"
  };
}

/* WITHDRAW REQUEST */

async function createWithdrawal(env, user, body) {
  const amount = getAmountPaisa(body);

  const number = normalizeBdPhone(
    body.paymentNumber ||
    body.payment_number ||
    body.bkashNumber ||
    body.nagadNumber ||
    body.account_number ||
    body.phone
  );

  const method = normalizePaymentMethod(
    body.paymentMethod || body.payment_method
  );

  await getOrCreateWallet(env, user.user_id);

  const id = randomId("wd_");

  const results = await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO withdrawal_requests
        (id, user_id, amount_paisa, bkash_number,
         payment_method, status)
      SELECT ?, user_id, ?, ?, ?, 'pending'
      FROM wallets
      WHERE user_id = ?
        AND available_balance_paisa - pending_balance_paisa >= ?
    `).bind(
      id,
      amount,
      number,
      method,
      user.user_id,
      amount
    ),

    env.DB.prepare(`
      UPDATE wallets
      SET pending_balance_paisa = pending_balance_paisa + ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
        AND EXISTS (
          SELECT 1
          FROM withdrawal_requests
          WHERE id = ?
            AND user_id = ?
            AND status = 'pending'
        )
    `).bind(
      amount,
      user.user_id,
      id,
      user.user_id
    )
  ]);

  if (!results[0]?.meta?.changes) {
    throw new Error("পর্যাপ্ত Available Balance নেই।");
  }

  if (!results[1]?.meta?.changes) {
    throw new Error("Withdraw request তৈরি করা যায়নি।");
  }

  return {
    requestId: id,
    status: "pending",
    message: "আপনার Withdraw অনুরোধ জমা হয়েছে।"
  };
}

/* ADMIN REQUEST LIST */

async function listRequests(env, type, status = "") {
  let rows = [];

  if (type === "deposit" || type === "all") {
    let sql = `
      SELECT
        id,
        user_id,
        amount_paisa,
        sender_number,
        trx_id,
        payment_method,
        status,
        created_at,
        reviewed_at,
        NULL AS bkash_number,
        'deposit' AS request_type
      FROM deposit_requests
    `;

    const bindings = [];

    if (status) {
      sql += " WHERE status = ?";
      bindings.push(status);
    }

    sql += " ORDER BY created_at DESC LIMIT 200";

    const result = await env.DB.prepare(sql).bind(...bindings).all();
    rows = rows.concat(result.results || []);
  }

  if (type === "withdraw" || type === "withdrawal" || type === "all") {
    let sql = `
      SELECT
        id,
        user_id,
        amount_paisa,
        NULL AS sender_number,
        NULL AS trx_id,
        payment_method,
        status,
        created_at,
        reviewed_at,
        bkash_number,
        'withdraw' AS request_type
      FROM withdrawal_requests
    `;

    const bindings = [];

    if (status) {
      sql += " WHERE status = ?";
      bindings.push(status);
    }

    sql += " ORDER BY created_at DESC LIMIT 200";

    const result = await env.DB.prepare(sql).bind(...bindings).all();
    rows = rows.concat(result.results || []);
  }

  rows.sort((a, b) =>
    String(b.created_at || "").localeCompare(String(a.created_at || ""))
  );

  return rows.slice(0, 200);
}

/* ADMIN DEPOSIT APPROVE / REJECT */

async function reviewDeposit(env, body) {
  const id = String(body.requestId || "").trim();
  const decision = String(body.decision || "").toLowerCase();

  if (!id || !["approve", "reject"].includes(decision)) {
    throw new Error("Invalid deposit review request.");
  }

  const request = await env.DB.prepare(`
    SELECT user_id, amount_paisa
    FROM deposit_requests
    WHERE id = ? AND status = 'pending'
  `).bind(id).first();

  if (!request) {
    throw new Error("Request not found or already reviewed.");
  }

  await getOrCreateWallet(env, request.user_id);

  const marker = randomId("review_");

  if (decision === "reject") {
    const results = await env.DB.batch([
      env.DB.prepare(`
        UPDATE deposit_requests
        SET status = 'rejected',
            reviewed_at = ?
        WHERE id = ?
          AND status = 'pending'
      `).bind(marker, id),

      env.DB.prepare(`
        UPDATE wallets
        SET pending_balance_paisa =
              pending_balance_paisa - ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
          AND pending_balance_paisa >= ?
          AND EXISTS (
            SELECT 1
            FROM deposit_requests
            WHERE id = ?
              AND user_id = ?
              AND status = 'rejected'
              AND reviewed_at = ?
          )
      `).bind(
        request.amount_paisa,
        request.user_id,
        request.amount_paisa,
        id,
        request.user_id,
        marker
      )
    ]);

    if (
      !results[0]?.meta?.changes ||
      !results[1]?.meta?.changes
    ) {
      throw new Error("Deposit rejection failed.");
    }

    return { status: "rejected" };
  }

  const results = await env.DB.batch([
    env.DB.prepare(`
      UPDATE deposit_requests
      SET status = 'approved',
          reviewed_at = ?
      WHERE id = ?
        AND status = 'pending'
    `).bind(marker, id),

    env.DB.prepare(`
      UPDATE wallets
      SET available_balance_paisa =
            available_balance_paisa + ?,
          pending_balance_paisa =
            pending_balance_paisa - ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
        AND pending_balance_paisa >= ?
        AND EXISTS (
          SELECT 1
          FROM deposit_requests
          WHERE id = ?
            AND user_id = ?
            AND status = 'approved'
            AND reviewed_at = ?
        )
    `).bind(
      request.amount_paisa,
      request.amount_paisa,
      request.user_id,
      request.amount_paisa,
      id,
      request.user_id,
      marker
    ),

    env.DB.prepare(`
      INSERT INTO wallet_transactions
        (id, user_id, type, amount_paisa,
         reference_id, description)
      SELECT
        ?,
        user_id,
        'deposit',
        amount_paisa,
        ?,
        'Deposit approved'
      FROM deposit_requests
      WHERE id = ?
        AND user_id = ?
        AND status = 'approved'
        AND reviewed_at = ?
        AND NOT EXISTS (
          SELECT 1
          FROM wallet_transactions
          WHERE reference_id = ?
        )
    `).bind(
      randomId("tx_"),
      "deposit_" + id,
      id,
      request.user_id,
      marker,
      "deposit_" + id
    )
  ]);

  if (
    !results[0]?.meta?.changes ||
    !results[1]?.meta?.changes ||
    !results[2]?.meta?.changes
  ) {
    throw new Error("Deposit approval failed.");
  }

  return { status: "approved" };
}

/* ADMIN WITHDRAW APPROVE / REJECT */

async function reviewWithdrawal(env, body) {
  const id = String(body.requestId || "").trim();
  const decision = String(body.decision || "").toLowerCase();

  if (!id || !["approve", "reject"].includes(decision)) {
    throw new Error("Invalid withdrawal review request.");
  }

  const request = await env.DB.prepare(`
    SELECT user_id, amount_paisa
    FROM withdrawal_requests
    WHERE id = ? AND status = 'pending'
  `).bind(id).first();

  if (!request) {
    throw new Error("Request not found or already reviewed.");
  }

  const marker = randomId("review_");

  if (decision === "reject") {
    const results = await env.DB.batch([
      env.DB.prepare(`
        UPDATE withdrawal_requests
        SET status = 'rejected', reviewed_at = ?
        WHERE id = ? AND status = 'pending'
      `).bind(marker, id),

      env.DB.prepare(`
        UPDATE wallets
        SET pending_balance_paisa =
              MAX(0, pending_balance_paisa - ?),
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
          AND EXISTS (
            SELECT 1
            FROM withdrawal_requests
            WHERE id = ?
              AND reviewed_at = ?
              AND status = 'rejected'
          )
      `).bind(
        request.amount_paisa,
        request.user_id,
        id,
        marker
      )
    ]);

    if (!results[0]?.meta?.changes || !results[1]?.meta?.changes) {
      throw new Error("Withdrawal rejection failed.");
    }

    return { status: "rejected" };
  }

  const results = await env.DB.batch([
    env.DB.prepare(`
      UPDATE withdrawal_requests
      SET status = 'approved', reviewed_at = ?
      WHERE id = ? AND status = 'pending'
        AND EXISTS (
          SELECT 1
          FROM wallets
          WHERE wallets.user_id = withdrawal_requests.user_id
            AND wallets.available_balance_paisa >= withdrawal_requests.amount_paisa
            AND wallets.pending_balance_paisa >= withdrawal_requests.amount_paisa
        )
    `).bind(marker, id),

    env.DB.prepare(`
      UPDATE wallets
      SET available_balance_paisa =
            available_balance_paisa - ?,
          pending_balance_paisa =
            pending_balance_paisa - ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
        AND pending_balance_paisa >= ?
        AND available_balance_paisa >= ?
        AND EXISTS (
          SELECT 1
          FROM withdrawal_requests
          WHERE id = ?
            AND reviewed_at = ?
            AND status = 'approved'
            AND user_id = ?
        )
    `).bind(
      request.amount_paisa,
      request.amount_paisa,
      request.user_id,
      request.amount_paisa,
      request.amount_paisa,
      id,
      marker,
      request.user_id
    ),

    env.DB.prepare(`
      INSERT INTO wallet_transactions
        (id, user_id, type, amount_paisa, reference_id, description)
      SELECT
        ?,
        user_id,
        'withdraw',
        amount_paisa,
        ?,
        'Withdrawal approved'
      FROM withdrawal_requests
      WHERE id = ?
        AND reviewed_at = ?
        AND status = 'approved'
        AND NOT EXISTS (
          SELECT 1
          FROM wallet_transactions
          WHERE reference_id = ?
        )
    `).bind(
      randomId("tx_"),
      "withdraw_" + id,
      id,
      marker,
      "withdraw_" + id
    )
  ]);

  if (!results[0]?.meta?.changes || !results[1]?.meta?.changes) {
    throw new Error("Withdrawal approval failed or balance insufficient.");
  }

  return { status: "approved" };
}

/* MAIN ROUTER */

async function handleRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(request, env)
    });
  }

  if (method === "GET" && path === "/health") {
    return response(request, env, {
      success: true,
      service: "GameZora Backend",
      status: "online"
    });
  }

  if (method === "POST" && path === "/check-invite") {
    const body = await readBody(request);
    const submitted = String(body.inviteCode || body.code || "").trim();
    const expected = String(env.INVITE_CODE || "").trim();

    if (!expected) {
      return response(request, env, {
        success: false,
        error: "Invite verification is not configured."
      }, 503);
    }

    if (!submitted || submitted !== expected) {
      return response(request, env, {
        success: false,
        error: "Invalid invitation code."
      }, 403);
    }

    return response(request, env, {
      success: true,
      valid: true
    });
  }

  if (method === "GET" && path === "/wallet/settings") {
    const settings = await getWalletSettings(env);

    return response(request, env, {
      success: true,
      ...settings
    });
  }

  const user = await authenticate(request, env);
  user.user_id = user.user_id || user.sub;

  if (method === "GET" && path === "/wallet") {
    const wallet = await getOrCreateWallet(env, user.user_id);

    const available = Number(wallet.available_balance_paisa || 0);
    const pending = Number(wallet.pending_balance_paisa || 0);

    return response(request, env, {
      success: true,
      wallet: {
        main_balance_paisa: available,
        balance_paisa: available,
        available_balance_paisa: available,
        availableBalancePaisa: available,
        availableBalance: available,

        bonus_balance_paisa: 0,
        bonusBalancePaisa: 0,

        pending_balance_paisa: pending,
        pendingBalancePaisa: pending,
        pendingBalance: pending,

        currency: "BDT",
        status: wallet.status || "active"
      }
    });
  }

  if (method === "GET" && path === "/wallet/transactions") {
    const transactions = await listTransactions(env, user.user_id);

    return response(request, env, {
      success: true,
      transactions
    });
  }

  if (method === "POST" && path === "/deposit/request") {
    const body = await readBody(request);
    const result = await createDeposit(env, user, body);

    return response(request, env, {
      success: true,
      ...result
    });
  }

  if (method === "POST" && path === "/withdraw/request") {
    const body = await readBody(request);
    const result = await createWithdrawal(env, user, body);

    return response(request, env, {
      success: true,
      ...result
    });
  }

  /* ADMIN API */

  if (path.startsWith("/admin/")) {
    if (!isAdminUser(user, env)) {
      throw new AuthError("Admin permission required.", 403);
    }

    if (method === "GET" && path === "/admin/deposits") {
      const requests = await listRequests(env, "deposit");

      return response(request, env, {
        success: true,
        requests
      });
    }

    if (method === "GET" && path === "/admin/withdrawals") {
      const requests = await listRequests(env, "withdraw");

      return response(request, env, {
        success: true,
        requests
      });
    }

    if (method === "GET" && path === "/admin/wallet/requests") {
      const type = String(url.searchParams.get("type") || "all").toLowerCase();
      const status = String(url.searchParams.get("status") || "").toLowerCase();

      if (
        !["all", "deposit", "withdraw", "withdrawal"].includes(type) ||
        (status && !["pending", "approved", "rejected"].includes(status))
      ) {
        throw new Error("Invalid request filter.");
      }

      const requests = await listRequests(env, type, status);

      return response(request, env, {
        success: true,
        requests
      });
    }

    if (method === "POST" && path === "/admin/wallet/settings") {
      const body = await readBody(request);
      const settings = await setWalletSettings(env, body);

      return response(request, env, {
        success: true,
        settings
      });
    }

    if (method === "POST" && path === "/admin/deposit/review") {
      const body = await readBody(request);
      const result = await reviewDeposit(env, body);

      return response(request, env, {
        success: true,
        ...result
      });
    }

    if (method === "POST" && path === "/admin/withdrawal/review") {
      const body = await readBody(request);
      const result = await reviewWithdrawal(env, body);

      return response(request, env, {
        success: true,
        ...result
      });
    }

    const depositMatch = path.match(
      /^\/admin\/deposit\/([^/]+)\/(approve|reject)$/
    );

    if (method === "POST" && depositMatch) {
      const requestId = decodeURIComponent(depositMatch[1]);
      const decision = depositMatch[2];

      await readBody(request);

      const result = await reviewDeposit(env, {
        requestId,
        decision
      });

      return response(request, env, {
        success: true,
        ...result
      });
    }

    const withdrawMatch = path.match(
      /^\/admin\/withdraw\/([^/]+)\/(approve|reject)$/
    );

    if (method === "POST" && withdrawMatch) {
      const requestId = decodeURIComponent(withdrawMatch[1]);
      const decision = withdrawMatch[2];

      await readBody(request);

      const result = await reviewWithdrawal(env, {
        requestId,
        decision
      });

      return response(request, env, {
        success: true,
        ...result
      });
    }
  }

  return response(request, env, {
    success: false,
    error: "Route not found."
  }, 404);
}

export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env);
    } catch (error) {
      const status = error.status ||
        (error instanceof AuthError ? 401 : 500);

      return response(request, env, {
        success: false,
        error: error.message || "Internal server error."
      }, status);
    }
  }
};
