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
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-Device-ID",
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

  if (
    !Number.isSafeInteger(paisa) ||
    paisa <= 0 ||
    paisa > MAX_AMOUNT_PAISA
  ) {
    throw new Error("টাকার পরিমাণ সীমার বাইরে।");
  }

  return paisa;
}

function getAmountPaisa(body) {
  if (
    body.amount !== undefined &&
    body.amount !== null &&
    body.amount !== ""
  ) {
    return parseAmountToPaisa(body.amount);
  }

  const paisa = Number(body.amount_paisa);

  if (
    !Number.isSafeInteger(paisa) ||
    paisa <= 0 ||
    paisa > MAX_AMOUNT_PAISA
  ) {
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

/* FIREBASE USER LOGIN TOKEN VERIFICATION */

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
    payload.iss !==
      `https://securetoken.google.com/${projectId}` ||
    !payload.sub ||
    payload.exp <= now ||
    payload.iat > now + 60
  ) {
    throw new AuthError(
      "Login session expired. আবার লগইন করুন।"
    );
  }

  const jwks = await getGoogleJwks();
  const key = jwks.keys.find(k => k.kid === header.kid);

  if (!key) {
    throw new AuthError("Invalid Firebase signing key.");
  }

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    key,
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256"
    },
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
    (user.email &&
      emails.includes(user.email.toLowerCase())) ||
    uids.includes(user.user_id || user.sub)
  );
}

async function requireAdmin(request, env) {
  const user = await authenticate(request, env);

  if (!isAdminUser(user, env)) {
    throw new AuthError("Admin permission required.", 403);
  }

  user.user_id = user.user_id || user.sub;
  return user;
}

/* FIREBASE ADMIN SERVICE ACCOUNT */

let adminTokenCache = {
  token: "",
  expiresAt: 0
};

function base64UrlEncode(value) {
  let bytes;

  if (typeof value === "string") {
    bytes = new TextEncoder().encode(value);
  } else if (value instanceof ArrayBuffer) {
    bytes = new Uint8Array(value);
  } else if (ArrayBuffer.isView(value)) {
    bytes = new Uint8Array(
      value.buffer,
      value.byteOffset,
      value.byteLength
    );
  } else if (Array.isArray(value)) {
    bytes = new Uint8Array(value);
  } else {
    throw new Error("Invalid data for Base64URL encoding.");
  }

  let binary = "";

  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function pemToBytes(pem) {
  const clean = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");

  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

async function getFirebaseAdminToken(env) {
  if (
    adminTokenCache.token &&
    adminTokenCache.expiresAt > Date.now() + 60000
  ) {
    return adminTokenCache.token;
  }

  let account;

  try {
    account = JSON.parse(
      env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}"
    );
  } catch {
    throw new Error(
      "Firebase Service Account JSON is invalid."
    );
  }

  if (!account.client_email || !account.private_key) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_JSON Secret is missing or incomplete."
    );
  }

  const now = Math.floor(Date.now() / 1000);

  const header = base64UrlEncode(
    JSON.stringify({
      alg: "RS256",
      typ: "JWT"
    })
  );

  const claim = base64UrlEncode(
    JSON.stringify({
      iss: account.client_email,
      scope:
        "https://www.googleapis.com/auth/identitytoolkit",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600
    })
  );

  const unsigned = header + "." + claim;

  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToBytes(account.private_key),
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(unsigned)
  );

  const assertion =
    unsigned + "." + base64UrlEncode(signature);

  const tokenResponse = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type:
          "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion
      })
    }
  );

  const tokenData = await tokenResponse.json();

  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error(
      "Firebase Admin OAuth failed: " +
      (
        tokenData.error_description ||
        tokenData.error ||
        "Unknown error"
      )
    );
  }

  adminTokenCache = {
    token: tokenData.access_token,
    expiresAt:
      Date.now() +
      Number(tokenData.expires_in || 3600) * 1000
  };

  return adminTokenCache.token;
}

/* FIREBASE USER COUNT */

