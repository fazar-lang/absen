import crypto from "crypto";

interface ClaimedRecord {
  email: string;
  passwordHash: string; // format: `${saltHex}:${hashHex}`
  claimedAt: string;
}

interface SuperadminAuthState {
  sessionSecret: Buffer;
  claimed: ClaimedRecord | null;
}

const globalForAuth = globalThis as typeof globalThis & {
  __teknoSuperadminAuth?: SuperadminAuthState;
};

function getState(): SuperadminAuthState {
  if (!globalForAuth.__teknoSuperadminAuth) {
    globalForAuth.__teknoSuperadminAuth = {
      sessionSecret: crypto.randomBytes(32),
      claimed: null,
    };
  }
  return globalForAuth.__teknoSuperadminAuth;
}

function getSessionSecret(): Buffer {
  const envSecret = process.env.SUPERADMIN_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash("sha256").update(envSecret).digest();
  }
  return getState().sessionSecret;
}

function getEnvPin(): string | null {
  const v = process.env.SUPERADMIN_PIN?.trim();
  return v ? v : null;
}

function getEnvEmail(): string | null {
  const v = process.env.SUPERADMIN_EMAIL?.trim().toLowerCase();
  return v ? v : null;
}

export function getSuperadminStatus() {
  const state = getState();
  const envPin = getEnvPin();
  const envEmail = getEnvEmail();

  return {
    configuredViaEnv: Boolean(envPin),
    claimed: Boolean(envPin || state.claimed),
    ownerEmail: envPin ? envEmail : state.claimed?.email ?? null,
    requiresSetup: !envPin && !state.claimed,
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function safeStringEqual(a: string, b: string): boolean {
  const bufA = crypto.createHash("sha256").update(a).digest();
  const bufB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

export function claimSuperadmin(emailInput: string, passwordInput: string): {
  ok: boolean;
  status: number;
  error?: string;
  ownerEmail?: string;
} {
  const state = getState();
  if (getEnvPin()) {
    return {
      ok: false,
      status: 409,
      error: "Superadmin sudah dikonfigurasi melalui environment variable server.",
    };
  }
  if (state.claimed) {
    return {
      ok: false,
      status: 409,
      error: "Akun Superadmin sudah diklaim sebelumnya. Silakan masuk dengan password Anda.",
    };
  }

  const email = emailInput.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return { ok: false, status: 400, error: "Format email Superadmin tidak valid." };
  }
  if (passwordInput.length < 8) {
    return { ok: false, status: 400, error: "Password/PIN Superadmin minimal 8 karakter." };
  }

  // Atomic assignment in single-threaded JS turn
  state.claimed = {
    email,
    passwordHash: hashPassword(passwordInput),
    claimedAt: new Date().toISOString(),
  };

  return { ok: true, status: 201, ownerEmail: email };
}

export function verifySuperadminCredentials(
  emailInput: string | undefined,
  passwordInput: string
): { ok: boolean; ownerEmail: string | null } {
  const envPin = getEnvPin();
  const envEmail = getEnvEmail();
  const state = getState();

  // Configured env passcode always overrides any claimed fallback hash
  if (envPin) {
    const emailOk =
      !envEmail ||
      (typeof emailInput === "string" &&
        safeStringEqual(emailInput.trim().toLowerCase(), envEmail));
    const pinOk = safeStringEqual(passwordInput.trim(), envPin);
    return { ok: emailOk && pinOk, ownerEmail: envEmail };
  }

  if (!state.claimed) {
    return { ok: false, ownerEmail: null };
  }

  const trimmedEmail = typeof emailInput === "string" ? emailInput.trim().toLowerCase() : "";
  if (trimmedEmail && !safeStringEqual(trimmedEmail, state.claimed.email)) {
    return { ok: false, ownerEmail: null };
  }

  const ok = verifyPasswordHash(passwordInput, state.claimed.passwordHash);
  return { ok, ownerEmail: ok ? state.claimed.email : null };
}

interface SessionPayload {
  role: "superadmin";
  email: string | null;
  exp: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

export function createSessionToken(email: string | null): string {
  const payload: SessionPayload = {
    role: "superadmin",
    email,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): SessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  try {
    const sigBuf = Buffer.from(sig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (payload.role !== "superadmin" || typeof payload.exp !== "number") return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function requireSuperadminRequest(request: Request): SessionPayload | null {
  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  return verifySessionToken(token);
}
