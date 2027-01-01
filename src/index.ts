/** OIDC / OAuth 2.0 scopes supported by Sign in with DimeStall. */
export type DimeStallScope = "openid" | "profile" | "email" | "entitlements";

/** Authenticated DimeStall user profile returned with a session. */
export interface DimeStallUser {
  /** Stable DimeStall user ID (`sub` claim). */
  id: string;
  /** Public DimeStall username (`preferred_username` claim). */
  username: string;
  /** User display name (`name` claim). */
  displayName: string;
  /** Optional avatar image URL (`picture` claim). */
  avatarUrl?: string | null;
  /** Verified email address (only present when the `"email"` scope is enabled and granted). */
  email?: string;
}

/** How the signed-in user obtained their active license. */
export type DimeStallOwnershipSource = "purchase" | "free_claim" | "creator";

/** Whether the app listing is free ($0) or paid. */
export type DimeStallPricingType = "free" | "paid";

/** License ownership and entitlement state for a specific DimeStall app. */
export interface DimeStallEntitlement {
  /** `true` if the user owns an active (non-refunded) license, free claim, or is the app creator. */
  licensed: boolean;
  /** DimeStall app URL slug. */
  toolSlug: string;
  /** Granted license tier, or `null` when unlicensed. */
  licenseType: "personal" | "commercial" | "source_included" | null;
  /** Whether access comes from a paid purchase, a $0 free claim, or creator ownership. */
  ownershipSource: DimeStallOwnershipSource | null;
  /** ISO-8601 timestamp of purchase/claim (or creation for creators), or `null`. */
  purchasedAt: string | null;
  /** Optional signed entitlement token returned by `/api/v1/entitlements/check`. */
  entitlementToken?: string | null;
  /** ISO-8601 timestamp when this entitlement snapshot was last verified. */
  checkedAt?: string;
  /** Whether the product is listed as `"free"` ($0) or `"paid"`. */
  pricingType?: DimeStallPricingType;
  /** Listed price in integer cents (`0` for free apps, e.g. `599` for $5.99). */
  priceCents?: number;
  /** ISO-4217 currency code (currently `"USD"`). */
  currency?: string;
  /** Dimestall checkout URL when the app is paid and not yet owned; `null` when licensed or free. */
  purchaseUrl?: string | null;
}

/** Optional behavior flags for {@link DimeStallAuthClient.handleCallback}. */
export interface HandleCallbackOptions {
  /**
   * Opt-in one-shot redirect to Dimestall checkout after saving the session
   * when the signed-in user does not yet own a paid app.
   *
   * STRICT STORE RULE: Keep `false` (default) in Google Play (Android) and
   * Apple App Store (iOS) binaries. Safe for Web, Desktop, Chrome Extensions,
   * and direct (non-store) distributions.
   */
  redirectToPurchaseIfUnlicensed?: boolean;
  /** Custom navigation hook for purchase redirect (e.g. Electron `shell.openExternal` or Tauri `openUrl`). */
  navigateToPurchase?: (url: string) => void | Promise<void>;
}

/** Persisted OAuth 2.0 / OIDC session managed by {@link DimeStallAuthClient}. */
export interface DimeStallSession {
  /** RS256 Bearer access token (typically valid for 1 hour). */
  accessToken: string;
  /** Optional RS256 OIDC ID token. */
  idToken?: string;
  /** Opaque rotating refresh token (`ds_rt_...`, typically valid for 30 days). */
  refreshToken?: string;
  /** Access token expiration timestamp in Unix epoch milliseconds. */
  expiresAt: number;
  /** Space-delimited list of granted OAuth scopes. */
  scope: string;
  /** Authenticated user profile. */
  user: DimeStallUser;
  /** Latest entitlement snapshot for this app. */
  entitlement: DimeStallEntitlement;
  /** Optional post-login route passed to `signIn({ returnTo })`. */
  returnTo?: string;
}

/**
 * Synchronous or asynchronous key-value storage adapter used to persist
 * sessions (`ds_auth_session:<clientId>`) and temporary PKCE state (`ds_auth_pkce:<clientId>`).
 */
export interface TokenStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