async function getFirebaseUserStats(env) {
  const projectId = env.FIREBASE_PROJECT_ID;

  if (!projectId) {
    throw new Error("FIREBASE_PROJECT_ID is missing.");
  }

  const token = await getFirebaseAdminToken(env);

  let nextPageToken = "";
  let totalUsers = 0;
  let disabledUsers = 0;
  let pageCount = 0;

  do {
    const query = new URLSearchParams({
      maxResults: "1000"
    });

    if (nextPageToken) {
      query.set("nextPageToken", nextPageToken);
    }

    const url =
      "https://identitytoolkit.googleapis.com/v1/projects/" +
      encodeURIComponent(projectId) +
      "/accounts:batchGet?" +
      query.toString();

    const result = await fetch(url, {
      headers: {
        Authorization: "Bearer " + token
      }
    });

    const data = await result.json();

    if (!result.ok) {
      throw new Error(
        "Firebase user count failed: " +
        (data.error?.message || "Unknown Firebase error")
      );
    }

    const users = Array.isArray(data.users)
      ? data.users
      : [];

    totalUsers += users.length;

    disabledUsers += users.filter(
      u => u.disabled === true
    ).length;

    nextPageToken = data.nextPageToken || "";
    pageCount++;

    if (pageCount > 10000) {
      throw new Error(
        "Firebase user count safety limit reached."
      );
    }
  } while (nextPageToken);

  return {
    totalUsers,
    disabledUsers,
    activeUsers: Math.max(
      0,
      totalUsers - disabledUsers
    )
  };
}

/* FIREBASE USER LOCK / UNLOCK */

async function updateFirebaseUserStatus(
  env,
  userId,
  disabled
) {
  const projectId = env.FIREBASE_PROJECT_ID;
  const token = await getFirebaseAdminToken(env);

  const result = await fetch(
    "https://identitytoolkit.googleapis.com/v1/projects/" +
      encodeURIComponent(projectId) +
      "/accounts:update",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        localId: userId,
        disableUser: disabled
      })
    }
  );

  const data = await result.json();

  if (!result.ok) {
    throw new Error(
      "Firebase account update failed: " +
      (data.error?.message || "Unknown Firebase error")
    );
  }

  return data;
}

/* ADMIN USERS FOR LOCK SELECTOR */

async function getAdminUsers(env, limit = 150) {
  const token = await getFirebaseAdminToken(env);
  const projectId = env.FIREBASE_PROJECT_ID;

  const safeLimit = Math.min(
    1000,
    Math.max(1, Number(limit) || 150)
  );

  const query = new URLSearchParams({
    maxResults: String(safeLimit)
  });

  const result = await fetch(
    "https://identitytoolkit.googleapis.com/v1/projects/" +
      encodeURIComponent(projectId) +
      "/accounts:batchGet?" +
      query.toString(),
    {
      headers: {
        Authorization: "Bearer " + token
      }
    }
  );

  const data = await result.json();

  if (!result.ok) {
    throw new Error(
      "Firebase users list failed: " +
      (data.error?.message || "Unknown error")
    );
  }

  return (data.users || []).map(u => ({
    uid: u.localId || "",
    user_id: u.localId || "",
    email: u.email || "",
    phoneNumber: u.phoneNumber || "",
    displayName: u.displayName || "",
    disabled: u.disabled === true
  }));
}

/* WALLET SETTINGS */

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
    body.bkashNumber ||
    body.bkash_number ||
    DEFAULT_BKASH
  );

  const nagad = normalizeBdPhone(
    body.nagadNumber ||
    body.nagad_number ||
    DEFAULT_NAGAD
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

/* WALLET */

async function getOrCreateWallet(env, userId) {
  await env.DB.prepare(`
    INSERT OR IGNORE INTO wallets
      (user_id, available_balance_paisa,
       pending_balance_paisa, updated_at)
    VALUES (?, 0, 0, CURRENT_TIMESTAMP)
  `).bind(userId).run();

  return await env.DB.prepare(`
    SELECT user_id,
           available_balance_paisa,
           pending_balance_paisa,
           status
    FROM wallets
    WHERE user_id = ?
  `).bind(userId).first();
}

/* TRANSACTION HISTORY */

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
        SELECT 1
        FROM wallet_transactions wt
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
        SELECT 1
        FROM wallet_transactions wt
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
    body.senderNumber ||
    body.sender_number ||
    body.phone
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
    if (
      String(error.message).toLowerCase().includes("unique")
    ) {
      throw new Error(
        "এই TrxID দিয়ে আগেই Request করা হয়েছে।"
      );
    }

    throw error;
  }

  return {
    requestId: id,
    status: "pending",
    message: "আপনার ডিপোজিট অনুরোধ জমা হয়েছে।"
  };
}



/* WITHDRAW REQUEST — DOUBLE DEDUCTION FIX */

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

  const clientRequestId = String(
    body.idempotencyKey ||
    body.idempotency_key ||
    body.clientRequestId ||
    body.client_request_id ||
    body.requestKey ||
    ""
  ).trim().slice(0, 120);

  await getOrCreateWallet(env, user.user_id);

  // Prevent two identical rapid requests from creating
  // separate pending withdrawal requests.
  const recentDuplicate = await env.DB.prepare(`
    SELECT id, status
    FROM withdrawal_requests
    WHERE user_id = ?
      AND amount_paisa = ?
      AND bkash_number = ?
      AND payment_method = ?
      AND status = 'pending'
      AND created_at >= datetime('now', '-15 seconds')
    ORDER BY created_at DESC
    LIMIT 1
  `).bind(
    user.user_id,
    amount,
    number,
    method
  ).first();

  if (recentDuplicate) {
    return {
      requestId: recentDuplicate.id,
      status: recentDuplicate.status,
      deduplicated: true,
      message: "আপনার Withdraw অনুরোধ ইতিমধ্যে জমা হয়েছে।"
    };
  }

  // Avoid adding wd_ twice when the frontend already
  // sends a request ID beginning with wd_.
  const cleanRequestId = clientRequestId.replace(
    /[^a-zA-Z0-9_-]/g,
    ""
  ).slice(0, 60);

  const id = cleanRequestId
    ? (
        cleanRequestId.startsWith("wd_")
          ? cleanRequestId
          : "wd_" + cleanRequestId
      )
    : randomId("wd_");

  /*
   * IMPORTANT FIX:
   *
   * The wallet update must happen only if the INSERT
   * immediately before it actually inserted a NEW row.
   *
   * changes() = 1 prevents an ignored duplicate INSERT
   * from deducting the wallet balance again.
   */

  const results = await env.DB.batch([
    env.DB.prepare(`
      INSERT OR IGNORE INTO withdrawal_requests
        (
          id,
          user_id,
          amount_paisa,
          bkash_number,
          payment_method,
          status
        )
      SELECT
        ?,
        user_id,
        ?,
        ?,
        ?,
        'pending'
      FROM wallets
      WHERE user_id = ?
        AND available_balance_paisa >= ?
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
      SET
        available_balance_paisa =
          available_balance_paisa - ?,

        pending_balance_paisa =
          pending_balance_paisa + ?,

        updated_at = CURRENT_TIMESTAMP

      WHERE user_id = ?
        AND available_balance_paisa >= ?

        -- Only debit when the preceding INSERT
        -- successfully created a new withdrawal row.
        AND changes() = 1

        AND EXISTS (
          SELECT 1
          FROM withdrawal_requests
          WHERE id = ?
            AND user_id = ?
            AND status = 'pending'
        )

        AND NOT EXISTS (
          SELECT 1
          FROM wallet_transactions
          WHERE reference_id = ?
        )
    `).bind(
      amount,
      amount,
      user.user_id,
      amount,
      id,
      user.user_id,
      "withdraw_" + id
    )
  ]);

  const inserted = Number(
    results[0]?.meta?.changes || 0
  );

  const debited = Number(
    results[1]?.meta?.changes || 0
  );

  // INSERT was ignored: return the existing request
  // without deducting the wallet again.
  if (inserted === 0) {
    const existing = await env.DB.prepare(`
      SELECT id, status
      FROM withdrawal_requests
      WHERE id = ?
        AND user_id = ?
    `).bind(
      id,
      user.user_id
    ).first();

    if (existing) {
      return {
        requestId: existing.id,
        status: existing.status,
        deduplicated: true,
        message: "আপনার Withdraw অনুরোধ ইতিমধ্যে জমা হয়েছে।"
      };
    }

    throw new Error(
      "পর্যাপ্ত Available Balance নেই।"
    );
  }

  if (debited !== 1) {
    throw new Error(
      "Withdraw request তৈরি করা যায়নি। Wallet balance যাচাই করুন।"
    );
  }

  return {
    requestId: id,
    status: "pending",
    deduplicated: false,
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

    const result = await env.DB.prepare(sql)
      .bind(...bindings)
      .all();

    rows = rows.concat(result.results || []);
  }

  if (
    type === "withdraw" ||
    type === "withdrawal" ||
    type === "all"
  ) {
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

    const result = await env.DB.prepare(sql)
      .bind(...bindings)
      .all();

    rows = rows.concat(result.results || []);
  }

  rows.sort((a, b) =>
    String(b.created_at || "").localeCompare(
      String(a.created_at || "")
    )
  );

  return rows.slice(0, 200);
}