/** Configuration options for {@link createDimeStallAuth} and {@link DimeStallAuthClient}. */
export interface DimeStallAuthConfig {
  /** Your app's DimeStall OAuth Client ID (or app URL slug alias). */
  clientId: string;
  /** Registered callback URL (must match your Creator Studio Allowlist). */
  redirectUri: string;
  /** DimeStall origin (default: `"https://dimestall.com"`). */
  issuer?: string;
  /** Optional custom API origin if distinct from `issuer` (defaults to `issuer`). */
  apiBaseUrl?: string;
  /** Requested OIDC scopes (default: `["openid", "profile", "entitlements"]`). `"openid"` is always included. */
  scopes?: DimeStallScope[];
  /** Storage backend (default: `"localStorage"` in browsers, memory fallback in SSR/Node). */
  storage?: "localStorage" | "sessionStorage" | "memory" | TokenStorage;
  /** Optional custom `fetch` implementation (useful for tests or Electron). */
  fetch?: typeof fetch;
}

/** Per-request options for {@link DimeStallAuthClient.signIn}. */
export interface SignInOptions {
  /** Optional app path to recover via `session.returnTo` after `handleCallback()`. */
  returnTo?: string;
  /** Optional per-request scope override (`"openid"` is always prepended). */
  scopes?: DimeStallScope[];
  /** Optional OIDC prompt hint (`"consent"` or `"login"`). */
  prompt?: "consent" | "login";
  /** Set to `false` to return `{ authorizeUrl, state }` without auto-navigating. */
  redirect?: boolean;
  /** Custom navigation hook (e.g. Electron `shell.openExternal` or Tauri opener). */
  navigate?: (url: string) => void | Promise<void>;
}

/** Callback invoked whenever the stored session changes (sign-in, refresh, entitlement update, or sign-out). */
export type AuthStateListener = (session: DimeStallSession | null) => void;

/** Machine-readable outcome code returned by {@link verifyLicenseKey}. */
export type LicenseVerifyReason =
  | "VALID"
  | "INVALID_KEY"
  | "TOOL_MISMATCH"
  | "REVOKED"
  | "MAX_ACTIVATIONS_REACHED"
  | "TOOL_NOT_FOUND"
  | "INVALID_PAYLOAD";

/** Result returned by {@link verifyLicenseKey} and {@link DimeStallAuthClient.verifyLicenseKey}. */
export interface LicenseVerifyResult {
  /** `true` when the license key is active and this device is activated. */
  valid: boolean;
  /** Machine-readable verification status (`"VALID"` or rejection reason). */
  reason: LicenseVerifyReason;
  /** Number of currently activated devices on this license key. */
  activatedDevices: number;
  /** Maximum devices allowed for this app's license configuration (1–10). */
  maxDevices: number;
}

/** Parameters for standalone {@link verifyLicenseKey}. */
export interface VerifyLicenseKeyOptions {
  /** Your app's DimeStall URL slug. */
  toolSlug: string;
  /** The `DS-XXXX` license key entered by the user. */
  licenseKey: string;
  /** Stable per-installation device identifier (counts toward 1–10 device limit). */
  deviceId: string;
  /** DimeStall API origin (default: `"https://dimestall.com"`). */
  apiBaseUrl?: string;
  /** Optional custom `fetch` implementation. */
  fetch?: typeof fetch;
}

/**
 * Verifies a DimeStall Managed License Key (`ds_managed`) and activates the
 * device slot if within the app's configured device limit.
 */