/* ADMIN DEPOSIT APPROVE / REJECT */

async function reviewDeposit(env, body) {
  const id = String(body.requestId || "").trim();
  const decision = String(body.decision || "").toLowerCase();

  if (
    !id ||
    !["approve", "reject"].includes(decision)
  ) {
    throw new Error("Invalid deposit review request.");
  }

  const request = await env.DB.prepare(`
    SELECT user_id, amount_paisa
    FROM deposit_requests
    WHERE id = ? AND status = 'pending'
  `).bind(id).first();

  if (!request) {
    throw new Error(
      "Request not found or already reviewed."
    );
  }

  const amount = Number(request.amount_paisa);
  const userId = request.user_id;

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Invalid deposit amount.");
  }

  await getOrCreateWallet(env, userId);

  const marker = randomId("review_");

  if (decision === "reject") {
    const results = await env.DB.batch([
      env.DB.prepare(`
        UPDATE deposit_requests
        SET status = 'rejected',
            reviewed_at = ?
        WHERE id = ?
          AND user_id = ?
          AND status = 'pending'
          AND EXISTS (
            SELECT 1
            FROM wallets
            WHERE wallets.user_id = deposit_requests.user_id
              AND wallets.pending_balance_paisa >=
                  deposit_requests.amount_paisa
          )
      `).bind(marker, id, userId),

      env.DB.prepare(`
        UPDATE wallets
        SET pending_balance_paisa =
              pending_balance_paisa - ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
          AND EXISTS (
            SELECT 1
            FROM deposit_requests
            WHERE id = ?
              AND user_id = ?
              AND status = 'rejected'
              AND reviewed_at = ?
          )
      `).bind(amount, userId, id, userId, marker)
    ]);

    if (
      !results[0]?.meta?.changes ||
      !results[1]?.meta?.changes
    ) {
      throw new Error("Deposit rejection failed.");
    }

    return { status: "rejected" };
  }

  const referenceId = "deposit_" + id;

  const results = await env.DB.batch([
    env.DB.prepare(`
      UPDATE deposit_requests
      SET status = 'approved',
          reviewed_at = ?
      WHERE id = ?
        AND user_id = ?
        AND status = 'pending'
        AND EXISTS (
          SELECT 1
          FROM wallets
          WHERE wallets.user_id = deposit_requests.user_id
            AND wallets.pending_balance_paisa >=
                deposit_requests.amount_paisa
        )
        AND NOT EXISTS (
          SELECT 1
          FROM wallet_transactions
          WHERE reference_id = ?
        )
    `).bind(marker, id, userId, referenceId),

    env.DB.prepare(`
      UPDATE wallets
      SET available_balance_paisa =
            available_balance_paisa + ?,
          pending_balance_paisa =
            pending_balance_paisa - ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
        AND EXISTS (
          SELECT 1
          FROM deposit_requests
          WHERE id = ?
            AND user_id = ?
            AND status = 'approved'
            AND reviewed_at = ?
        )
    `).bind(
      amount,
      amount,
      userId,
      id,
      userId,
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
      referenceId,
      id,
      userId,
      marker,
      referenceId
    )
  ]);

  if (
    !results[0]?.meta?.changes ||
    !results[1]?.meta?.changes ||
    !results[2]?.meta?.changes
  ) {
    throw new Error(
      "Deposit approval failed. Check request and wallet balance."
    );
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

  const amount = Number(request.amount_paisa);
  const userId = request.user_id;
  const marker = randomId("review_");
  const reference = "withdraw_" + id;

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Invalid withdrawal amount.");
  }

  await getOrCreateWallet(env, userId);

  if (decision === "reject") {
    const results = await env.DB.batch([
      env.DB.prepare(`
        UPDATE withdrawal_requests
        SET status = 'rejected',
            reviewed_at = ?
        WHERE id = ?
          AND user_id = ?
          AND status = 'pending'
          AND EXISTS (
            SELECT 1
            FROM wallets
            WHERE wallets.user_id = withdrawal_requests.user_id
              AND wallets.pending_balance_paisa >=
                  withdrawal_requests.amount_paisa
          )
      `).bind(marker, id, userId),

      env.DB.prepare(`
        UPDATE wallets
        SET available_balance_paisa =
              available_balance_paisa + ?,
            pending_balance_paisa =
              pending_balance_paisa - ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
          AND EXISTS (
            SELECT 1
            FROM withdrawal_requests
            WHERE id = ?
              AND user_id = ?
              AND status = 'rejected'
              AND reviewed_at = ?
          )
      `).bind(
        amount,
        amount,
        userId,
        id,
        userId,
        marker
      )
    ]);

    if (
      !results[0]?.meta?.changes ||
      !results[1]?.meta?.changes
    ) {
      throw new Error("Withdrawal rejection failed.");
    }

    return { status: "rejected" };
  }

  const results = await env.DB.batch([
    env.DB.prepare(`
      UPDATE withdrawal_requests
      SET status = 'approved',
          reviewed_at = ?
      WHERE id = ?
        AND user_id = ?
        AND status = 'pending'
        AND EXISTS (
          SELECT 1
          FROM wallets
          WHERE wallets.user_id = withdrawal_requests.user_id
            AND wallets.pending_balance_paisa >=
                withdrawal_requests.amount_paisa
        )
        AND NOT EXISTS (
          SELECT 1
          FROM wallet_transactions
          WHERE reference_id = ?
        )
    `).bind(
      marker,
      id,
      userId,
      reference
    ),

    env.DB.prepare(`
      UPDATE wallets
      SET pending_balance_paisa =
            pending_balance_paisa - ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
        AND EXISTS (
          SELECT 1
          FROM withdrawal_requests
          WHERE id = ?
            AND user_id = ?
            AND status = 'approved'
            AND reviewed_at = ?
        )
    `).bind(
      amount,
      userId,
      id,
      userId,
      marker
    ),

    env.DB.prepare(`
      INSERT INTO wallet_transactions
        (id, user_id, type, amount_paisa,
         reference_id, description)
      SELECT
        ?,
        ?,
        'withdraw',
        ?,
        ?,
        'Withdrawal approved'
      WHERE EXISTS (
        SELECT 1
        FROM withdrawal_requests
        WHERE id = ?
          AND user_id = ?
          AND status = 'approved'
          AND reviewed_at = ?
      )
      AND NOT EXISTS (
        SELECT 1
        FROM wallet_transactions
        WHERE reference_id = ?
      )
    `).bind(
      randomId("tx_"),
      userId,
      amount,
      reference,
      id,
      userId,
      marker,
      reference
    )
  ]);

  if (
    !results[0]?.meta?.changes ||
    !results[1]?.meta?.changes ||
    !results[2]?.meta?.changes
  ) {
    throw new Error(
      "Withdrawal approval failed."
    );
  }

  return { status: "approved" };
}

/* ADMIN DASHBOARD OVERVIEW */

async function getAdminOverview(env) {
  const firebaseStats = await getFirebaseUserStats(env);

  const lockStats = await env.DB.prepare(`
    SELECT COUNT(*) AS locked_users
    FROM user_locks
    WHERE status IN ('locked', 'blocked')
  `).first();

  const lockedUsers = Number(
    lockStats?.locked_users || 0
  );

  const totals = await env.DB.prepare(`
    SELECT
      COALESCE(SUM(
        CASE WHEN status = 'approved'
        THEN amount_paisa ELSE 0 END
      ), 0) AS approved_deposit_paisa
    FROM deposit_requests
  `).first();

  const withdrawals = await env.DB.prepare(`
    SELECT
      COALESCE(SUM(
        CASE WHEN status = 'approved'
        THEN amount_paisa ELSE 0 END
      ), 0) AS approved_withdraw_paisa,
      SUM(
        CASE WHEN status = 'approved'
        THEN 1 ELSE 0 END
      ) AS approved_withdrawals
    FROM withdrawal_requests
  `).first();

  const balances = await env.DB.prepare(`
    SELECT
      COALESCE(SUM(available_balance_paisa), 0)
        AS players_balance_paisa
    FROM wallets
  `).first();

  const ownerUid = String(env.ADMIN_UIDS || "")
    .split(",")
    .map(x => x.trim())
    .filter(Boolean)[0] || "";

  let ownerBalance = 0;

  if (ownerUid) {
    const ownerWallet = await env.DB.prepare(`
      SELECT available_balance_paisa
      FROM wallets
      WHERE user_id = ?
    `).bind(ownerUid).first();

    ownerBalance = Number(
      ownerWallet?.available_balance_paisa || 0
    );
  }

  const pendingStats = await env.DB.prepare(`
    SELECT
      SUM(
        CASE WHEN status = 'pending'
        THEN 1 ELSE 0 END
      ) AS pending_count,
      SUM(
        CASE WHEN status = 'approved'
        THEN 1 ELSE 0 END
      ) AS approved_count,
      SUM(
        CASE WHEN status = 'rejected'
        THEN 1 ELSE 0 END
      ) AS rejected_count,
      COALESCE(SUM(amount_paisa), 0)
        AS total_volume
    FROM (
      SELECT amount_paisa, status
      FROM deposit_requests
      UNION ALL
      SELECT amount_paisa, status
      FROM withdrawal_requests
    )
  `).first();

  const depositPaisa = Number(
    totals?.approved_deposit_paisa || 0
  );

  const withdrawPaisa = Number(
    withdrawals?.approved_withdraw_paisa || 0
  );

  return {
    success: true,

    counts: {
      total_users: firebaseStats.totalUsers,
      active_users: firebaseStats.activeUsers,
      locked_users: lockedUsers,
      pending: Number(
        pendingStats?.pending_count || 0
      ),
      approved: Number(
        pendingStats?.approved_count || 0
      ),
      rejected: Number(
        pendingStats?.rejected_count || 0
      )
    },

    owner_uid: ownerUid,

    personal_wallet: {
      available_balance_paisa: ownerBalance
    },

    totals: {
      total_deposit_paisa: depositPaisa,
      total_withdraw_paisa: withdrawPaisa,
      net_flow_paisa: depositPaisa - withdrawPaisa,
      total_volume_paisa: Number(
        pendingStats?.total_volume || 0
      )
    },

    withdrawals: {
      approved_withdraw_paisa: withdrawPaisa,
      approved_withdrawals: Number(
        withdrawals?.approved_withdrawals || 0
      )
    },

    balances: {
      players_balance_paisa: Number(
        balances?.players_balance_paisa || 0
      )
    }
  };
}