export async function verifyLicenseKey(
  options: VerifyLicenseKeyOptions
): Promise<LicenseVerifyResult> {
  const apiBase = (options.apiBaseUrl || "https://dimestall.com").replace(
    /\/+$/,
    ""
  );
  const fetchImpl = options.fetch ?? ((...args) => globalThis.fetch(...args));

  const res = await fetchImpl(`${apiBase}/api/v1/licenses/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      toolSlug: options.toolSlug.trim().toLowerCase(),
      licenseKey: options.licenseKey.trim(),
      deviceId: options.deviceId.trim(),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<LicenseVerifyResult>;
  if (typeof data.valid !== "boolean") {
    throw new DimeStallAuthError(
      "LICENSE_VERIFY_FAILED",
      `License verification failed (${res.status}).`
    );
  }

  return {
    valid: data.valid,
    reason: (typeof data.reason === "string"
      ? data.reason
      : data.valid
        ? "VALID"
        : "INVALID_KEY") as LicenseVerifyReason,
    activatedDevices:
      typeof data.activatedDevices === "number" ? data.activatedDevices : 0,
    maxDevices: typeof data.maxDevices === "number" ? data.maxDevices : 0,
  };
}

interface StoredPkceState {
  verifier: string;
  state: string;
  nonce: string;
  redirectUri: string;
  returnTo?: string;
  createdAt: number;
}

/**
 * Error thrown by `@dimestall/auth` when an OAuth flow, entitlement check,
 * or license verification request fails. Inspect {@link code} for programmatic handling.
 */
export class DimeStallAuthError extends Error {
  constructor(
    /** Machine-readable SDK or OAuth server error code (e.g. `"INVALID_OAUTH_STATE"`, `"access_denied"`). */
    public readonly code: string,
    message?: string
  ) {
    super(message || code);
    this.name = "DimeStallAuthError";
  }
}

/** Creates an ephemeral in-memory {@link TokenStorage} adapter (ideal for tests and CLIs). */
export function createMemoryStorage(): TokenStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

/**
 * Creates a browser Web Storage adapter (`localStorage` or `sessionStorage`)
 * that safely falls back to in-memory storage during SSR or restricted storage contexts.
 */
export function createBrowserStorage(
  kind: "localStorage" | "sessionStorage"
): TokenStorage {
  const fallback = createMemoryStorage();
  return {
    getItem(key) {
      try {
        if (typeof window === "undefined") return fallback.getItem(key);
        return window[kind].getItem(key);
      } catch {
        return fallback.getItem(key);
      }
    },
    setItem(key, value) {
      try {
        if (typeof window === "undefined") return fallback.setItem(key, value);
        window[kind].setItem(key, value);
      } catch {
        fallback.setItem(key, value);
      }
    },
    removeItem(key) {
      try {
        if (typeof window === "undefined") return fallback.removeItem(key);
        window[kind].removeItem(key);
      } catch {
        fallback.removeItem(key);
      }
    },
  };
}

/**
 * Storage adapter for Chrome / Edge Manifest V3 extensions using `chrome.storage.local`.
 */
export function createChromeStorageAdapter(storageArea: {
  get: (keys: string | string[]) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (keys: string | string[]) => Promise<void>;
}): TokenStorage {
  return {
    async getItem(key) {
      const res = await storageArea.get(key);
      const val = res[key];
      return typeof val === "string" ? val : null;
    },
    async setItem(key, value) {
      await storageArea.set({ [key]: value });
    },
    async removeItem(key) {
      await storageArea.remove(key);
    },
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomBase64Url(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function computePkceChallengeS256(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return bytesToBase64Url(new Uint8Array(digest));
}

function decodeJwtPayloadUnsafe(jwt: string): Record<string, unknown> | null {
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const jsonStr =
      typeof atob === "function"
        ? decodeURIComponent(
            atob(padded)
              .split("")
              .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
              .join("")
          )
        : Buffer.from(padded, "base64").toString("utf-8");
    return JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function resolveStorage(
  opt: DimeStallAuthConfig["storage"]
): TokenStorage {
  if (!opt || opt === "localStorage") return createBrowserStorage("localStorage");
  if (opt === "sessionStorage") return createBrowserStorage("sessionStorage");
  if (opt === "memory") return createMemoryStorage();
  return opt;
}

function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1";
}

/**
 * Returns `true` when `entitlement` explicitly represents a `$0` free product.
 */
export function isEntitlementExplicitlyFree(
  entitlement: DimeStallEntitlement | null | undefined
): boolean {
  if (!entitlement) return false;
  if (entitlement.pricingType === "free") return true;
  if (entitlement.pricingType === undefined && entitlement.priceCents === 0) {
    return true;
  }
  return false;
}

/**
 * Formats a paid entitlement's `priceCents` + `currency` (e.g. `599` + `"USD"` -> `"$5.99"`).
 * Returns `null` for free apps or when pricing metadata is absent.
 */
export function formatEntitlementPrice(
  entitlement: Pick<DimeStallEntitlement, "priceCents" | "currency"> | null | undefined,
  locale?: string
): string | null {
  const cents = entitlement?.priceCents;
  if (typeof cents !== "number" || !Number.isFinite(cents) || cents <= 0) {
    return null;
  }
  const currency = (entitlement?.currency || "USD").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    return null;
  }
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

/**
 * Validates that a candidate purchase/checkout URL is safe to open on the
 * configured Dimestall issuer origin (HTTPS + matching host or subdomain,
 * with no embedded credentials; HTTP allowed strictly for matching localhost dev issuers).
 */
export function isSafeDimestallPurchaseUrl(
  candidateUrl: string | null | undefined,
  issuer: string
): boolean {
  const trimmed = candidateUrl?.trim();
  if (!trimmed) return false;
  let parsed: URL;
  let issuerUrl: URL;
  try {
    parsed = new URL(trimmed);
    issuerUrl = new URL(issuer);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase();
  const issuerHost = issuerUrl.hostname.toLowerCase();
  if (!host || !issuerHost) return false;

  if (parsed.protocol === "https:") {
    return host === issuerHost || host.endsWith(`.${issuerHost}`);
  }
  if (
    parsed.protocol === "http:" &&
    issuerUrl.protocol === "http:" &&
    isLoopbackHost(issuerHost)
  ) {
    return parsed.host.toLowerCase() === issuerUrl.host.toLowerCase();
  }
  return false;
}

interface RawEntitlementPayload {
  active?: boolean;
  licensed?: boolean;
  toolSlug?: string;
  tool_slug?: string;
  licenseType?: DimeStallEntitlement["licenseType"];
  license_type?: DimeStallEntitlement["licenseType"];
  ownershipSource?: DimeStallEntitlement["ownershipSource"];
  ownership_source?: DimeStallEntitlement["ownershipSource"];
  purchasedAt?: string | null;
  purchased_at?: string | null;
  entitlementToken?: string | null;
  checkedAt?: string;
  checked_at?: string;
  pricingType?: DimeStallPricingType;
  pricing_type?: DimeStallPricingType;
  priceCents?: number;
  price_cents?: number;
  currency?: string;
  purchaseUrl?: string | null;
  purchase_url?: string | null;
}

function parseRawEntitlement(
  raw: RawEntitlementPayload | undefined,
  fallbackSlug: string
): DimeStallEntitlement {
  const rawPriceCents =
    typeof raw?.priceCents === "number"
      ? raw.priceCents
      : typeof raw?.price_cents === "number"
        ? raw.price_cents
        : undefined;
  const rawPricingType = raw?.pricingType ?? raw?.pricing_type;
  const rawPurchaseUrl =
    raw?.purchaseUrl !== undefined ? raw.purchaseUrl : raw?.purchase_url;

  return {
    licensed: Boolean(raw?.active ?? raw?.licensed),
    toolSlug: raw?.toolSlug || raw?.tool_slug || fallbackSlug,
    licenseType: raw?.licenseType ?? raw?.license_type ?? null,
    ownershipSource: raw?.ownershipSource ?? raw?.ownership_source ?? null,
    purchasedAt: raw?.purchasedAt ?? raw?.purchased_at ?? null,
    ...(raw?.entitlementToken !== undefined
      ? { entitlementToken: raw.entitlementToken }
      : {}),
    checkedAt: raw?.checkedAt || raw?.checked_at || new Date().toISOString(),
    ...(rawPricingType === "free" || rawPricingType === "paid"
      ? { pricingType: rawPricingType }
      : {}),
    ...(typeof rawPriceCents === "number" && Number.isFinite(rawPriceCents)
      ? { priceCents: rawPriceCents }
      : {}),
    ...(typeof raw?.currency === "string" && raw.currency.trim()
      ? { currency: raw.currency.trim().toUpperCase() }
      : {}),
    ...(rawPurchaseUrl !== undefined
      ? {
          purchaseUrl:
            typeof rawPurchaseUrl === "string" && rawPurchaseUrl.trim()
              ? rawPurchaseUrl.trim()
              : null,
        }
      : {}),
  };
}

/**
 * Client for **Sign in with DimeStall** (OAuth 2.0 PKCE `S256` + OIDC + live entitlements)
 * and DimeStall Managed License Key verification.
 *
 * Instantiate via {@link createDimeStallAuth}.
 */
export class DimeStallAuthClient {
  /** Normalized (trimmed, lowercase) DimeStall OAuth Client ID or app slug. */
  readonly clientId: string;
  /** Registered OAuth redirect URI. */
  readonly redirectUri: string;
  /** DimeStall OIDC issuer origin (without trailing slash). */
  readonly issuer: string;
  /** DimeStall API origin (without trailing slash). */
  readonly apiBaseUrl: string;
  /** Effective OIDC scopes (always includes `"openid"`). */
  readonly scopes: DimeStallScope[];

  private readonly storage: TokenStorage;
  private readonly fetchImpl: typeof fetch;
  private readonly sessionKey: string;
  private readonly pkceKey: string;
  private cachedSession: DimeStallSession | null = null;
  private sessionLoaded = false;
  private inFlightRefresh: Promise<DimeStallSession | null> | null = null;
  private listeners = new Set<AuthStateListener>();

  constructor(config: DimeStallAuthConfig) {
    this.clientId = config.clientId.trim().toLowerCase();
    this.redirectUri = config.redirectUri.trim();
    this.issuer = (config.issuer || "https://dimestall.com").replace(
      /\/+$/,
      ""
    );
    this.apiBaseUrl = (config.apiBaseUrl || this.issuer).replace(/\/+$/, "");
    this.scopes = config.scopes?.length
      ? Array.from(new Set<DimeStallScope>(["openid", ...config.scopes]))
      : ["openid", "profile", "entitlements"];
    this.storage = resolveStorage(config.storage);
    this.fetchImpl = config.fetch ?? ((...args) => globalThis.fetch(...args));
    this.sessionKey = `ds_auth_session:${this.clientId}`;
    this.pkceKey = `ds_auth_pkce:${this.clientId}`;
  }

  /**
   * Subscribes to session state changes (sign-in, token refresh, entitlement sync, and sign-out).
   * @returns An unsubscribe function.
   */
  onAuthStateChange(listener: AuthStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(session: DimeStallSession | null): void {
    for (const fn of this.listeners) {
      try {
        fn(session);
      } catch {
        // Isolate subscriber exceptions
      }
    }
  }

  private async saveSession(session: DimeStallSession | null): Promise<void> {
    this.cachedSession = session;
    this.sessionLoaded = true;
    if (session) {
      await this.storage.setItem(this.sessionKey, JSON.stringify(session));
    } else {
      await this.storage.removeItem(this.sessionKey);
    }
    this.emit(session);
  }

  /** Returns the persisted session from cache or storage, or `null` if signed out. */
  async getSession(): Promise<DimeStallSession | null> {
    if (this.sessionLoaded) return this.cachedSession;
    const raw = await this.storage.getItem(this.sessionKey);
    this.sessionLoaded = true;
    if (!raw) {
      this.cachedSession = null;
      return null;
    }
    try {
      this.cachedSession = JSON.parse(raw) as DimeStallSession;
      return this.cachedSession;
    } catch {
      this.cachedSession = null;
      await this.storage.removeItem(this.sessionKey);
      return null;
    }
  }

  /**
   * Starts the OAuth 2.0 PKCE `S256` authorization flow, stores PKCE/state/nonce,
   * and navigates to DimeStall unless `options.redirect === false`.
   */
  async signIn(
    options: SignInOptions = {}
  ): Promise<{ authorizeUrl: string; state: string }> {
    const verifier = randomBase64Url(32);
    const challenge = await computePkceChallengeS256(verifier);
    const state = randomBase64Url(16);
    const nonce = randomBase64Url(16);

    const pkceRecord: StoredPkceState = {
      verifier,
      state,
      nonce,
      redirectUri: this.redirectUri,
      returnTo: options.returnTo,
      createdAt: Date.now(),
    };
    await this.storage.setItem(this.pkceKey, JSON.stringify(pkceRecord));

    const effectiveScopes = options.scopes?.length
      ? Array.from(new Set<DimeStallScope>(["openid", ...options.scopes]))
      : this.scopes;

    const qs = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      response_type: "code",
      code_challenge: challenge,
      code_challenge_method: "S256",
      scope: effectiveScopes.join(" "),
      state,
      nonce,
    });
    if (options.prompt) {
      qs.set("prompt", options.prompt);
    }

    const authorizeUrl = `${this.issuer}/oauth/authorize?${qs.toString()}`;

    if (options.redirect !== false) {
      if (options.navigate) {
        await options.navigate(authorizeUrl);
      } else if (typeof window !== "undefined") {
        window.location.assign(authorizeUrl);
      }
    }

    return { authorizeUrl, state };
  }

  /**
   * Completes the OAuth 2.0 callback by validating CSRF `state`, exchanging `?code=`
   * with the stored PKCE verifier, verifying the OIDC `nonce`, and persisting the session.
   *
   * When `options.redirectToPurchaseIfUnlicensed` is `true` (opt-in, non-Store apps only)
   * and the user does not own a paid product, navigates once to the validated Dimestall
   * checkout URL **after** persisting the session so returning without buying keeps the
   * user signed in without a redirect loop.
   *
   * @param callbackUrl Full callback URL (defaults to `window.location.href` in browsers).
   * @param options Optional post-callback behavior (e.g. one-shot purchase redirect for non-Store apps).
   * @throws {DimeStallAuthError} When the callback is missing parameters, fails state/nonce validation, or token exchange fails.
   */
  async handleCallback(
    callbackUrl?: string,
    options?: HandleCallbackOptions
  ): Promise<DimeStallSession> {
    const targetUrl =
      callbackUrl ??
      (typeof window !== "undefined" ? window.location.href : "");
    if (!targetUrl) {
      throw new DimeStallAuthError(
        "MISSING_CALLBACK_URL",
        "Callback URL is required outside a browser context."
      );
    }

    const parsedUrl = new URL(targetUrl);
    const oauthError = parsedUrl.searchParams.get("error");
    if (oauthError) {
      await this.storage.removeItem(this.pkceKey);
      throw new DimeStallAuthError(oauthError);
    }

    const code = parsedUrl.searchParams.get("code");
    const returnedState = parsedUrl.searchParams.get("state");
    if (!code) {
      throw new DimeStallAuthError(
        "MISSING_CODE",
        "Authorization callback is missing the ?code parameter."
      );
    }

    const rawPkce = await this.storage.getItem(this.pkceKey);
    if (!rawPkce) {
      throw new DimeStallAuthError(
        "INVALID_OAUTH_STATE",
        "No active PKCE authorization state found."
      );
    }

    let pkce: StoredPkceState;
    try {
      pkce = JSON.parse(rawPkce) as StoredPkceState;
    } catch {
      await this.storage.removeItem(this.pkceKey);
      throw new DimeStallAuthError("INVALID_OAUTH_STATE");
    }

    if (pkce.state && returnedState !== pkce.state) {
      await this.storage.removeItem(this.pkceKey);
      throw new DimeStallAuthError(
        "INVALID_OAUTH_STATE",
        "OAuth state mismatch."
      );
    }

    const res = await this.fetchImpl(`${this.apiBaseUrl}/api/v1/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "authorization_code",
        code,
        client_id: this.clientId,
        redirect_uri: pkce.redirectUri,
        code_verifier: pkce.verifier,
      }),
    });

    await this.storage.removeItem(this.pkceKey);

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      access_token?: string;
      id_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      user?: DimeStallUser;
      entitlement?: RawEntitlementPayload;
    };

    if (!res.ok || !data.access_token || !data.user) {
      throw new DimeStallAuthError(
        data.error || "TOKEN_EXCHANGE_FAILED",
        `Token exchange failed (${res.status}).`
      );
    }

    if (data.id_token && pkce.nonce) {
      const idClaims = decodeJwtPayloadUnsafe(data.id_token);
      if (idClaims && idClaims.nonce !== pkce.nonce) {
        throw new DimeStallAuthError(
          "INVALID_NONCE",
          "OIDC ID token nonce mismatch."
        );
      }
    }

    const session: DimeStallSession = {
      accessToken: data.access_token,
      idToken: data.id_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
      scope: data.scope ?? this.scopes.join(" "),
      user: data.user,
      entitlement: parseRawEntitlement(data.entitlement, this.clientId),
      returnTo: pkce.returnTo,
    };

    await this.saveSession(session);

    if (options?.redirectToPurchaseIfUnlicensed) {
      const purchaseUrl = this.resolvePurchaseUrl(session.entitlement);
      if (purchaseUrl) {
        if (options.navigateToPurchase) {
          await options.navigateToPurchase(purchaseUrl);
        } else if (typeof window !== "undefined") {
          window.location.assign(purchaseUrl);
        }
      }
    }

    return session;
  }

  /**
   * Returns a validated Dimestall checkout URL for an unlicensed paid entitlement,
   * or `null` when the user is already licensed or the product is explicitly free.
   *
   * STRICT STORE RULE: Do NOT call or render purchase redirects/buttons inside
   * native Google Play (Android) or Apple App Store (iOS) binaries.
   */
  resolvePurchaseUrl(
    entitlement?: DimeStallEntitlement | null
  ): string | null {
    const ent = entitlement ?? this.cachedSession?.entitlement ?? null;
    if (!ent || ent.licensed || isEntitlementExplicitlyFree(ent)) {
      return null;
    }
    if (
      ent.purchaseUrl &&
      isSafeDimestallPurchaseUrl(ent.purchaseUrl, this.issuer)
    ) {
      return ent.purchaseUrl.trim();
    }
    const slug = (ent.toolSlug || this.clientId).trim();
    if (!slug) return null;
    return `${this.issuer}/checkout/${encodeURIComponent(slug)}`;
  }

  /**
   * Rotates the stored refresh token via `/api/v1/oauth/token` and updates the session.
   * Concurrent calls are deduplicated into a single in-flight request.
   * Clears the stored session and returns `null` if the refresh fails.
   */
  async refreshSession(): Promise<DimeStallSession | null> {
    if (this.inFlightRefresh) return this.inFlightRefresh;

    const run = async (): Promise<DimeStallSession | null> => {
      const current = await this.getSession();
      if (!current?.refreshToken) {
        return null;
      }

      const res = await this.fetchImpl(`${this.apiBaseUrl}/api/v1/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grant_type: "refresh_token",
          refresh_token: current.refreshToken,
          client_id: this.clientId,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        access_token?: string;
        id_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
        user?: DimeStallUser;
        entitlement?: RawEntitlementPayload;
      };

      if (!res.ok || !data.access_token) {
        await this.saveSession(null);
        return null;
      }

      const updated: DimeStallSession = {
        accessToken: data.access_token,
        idToken: data.id_token ?? current.idToken,
        refreshToken: data.refresh_token ?? current.refreshToken,
        expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
        scope: data.scope ?? current.scope,
        user: data.user ?? current.user,
        entitlement: parseRawEntitlement(data.entitlement, this.clientId),
      };

      await this.saveSession(updated);
      return updated;
    };

    this.inFlightRefresh = run().finally(() => {
      this.inFlightRefresh = null;
    });
    return this.inFlightRefresh;
  }

  /**
   * Returns a valid access token, automatically refreshing when within 60 seconds
   * of expiration (with single-flight deduplication). Returns `null` if signed out.
   */
  async getAccessToken(): Promise<string | null> {
    const current = await this.getSession();
    if (!current) return null;

    // Auto-refresh when within 60s of expiry
    if (Date.now() >= current.expiresAt - 60_000) {
      const refreshed = await this.refreshSession();
      return refreshed?.accessToken ?? null;
    }

    return current.accessToken;
  }

  /**
   * Verifies the signed-in user's license entitlement for this app.
   *
   * Queries `/api/v1/entitlements/check` live by default (reflecting instant 48-hour refunds).
   * Pass `{ forceRefresh: false }` to use the cached session entitlement when the access token
   * has more than 60 seconds remaining.
   *
   * @throws {DimeStallAuthError} With code `"ENTITLEMENT_CHECK_FAILED"` on non-401 HTTP failures.
   */
  async getEntitlement(options?: {
    forceRefresh?: boolean;
  }): Promise<{
    authenticated: boolean;
    licensed: boolean;
    user: DimeStallUser | null;
    entitlement: DimeStallEntitlement | null;
  }> {
    let session = await this.getSession();
    if (!session) {
      return {
        authenticated: false,
        licensed: false,
        user: null,
        entitlement: null,
      };
    }

    if (options?.forceRefresh === false && Date.now() < session.expiresAt - 60_000) {
      return {
        authenticated: true,
        licensed: session.entitlement.licensed,
        user: session.user,
        entitlement: session.entitlement,
      };
    }

    const token = await this.getAccessToken();
    if (!token) {
      return {
        authenticated: false,
        licensed: false,
        user: null,
        entitlement: null,
      };
    }

    const res = await this.fetchImpl(
      `${this.apiBaseUrl}/api/v1/entitlements/check`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (res.status === 401) {
      // Token may have been revoked (e.g. refund or user disconnect) — attempt single refresh
      const refreshed = await this.refreshSession();
      if (!refreshed) {
        return {
          authenticated: false,
          licensed: false,
          user: null,
          entitlement: null,
        };
      }
      session = refreshed;
      return {
        authenticated: true,
        licensed: refreshed.entitlement.licensed,
        user: refreshed.user,
        entitlement: refreshed.entitlement,
      };
    }

    const data = (await res.json().catch(() => ({}))) as RawEntitlementPayload;

    if (!res.ok) {
      throw new DimeStallAuthError(
        "ENTITLEMENT_CHECK_FAILED",
        `Entitlement check failed (${res.status}).`
      );
    }

    const freshEntitlement: DimeStallEntitlement = {
      ...parseRawEntitlement(data, this.clientId),
      entitlementToken: data.entitlementToken ?? null,
    };

    const latest = (await this.getSession()) ?? session;
    const updated: DimeStallSession = {
      ...latest,
      entitlement: freshEntitlement,
    };
    await this.saveSession(updated);

    return {
      authenticated: true,
      licensed: freshEntitlement.licensed,
      user: updated.user,
      entitlement: freshEntitlement,
    };
  }

  /**
   * Verifies a DimeStall Managed License Key (`ds_managed`) using this client's
   * `clientId`, `apiBaseUrl`, and `fetch` implementation.
   */
  async verifyLicenseKey(params: {
    licenseKey: string;
    deviceId: string;
    toolSlug?: string;
  }): Promise<LicenseVerifyResult> {
    return verifyLicenseKey({
      toolSlug: params.toolSlug || this.clientId,
      licenseKey: params.licenseKey,
      deviceId: params.deviceId,
      apiBaseUrl: this.apiBaseUrl,
      fetch: this.fetchImpl,
    });
  }

  /**
   * Revokes active refresh and access tokens on DimeStall (best-effort),
   * removes temporary PKCE state, clears the stored session, and notifies listeners.
   */
  async signOut(): Promise<void> {
    const current = await this.getSession();
    const tokensToRevoke = [current?.refreshToken, current?.accessToken].filter(
      (t): t is string => Boolean(t)
    );

    await Promise.allSettled(
      tokensToRevoke.map((token) =>
        this.fetchImpl(`${this.apiBaseUrl}/api/v1/oauth/revoke`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, client_id: this.clientId }),
        })
      )
    );

    await this.storage.removeItem(this.pkceKey);
    await this.saveSession(null);
  }
}

/** Creates a configured {@link DimeStallAuthClient} instance. */
export function createDimeStallAuth(
  config: DimeStallAuthConfig
): DimeStallAuthClient {
  return new DimeStallAuthClient(config);
}

// Canonical single-word "Dimestall" exports (non-breaking aliases alongside DimeStall* exports)
export type DimestallScope = DimeStallScope;
export type DimestallUser = DimeStallUser;
export type DimestallOwnershipSource = DimeStallOwnershipSource;
export type DimestallPricingType = DimeStallPricingType;
export type DimestallEntitlement = DimeStallEntitlement;
export type DimestallSession = DimeStallSession;
export type DimestallAuthConfig = DimeStallAuthConfig;
export const DimestallAuthError = DimeStallAuthError;
export const DimestallAuthClient = DimeStallAuthClient;
export const createDimestallAuth = createDimeStallAuth;