/* ADMIN USER STATUS */

async function setAdminUserStatus(env, admin, body) {
  const userId = String(
    body.user_id || body.uid || ""
  ).trim();

  const action = String(
    body.action || ""
  ).trim().toLowerCase();

  const reason = String(
    body.reason || ""
  ).trim();

  const deviceId = String(
    body.device_id || ""
  ).trim();

  if (!userId) {
    throw new Error("User UID is required.");
  }

  if (
    userId === admin.sub &&
    ["lock", "block"].includes(action)
  ) {
    throw new Error(
      "নিজের Admin Account Lock/Block করা যাবে না।"
    );
  }

  if (
    ["lock", "block"].includes(action) &&
    !reason
  ) {
    throw new Error(
      "Lock/Block করার কারণ লিখুন।"
    );
  }

  if (
    !["lock", "unlock", "block", "unblock"].includes(action)
  ) {
    throw new Error("Invalid user status action.");
  }

  if (action === "block" && !deviceId) {
    throw new Error(
      "Device ID ছাড়া Device Block করা যাবে না।"
    );
  }

  const now = new Date().toISOString();

  if (action === "lock" || action === "unlock") {
    await updateFirebaseUserStatus(
      env,
      userId,
      action === "lock"
    );

    if (action === "lock") {
      await env.DB.batch([
        env.DB.prepare(`
          INSERT INTO user_locks
            (user_id, device_id, status, reason, updated_at)
          VALUES (?, ?, 'locked', ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            device_id = excluded.device_id,
            status = 'locked',
            reason = excluded.reason,
            updated_at = excluded.updated_at
        `).bind(
          userId,
          deviceId,
          reason,
          now
        ),

        env.DB.prepare(`
          UPDATE wallets
          SET status = 'locked',
              lock_reason = ?,
              locked_at = ?,
              locked_by = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ?
        `).bind(
          reason,
          now,
          admin.sub,
          userId
        )
      ]);
    } else {
      await env.DB.batch([
        env.DB.prepare(`
          UPDATE user_locks
          SET status = 'active',
              reason = '',
              updated_at = ?
          WHERE user_id = ?
            AND status = 'locked'
        `).bind(now, userId),

        env.DB.prepare(`
          UPDATE wallets
          SET status = 'active',
              lock_reason = NULL,
              locked_at = NULL,
              locked_by = NULL,
              updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ?
        `).bind(userId)
      ]);
    }
  }

  if (action === "block") {
    await env.DB.prepare(`
      INSERT INTO blocked_devices
        (device_id, reason, blocked_by, is_active)
      VALUES (?, ?, ?, 1)
      ON CONFLICT(device_id) DO UPDATE SET
        reason = excluded.reason,
        blocked_by = excluded.blocked_by,
        is_active = 1,
        blocked_at = CURRENT_TIMESTAMP
    `).bind(
      deviceId,
      reason,
      admin.sub
    ).run();
  }

  if (action === "unblock") {
    if (!deviceId) {
      throw new Error(
        "Unblock করার জন্য Device ID প্রয়োজন।"
      );
    }

    await env.DB.prepare(`
      UPDATE blocked_devices
      SET is_active = 0
      WHERE device_id = ?
    `).bind(deviceId).run();
  }

  await env.DB.prepare(`
    INSERT INTO wallet_audit_logs
      (id, user_id, device_id, action, reason, actor_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(
    randomId("audit_"),
    userId,
    deviceId,
    action,
    reason,
    admin.sub
  ).run();

  return {
    user_id: userId,
    action,
    status: "success"
  };
}

/* MAIN ROUTER */

async function handleRequest(request, env) {
  const url = new URL(request.url);
  const path =
    url.pathname.replace(/\/+$/, "") || "/";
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

    const submitted = String(
      body.inviteCode || body.code || ""
    ).trim();

    const expected = String(
      env.INVITE_CODE || ""
    ).trim();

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

  /* PUBLIC WALLET SETTINGS */

  if (
    method === "GET" &&
    path === "/wallet/settings"
  ) {
    const settings = await getWalletSettings(env);

    return response(request, env, {
      success: true,
      ...settings
    });
  }

  /* ADMIN ROUTES */

  if (path.startsWith("/admin/")) {
    const admin = await requireAdmin(request, env);

    if (
      method === "GET" &&
      path === "/admin/overview"
    ) {
      const overview = await getAdminOverview(env);

      return response(request, env, overview);
    }

    if (
      method === "GET" &&
      path === "/admin/wallet/settings"
    ) {
      const settings = await getWalletSettings(env);

      return response(request, env, {
        success: true,
        settings
      });
    }

    if (
      method === "POST" &&
      path === "/admin/wallet/settings"
    ) {
      const body = await readBody(request);
      const settings = await setWalletSettings(env, body);

      return response(request, env, {
        success: true,
        settings
      });
    }

    if (
      method === "GET" &&
      path === "/admin/users"
    ) {
      const limit = Number(
        url.searchParams.get("limit") || 150
      );

      const users = await getAdminUsers(env, limit);

      return response(request, env, {
        success: true,
        users
      });
    }

    if (
      method === "POST" &&
      path === "/admin/users/status"
    ) {
      const body = await readBody(request);

      const result = await setAdminUserStatus(
        env,
        admin,
        body
      );

      return response(request, env, {
        success: true,
        ...result
      });
    }

    if (
      method === "GET" &&
      path === "/admin/deposits"
    ) {
      const requests = await listRequests(
        env,
        "deposit"
      );

      return response(request, env, {
        success: true,
        requests
      });
    }

    if (
      method === "GET" &&
      path === "/admin/withdrawals"
    ) {
      const requests = await listRequests(
        env,
        "withdraw"
      );

      return response(request, env, {
        success: true,
        requests
      });
    }

    if (
      method === "GET" &&
      path === "/admin/wallet/requests"
    ) {
      const type = String(
        url.searchParams.get("type") || "all"
      ).toLowerCase();

      const status = String(
        url.searchParams.get("status") || ""
      ).toLowerCase();

      if (
        ![
          "all",
          "deposit",
          "withdraw",
          "withdrawal"
        ].includes(type) ||
        (
          status &&
          ![
            "pending",
            "approved",
            "rejected"
          ].includes(status)
        )
      ) {
        throw new Error("Invalid request filter.");
      }

      const requests = await listRequests(
        env,
        type,
        status
      );

      return response(request, env, {
        success: true,
        requests
      });
    }

    if (
      method === "POST" &&
      path === "/admin/deposit/review"
    ) {
      const body = await readBody(request);
      const result = await reviewDeposit(env, body);

      return response(request, env, {
        success: true,
        ...result
      });
    }

    if (
      method === "POST" &&
      path === "/admin/withdrawal/review"
    ) {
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
      const requestId = decodeURIComponent(
        depositMatch[1]
      );

      const decision = depositMatch[2];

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
      const requestId = decodeURIComponent(
        withdrawMatch[1]
      );

      const decision = withdrawMatch[2];

      const result = await reviewWithdrawal(env, {
        requestId,
        decision
      });

      return response(request, env, {
        success: true,
        ...result
      });
    }

    return response(request, env, {
      success: false,
      error: "Admin route not found."
    }, 404);
  }

  /* USER AUTHENTICATION */

  const user = await authenticate(request, env);
  user.user_id = user.user_id || user.sub;

  /* USER WALLET */

  if (method === "GET" && path === "/wallet") {
    const wallet = await getOrCreateWallet(
      env,
      user.user_id
    );

    const available = Number(
      wallet.available_balance_paisa || 0
    );

    const pending = Number(
      wallet.pending_balance_paisa || 0
    );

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

  if (
    method === "GET" &&
    path === "/wallet/transactions"
  ) {
    const transactions = await listTransactions(
      env,
      user.user_id
    );

    return response(request, env, {
      success: true,
      transactions
    });
  }

  if (
    method === "POST" &&
    path === "/deposit/request"
  ) {
    const body = await readBody(request);
    const result = await createDeposit(
      env,
      user,
      body
    );

    return response(request, env, {
      success: true,
      ...result
    });
  }

  if (
    method === "POST" &&
    path === "/withdraw/request"
  ) {
    const body = await readBody(request);
    const result = await createWithdrawal(
      env,
      user,
      body
    );

    return response(request, env, {
      success: true,
      ...result
    });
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
      const status =
        error instanceof AuthError
          ? error.status
          : typeof error?.status === "number"
            ? error.status
            : 500;

      return response(request, env, {
        success: false,
        error:
          error?.message ||
          "Internal server error."
      }, status);
    }
  }
};
