# @dimestall/auth

[![npm version](https://img.shields.io/npm/v/%40dimestall%2Fauth?color=1c1917)](https://www.npmjs.com/package/@dimestall/auth)
[![license](https://img.shields.io/npm/l/%40dimestall%2Fauth)](https://www.npmjs.com/package/@dimestall/auth)
[![zero dependencies](https://img.shields.io/badge/dependencies-0-16a34a)](https://www.npmjs.com/package/@dimestall/auth)
[![TypeScript](https://img.shields.io/badge/TypeScript-ready-3178c6)](https://www.npmjs.com/package/@dimestall/auth)

Zero-dependency client SDK for **Sign in with [Dimestall](https://dimestall.com)** (OAuth 2.0 PKCE `S256` + OpenID Connect + Live Entitlement Sync) and **Dimestall Managed License Keys** (`ds_managed`).

Works in **Browsers**, **React 18/19 & Next.js (App Router)**, **Electron**, **Tauri**, **Chrome / Edge Manifest V3 extensions**, and **Node.js 18+**.

> **Optional by design:** [Dimestall](https://dimestall.com) uses standard OIDC + REST APIs (`https://dimestall.com/.well-known/openid-configuration`). Use `@dimestall/auth` for a zero-dependency JS/TS integration, or call the standard HTTP endpoints from any language (Kotlin, Swift, Flutter, Python, Rust, Go, etc.). Full developer documentation lives at **[dimestall.com/docs](https://dimestall.com/docs)**.
>
> **Want AI-assisted setup?** Connect our optional, local, read-only MCP server (`npx -y @dimestall/mcp`) in Cursor, Claude Code, VS Code, Windsurf, or Antigravity to inspect your stack, generate tailored code for your review, and audit your config automatically — or follow the manual guide below. See **[dimestall.com/docs#setup-mode](https://dimestall.com/docs#setup-mode)**.
>
> **Building a Node.js backend?** Pair this package with [`@dimestall/server`](https://www.npmjs.com/package/@dimestall/server) for offline RS256 JWKS token verification, HMAC-signed purchase/refund webhooks, dynamic key fulfillment, and Creator Key Pool CI/CD.

---

## Table of Contents

- [Prerequisites (Creator Studio Setup)](#prerequisites-creator-console-setup)
- [Installation & Entry Points](#installation--entry-points)
- [Quickstart Guides](#quickstart-guides)
  - [Browser / SPA (Vanilla JS / TypeScript / Vite)](#browser--spa-vanilla-js--typescript--vite)
  - [React & Next.js (App Router)](#react--nextjs-app-router)
  - [Chrome / Edge Manifest V3 Extension](#chrome--edge-manifest-v3-extension)
  - [Desktop Apps (Electron / Tauri)](#desktop-apps-electron--tauri)
  - [Managed License Keys (`ds_managed`)](#managed-license-keys-ds_managed)
- [API Reference](#api-reference)
  - [`createDimeStallAuth(config)` & `DimeStallAuthConfig`](#createdimestallauthconfig--dimestallauthconfig)
  - [`DimeStallAuthClient`](#dimestallauthclient)
  - [Standalone Functions & Storage Adapters](#standalone-functions--storage-adapters)
  - [React Integration (`@dimestall/auth/react`)](#react-integration-dimestallauthreact)
  - [TypeScript Types](#typescript-types)
- [Error Handling (`DimeStallAuthError`)](#error-handling-dimestallautherror)
- [Security, Token Lifecycle & 48-Hour Refunds](#security-token-lifecycle--48-hour-refunds)
- [Pairing with `@dimestall/server` & OIDC Discovery](#pairing-with-dimestallserver--oidc-discovery)
- [Troubleshooting & FAQ](#troubleshooting--faq)
- [License](#license)

---

## Prerequisites (Creator Studio Setup)

Before using **Sign in with Dimestall (OIDC)**:

1. Open **Creator Studio → My Apps → Your App → Auth & Webhooks** (`https://dimestall.com/studio/apps/<your-slug>/auth`).
2. Enable **OIDC / OAuth 2.0 Sign-In**.
3. Copy your **Client ID** (either your app's immutable OAuth Client ID or your app URL slug, which is accepted as a backwards-compatible alias).
4. Add your exact **Allowed Redirect URIs** (one per line):
   - Web apps: `https://myapp.com/auth/callback` (and `http://localhost:3000/auth/callback` for local development)
   - Chrome / Edge extensions: the exact URL returned by `chrome.identity.getRedirectURL("dimestall")`
   - Desktop / Native apps: a custom URI scheme (e.g. `myapp://oauth-callback`) or an RFC 8252 loopback URL (`http://127.0.0.1/callback` without a port allows any ephemeral loopback port on the same host and path; specifying a port enforces an exact match)
5. *(Optional)* Enable the **`email` scope** toggle if your app requests `"email"` in `scopes`. By default, `["openid", "profile", "entitlements"]` are enabled.

> **Creator Self-Testing Tip:** While developing or in `draft` status, signing in with your own Creator account automatically grants `entitlement.licensed === true` with `ownershipSource: "creator"`, so you can verify your full login & unlock flow end-to-end before submitting your app for review.

---

## Installation & Entry Points

```bash
npm install @dimestall/auth
```

```bash
# pnpm
pnpm add @dimestall/auth

# yarn
yarn add @dimestall/auth

# bun
bun add @dimestall/auth
```

### Requirements

- **Runtime:** Modern browser (Web Crypto API + `fetch`) or **Node.js `>=18.0.0`**
- **Runtime dependencies:** **0**
- **Optional peer dependency:** `react >=18.0.0` (only needed if you import `@dimestall/auth/react`)
- **Module formats:** Dual **ESM** and **CJS** with bundled TypeScript `.d.ts` / `.d.cts` declarations

### Package Entry Points

| Entry Point | Exports |
| :--- | :--- |
| `@dimestall/auth` | `createDimeStallAuth`, `DimeStallAuthClient`, `verifyLicenseKey`, `DimeStallAuthError`, `createMemoryStorage`, `createBrowserStorage`, `createChromeStorageAdapter`, and all TypeScript types |
| `@dimestall/auth/react` | `DimeStallProvider`, `useDimeStall`, `SignInWithDimeStallButton`, and `DimeStallReactState` (marked `"use client"`) |

---

## Quickstart Guides

### Browser / SPA (Vanilla JS / TypeScript / Vite)

```ts
import { createDimeStallAuth, DimeStallAuthError } from "@dimestall/auth";

export const dsAuth = createDimeStallAuth({
  clientId: "your-app-slug",
  redirectUri: "https://myapp.com/auth/callback",
  // issuer defaults to "https://dimestall.com"
});

// 1. Trigger Sign in with Dimestall (PKCE S256 + CSRF state + OIDC nonce)
async function login() {
  await dsAuth.signIn({ returnTo: "/dashboard" });
}

// 2. On your /auth/callback route: exchange ?code= and persist the session
async function onCallbackPage() {
  try {
    const session = await dsAuth.handleCallback();

    // Optional: remove ?code=...&state=... from the browser address bar
    window.history.replaceState({}, "", session.returnTo || "/");

    console.log("Signed in as:", session.user.username);
    console.log("Licensed:", session.entitlement.licensed);
  } catch (err) {
    if (err instanceof DimeStallAuthError) {
      console.error("OAuth error:", err.code, err.message);
    }
  }
}

// 3. Re-verify live ownership anytime (reflects instant 48-hour refunds)
async function checkLicense() {
  const { authenticated, licensed, entitlement } = await dsAuth.getEntitlement({
    forceRefresh: true,
  });
  return authenticated && licensed && entitlement?.ownershipSource !== null;
}

// 4. Get a fresh access token (auto-refreshes within 60s of expiry)
async function callMyBackend() {
  const token = await dsAuth.getAccessToken();
  if (!token) return;
  await fetch("https://api.myapp.com/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

// 5. Subscribe to sign-in / refresh / sign-out transitions
const unsubscribe = dsAuth.onAuthStateChange((session) => {
  console.log("Session updated:", session ? session.user.username : "signed out");
});

// 6. Sign out & revoke access + refresh tokens on Dimestall
await dsAuth.signOut();
unsubscribe();
```

---

### React & Next.js (App Router)

Create a single shared client instance in a client module (e.g. `lib/ds-auth.ts`):

```ts
"use client";

import { createDimeStallAuth } from "@dimestall/auth";

export const dsClient = createDimeStallAuth({
  clientId: "your-app-slug",
  redirectUri:
    typeof window !== "undefined"
      ? `${window.location.origin}/auth/callback`
      : "https://myapp.com/auth/callback",
});
```

Wrap your app in `<DimeStallProvider>` and read auth/license state anywhere with `useDimeStall()`:

```tsx
"use client";

import {
  DimeStallProvider,
  SignInWithDimeStallButton,
  useDimeStall,
} from "@dimestall/auth/react";
import { dsClient } from "@/lib/ds-auth";

function ProGate() {
  const { loading, user, isLicensed, error, refreshEntitlement, signOut } =
    useDimeStall();

  if (loading) return <p>Checking license...</p>;
  if (!user) return <SignInWithDimeStallButton returnTo="/dashboard" />;

  if (!isLicensed) {
    return (
      <div>
        <p>Signed in as @{user.username}, but no active license was found.</p>
        <p>Purchase this app on Dimestall to unlock Pro features.</p>
        <button onClick={refreshEntitlement}>Re-check license</button>
        <button onClick={signOut}>Sign out</button>
      </div>
    );
  }

  return (
    <div>
      <p>Welcome back, {user.displayName}!</p>
      {error && <p role="alert">{error}</p>}
      <button onClick={refreshEntitlement}>Refresh license</button>
      <button onClick={signOut}>Sign out</button>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <DimeStallProvider client={dsClient} autoHandleCallback>
      <ProGate />
      {children}
    </DimeStallProvider>
  );
}
```

#### Dedicated `/auth/callback` Route Pattern (Recommended for Next.js)

If you prefer an explicit callback page that redirects users to `session.returnTo` (and avoids double-execution in React Strict Mode):

```tsx
// app/auth/callback/page.tsx
"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useDimeStall } from "@dimestall/auth/react";

export default function AuthCallbackPage() {
  const router = useRouter();
  const { handleCallback, error } = useDimeStall();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    handleCallback()
      .then((session) => router.replace(session.returnTo || "/dashboard"))
      .catch(() => {
        /* error state is exposed via useDimeStall().error */
      });
  }, [handleCallback, router]);

  if (error) return <p role="alert">Sign-in failed: {error}</p>;
  return <p>Completing sign-in...</p>;
}
```

---

### Chrome / Edge Manifest V3 Extension

1. In `manifest.json`, request `"identity"` and `"storage"` permissions:
   ```json
   {
     "permissions": ["identity", "storage"]
   }
   ```
2. Register the exact value of `chrome.identity.getRedirectURL("dimestall")` in **Creator Studio → Auth & Webhooks**.
3. Use `createChromeStorageAdapter(chrome.storage.local)` with `signIn({ redirect: false })`:

```ts
import {
  createDimeStallAuth,
  createChromeStorageAdapter,
} from "@dimestall/auth";

const redirectUri = chrome.identity.getRedirectURL("dimestall");

export const ds = createDimeStallAuth({
  clientId: "your-app-slug",
  redirectUri,
  storage: createChromeStorageAdapter(chrome.storage.local),
});

export async function signInExtension() {
  const { authorizeUrl } = await ds.signIn({ redirect: false });
  const callbackUrl = await chrome.identity.launchWebAuthFlow({
    url: authorizeUrl,
    interactive: true,
  });

  if (!callbackUrl) throw new Error("Sign-in window closed.");
  const session = await ds.handleCallback(callbackUrl);
  return session.entitlement.licensed;
}
```

---

### Desktop Apps (Electron / Tauri)

Use the user's **system browser** (never an embedded WebView) via `navigate`, and store tokens in an OS-backed secure `TokenStorage` adapter:

```ts
import { shell } from "electron"; // or `@tauri-apps/plugin-opener`
import { createDimeStallAuth, type TokenStorage } from "@dimestall/auth";

const secureStorage: TokenStorage = {
  getItem: (key) => myKeychain.get(key),
  setItem: (key, value) => myKeychain.set(key, value),
  removeItem: (key) => myKeychain.delete(key),
};

// Register "http://127.0.0.1/callback" (portless RFC 8252 loopback)
// or "myapp://oauth-callback" in Creator Studio -> Auth & Webhooks.
const ds = createDimeStallAuth({
  clientId: "your-app-slug",
  redirectUri: "http://127.0.0.1:45800/callback",
  storage: secureStorage,
});

// 1. Open system browser
await ds.signIn({
  navigate: (url) => shell.openExternal(url),
});

// 2. When your local loopback server or deep-link handler receives the callback URL:
const session = await ds.handleCallback(receivedCallbackUrl);
console.log("Unlocked:", session.entitlement.licensed);
```

---

### Managed License Keys (`ds_managed`)

For **desktop apps, CLIs, plugins, web tools, and browser extensions** using Dimestall Managed `DS-XXXX-XXXX-XXXX-XXXX` license keys (1–10 device activations per key):

```ts
import { verifyLicenseKey } from "@dimestall/auth";

const result = await verifyLicenseKey({
  toolSlug: "your-app-slug",
  licenseKey: "DS-ABCD-1234-EFGH-5678",
  deviceId: "macbook-pro-uuid", // Stable per-installation identifier
});

if (result.valid) {
  console.log(
    `License active (${result.activatedDevices}/${result.maxDevices} devices)`
  );
} else {
  switch (result.reason) {
    case "REVOKED":
      console.error("This license key was refunded or revoked.");
      break;
    case "MAX_ACTIVATIONS_REACHED":
      console.error(
        `Device limit reached (${result.activatedDevices}/${result.maxDevices}). Deactivate an old device in your Dimestall Library.`
      );
      break;
    case "TOOL_MISMATCH":
      console.error("This key belongs to a different app.");
      break;
    default:
      console.error("License rejected:", result.reason);
  }
}
```

> **Mobile App Store Compliance:** Native Android (Google Play) and iOS (Apple App Store) binaries must **never** include manual license-key fields or external checkout links. Mobile store builds must use **Sign in with Dimestall (OIDC)** via standard OIDC (`net.openid:appauth`, `ASWebAuthenticationSession`, or `flutter_appauth`). Managed License Keys (`verifyLicenseKey`) apply strictly to desktop, CLI, plugin, web, and browser extension apps.
>
> **Rate Limit:** `POST /api/v1/licenses/verify` is rate-limited to **60 requests/minute** per IP. Cache verification results locally and re-verify on app launch or periodic intervals rather than on every UI click.

---

## API Reference

### `createDimeStallAuth(config)` & `DimeStallAuthConfig`

Creates and returns a configured `DimeStallAuthClient` instance.

```ts
const ds = createDimeStallAuth(config: DimeStallAuthConfig): DimeStallAuthClient;
```

| Option | Type | Required | Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `clientId` | `string` | Yes | — | Your app's Dimestall OAuth Client ID (or app URL slug alias). Automatically trimmed and lowercased. |
| `redirectUri` | `string` | Yes | — | Exact callback URL registered in **Creator Studio → Auth & Webhooks**. |
| `issuer` | `string` | No | `"https://dimestall.com"` | Dimestall OIDC issuer origin (trailing slashes stripped). |
| `apiBaseUrl` | `string` | No | Same as `issuer` | Optional custom API origin if distinct from `issuer` (useful in local dev setups where web and API run on separate ports). |
| `scopes` | `DimeStallScope[]` | No | `["openid", "profile", "entitlements"]` | Requested OIDC scopes. `"openid"` is always prepended automatically. Add `"email"` only if enabled in Creator Studio. |
| `storage` | `"localStorage" \| "sessionStorage" \| "memory" \| TokenStorage` | No | `"localStorage"` | Token & PKCE persistence backend. Browser storage adapters automatically fall back to in-memory storage during SSR or in Node.js. |
| `fetch` | `typeof fetch` | No | `globalThis.fetch` | Custom `fetch` implementation for unit tests, proxies, or custom Electron/Node environments. |

---

### `DimeStallAuthClient`

#### Readonly Properties

- `client.clientId: string` — Normalized (trimmed, lowercase) client ID.
- `client.redirectUri: string` — Normalized redirect URI.
- `client.issuer: string` — Normalized issuer origin.
- `client.apiBaseUrl: string` — Normalized API origin.
- `client.scopes: DimeStallScope[]` — Effective scopes (always includes `"openid"`).

#### `client.signIn(options?: SignInOptions)`

Generates a cryptographically random PKCE `S256` verifier/challenge pair, CSRF `state`, and OIDC `nonce`, persists the PKCE record in storage, builds `${issuer}/oauth/authorize?...`, and navigates (unless `redirect: false`).

- **Returns:** `Promise<{ authorizeUrl: string; state: string }>`

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `returnTo` | `string` | `undefined` | Optional post-login path stored with the PKCE record and returned on `session.returnTo` after `handleCallback()`. |
| `scopes` | `DimeStallScope[]` | `client.scopes` | Per-request scope override (`"openid"` is always included). |
| `prompt` | `"consent" \| "login"` | `undefined` | Force the consent screen (`"consent"`) or re-authentication (`"login"`). |
| `redirect` | `boolean` | `true` | Set to `false` to return `{ authorizeUrl, state }` without calling `window.location.assign` or `navigate`. |
| `navigate` | `(url: string) => void \| Promise<void>` | `window.location.assign` | Custom navigation hook (e.g. Electron `shell.openExternal` or Tauri opener). |

#### `client.handleCallback(callbackUrl?: string, options?: HandleCallbackOptions)`

Validates the OAuth callback URL (`window.location.href` by default in browsers), verifies CSRF `state`, exchanges the authorization `code` + PKCE `code_verifier` at `POST /api/v1/oauth/token`, checks the `id_token` `nonce` claim, persists the session, notifies `onAuthStateChange` listeners, and clears the temporary PKCE state.

- **Free apps (`$0`):** Published free listings auto-claim during OAuth login, so `session.entitlement.licensed` is already `true` (`ownershipSource: "free_claim"`).
- **Paid apps (non-Store opt-in):** Pass `{ redirectToPurchaseIfUnlicensed: true }` (optionally with `navigateToPurchase`) on Web, Desktop, Chrome Extensions, or direct distributions to perform a **one-shot** redirect to the validated Dimestall checkout URL after persisting the session (so returning without buying keeps the user signed in without a redirect loop). **Keep `false` (default) in Google Play & Apple App Store binaries.**
- **Returns:** `Promise<DimeStallSession>`
- **Throws:** `DimeStallAuthError` (`MISSING_CALLBACK_URL`, `MISSING_CODE`, `INVALID_OAUTH_STATE`, `TOKEN_EXCHANGE_FAILED`, `INVALID_NONCE`, or the OAuth `error` query param / server error code).

#### `client.resolvePurchaseUrl(entitlement?: DimeStallEntitlement | null)`

Returns a validated Dimestall checkout URL (HTTPS + configured issuer host, no credentials) when the user is signed in without an active license for a **paid** app, or `null` when already licensed or explicitly free (`pricingType === "free"` / `priceCents === 0`).

> **Mobile Store Rule:** Never open `purchaseUrl` or render `<BuyOnDimeStallButton />` inside native Google Play or Apple App Store binaries.

#### `client.getSession()`

Loads the current session from memory cache or configured `storage`. Returns `null` if no session exists or if stored JSON is corrupted (corrupted records are automatically removed).

- **Returns:** `Promise<DimeStallSession | null>`

#### `client.getAccessToken()`

Returns a valid Bearer access token string, or `null` if signed out. If the token is within **60 seconds** of `expiresAt`, automatically calls `refreshSession()`. Concurrent `getAccessToken()` calls share a **single in-flight refresh request** so rotating refresh tokens are never replayed.

- **Returns:** `Promise<string | null>`

#### `client.refreshSession()`

Exchanges the stored `refreshToken` at `POST /api/v1/oauth/token` (`grant_type: "refresh_token"`). Concurrent calls are deduplicated into a single network request. If the refresh token is missing, returns `null`. If the server rejects the refresh (e.g., expired or revoked), clears the local session, notifies listeners with `null`, and returns `null`.

- **Returns:** `Promise<DimeStallSession | null>`

#### `client.getEntitlement(options?: { forceRefresh?: boolean })`

Verifies whether the signed-in user currently holds an active license for your app.

- **Live check by default:** Calling `getEntitlement()` or `getEntitlement({ forceRefresh: true })` queries `GET /api/v1/entitlements/check` live against Dimestall so 48-hour refunds are reflected immediately, updates the cached session, and notifies listeners.
- **Cached check:** Pass `{ forceRefresh: false }` to return the cached `session.entitlement` without a network call whenever the current access token has more than 60 seconds remaining.
- **Automatic `401` recovery:** If `/api/v1/entitlements/check` returns `401`, the SDK attempts one `refreshSession()` call before returning `{ authenticated: false, licensed: false, user: null, entitlement: null }`.
- **Returns:**
  ```ts
  Promise<{
    authenticated: boolean;
    licensed: boolean;
    user: DimeStallUser | null;
    entitlement: DimeStallEntitlement | null;
  }>
  ```
- **Throws:** `DimeStallAuthError("ENTITLEMENT_CHECK_FAILED")` on unexpected non-401 HTTP failures.

#### `client.verifyLicenseKey(params)`

Convenience wrapper around standalone `verifyLicenseKey()` that defaults `toolSlug` to `client.clientId`, `apiBaseUrl` to `client.apiBaseUrl`, and `fetch` to the client's `fetch` implementation.

```ts
const res = await ds.verifyLicenseKey({
  licenseKey: "DS-XXXX-XXXX-XXXX-XXXX",
  deviceId: "stable-device-id",
  toolSlug?: string, // optional override; defaults to client.clientId
});
```

#### `client.onAuthStateChange(listener: AuthStateListener)`

Subscribes to session changes (sign-in, token refresh, entitlement refresh, and sign-out). Exceptions thrown inside a listener are caught and isolated from other listeners.

- **Returns:** `() => void` unsubscribe callback.

#### `client.signOut()`

Best-effort revokes both `refreshToken` and `accessToken` at `POST /api/v1/oauth/revoke` (`Promise.allSettled`), removes any pending PKCE state, clears the stored session, and notifies `onAuthStateChange` listeners with `null`.

- **Returns:** `Promise<void>`

---

### Standalone Functions & Storage Adapters

#### `verifyLicenseKey(options: VerifyLicenseKeyOptions)`

Calls `POST ${apiBaseUrl}/api/v1/licenses/verify` to verify a Dimestall Managed (`ds_managed`) license key and activate the `deviceId` slot if within the app's configured device limit (1–10 devices).

| Option | Type | Required | Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `toolSlug` | `string` | Yes | — | Your app's Dimestall URL slug. |
| `licenseKey` | `string` | Yes | — | The `DS-XXXX` license key entered by the user. |
| `deviceId` | `string` | Yes | — | Stable per-installation device identifier. |
| `apiBaseUrl` | `string` | No | `"https://dimestall.com"` | Dimestall API origin. |
| `fetch` | `typeof fetch` | No | `globalThis.fetch` | Optional custom `fetch` implementation. |

- **Returns:** `Promise<LicenseVerifyResult>`
- **Throws:** `DimeStallAuthError("LICENSE_VERIFY_FAILED")` if the response body is not a valid license verification payload.

#### Built-in Storage Adapters

| Helper | Description |
| :--- | :--- |
| `createMemoryStorage()` | Ephemeral in-memory `Map`-backed `TokenStorage` (ideal for tests, CLIs, or incognito sessions). |
| `createBrowserStorage("localStorage" \| "sessionStorage")` | Wraps `window.localStorage` or `window.sessionStorage` with automatic fallback to in-memory storage during SSR or when storage access throws (e.g. strict iframe/privacy policies). |
| `createChromeStorageAdapter(storageArea)` | Wraps `chrome.storage.local` or `chrome.storage.session` for Manifest V3 extensions. |

#### Custom `TokenStorage` & Storage Keys

Any object implementing `TokenStorage` (sync or async) can be passed to `storage`:

```ts
export interface TokenStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}
```

Keys written by the SDK are namespaced by `clientId`:
- Session: `ds_auth_session:<clientId>`
- Temporary PKCE state: `ds_auth_pkce:<clientId>` (deleted after callback exchange or `signOut()`)

---

### React Integration (`@dimestall/auth/react`)

#### `<DimeStallProvider>`

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `client` | `DimeStallAuthClient` | *(required)* | Shared client created by `createDimeStallAuth()`. |
| `autoHandleCallback` | `boolean` | `false` | When `true`, automatically runs `client.handleCallback(window.location.href)` on mount if `?code=` is present in `window.location.search`. |
| `children` | `React.ReactNode` | *(required)* | Subtree that can call `useDimeStall()` or render `<SignInWithDimeStallButton />`. |

#### `useDimeStall(): DimeStallReactState`

Must be called inside `<DimeStallProvider>` (throws an `Error` otherwise).

| Field | Type | Description |
| :--- | :--- | :--- |
| `loading` | `boolean` | `true` during initial session hydration, `handleCallback()`, or `refreshEntitlement()`. |
| `session` | `DimeStallSession \| null` | Current full session object or `null`. |
| `user` | `DimeStallUser \| null` | Shorthand for `session?.user ?? null`. |
| `entitlement` | `DimeStallEntitlement \| null` | Shorthand for `session?.entitlement ?? null`. |
| `isLicensed` | `boolean` | Shorthand for `Boolean(session?.entitlement.licensed)`. |
| `error` | `string \| null` | Latest error message (cleared on subsequent auth actions). |
| `signIn` | `(options?: SignInOptions) => Promise<void>` | Starts OAuth 2.0 PKCE sign-in. |
| `handleCallback` | `(url?: string) => Promise<DimeStallSession>` | Exchanges callback code and updates provider state. |
| `refreshEntitlement` | `() => Promise<void>` | Forces a live entitlement check (`forceRefresh: true`). |
| `signOut` | `() => Promise<void>` | Revokes tokens and clears the session. |

#### `<SignInWithDimeStallButton>`

Accessible `<button type="button">` that invokes `useDimeStall().signIn({ returnTo })` and disables itself while `loading` is `true`.

| Prop | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `label` | `string` | `"Sign in with DimeStall"` | Visible button text. |
| `returnTo` | `string` | `undefined` | Passed to `signIn({ returnTo })`. |
| `className` | `string` | `undefined` | Custom CSS / Tailwind class names. **Note:** passing `className` disables the default inline dark-button styles so your classes control the appearance cleanly. |
| `style` | `React.CSSProperties` | Default dark pill styles (when `className` is omitted) | Inline style overrides. |

---

### TypeScript Types

```ts
export type DimeStallScope = "openid" | "profile" | "email" | "entitlements";

export interface DimeStallUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  email?: string; // Present only when "email" scope is enabled & requested
}

export type DimeStallOwnershipSource = "purchase" | "free_claim" | "creator";
export type DimeStallPricingType = "free" | "paid";

export interface DimeStallEntitlement {
  licensed: boolean;
  toolSlug: string;
  licenseType: "personal" | "commercial" | "source_included" | null;
  ownershipSource: DimeStallOwnershipSource | null;
  purchasedAt: string | null;
  entitlementToken?: string | null;
  checkedAt?: string;
  pricingType?: DimeStallPricingType;
  priceCents?: number;
  currency?: string;
  purchaseUrl?: string | null;
}

export interface HandleCallbackOptions {
  redirectToPurchaseIfUnlicensed?: boolean;
  navigateToPurchase?: (url: string) => void | Promise<void>;
}

export interface DimeStallSession {
  accessToken: string;
  idToken?: string;
  refreshToken?: string;
  expiresAt: number; // Unix epoch milliseconds
  scope: string;
  user: DimeStallUser;
  entitlement: DimeStallEntitlement;
  returnTo?: string;
}

export type LicenseVerifyReason =
  | "VALID"
  | "INVALID_KEY"
  | "TOOL_MISMATCH"
  | "REVOKED"
  | "MAX_ACTIVATIONS_REACHED"
  | "TOOL_NOT_FOUND"
  | "INVALID_PAYLOAD";

export interface LicenseVerifyResult {
  valid: boolean;
  reason: LicenseVerifyReason;
  activatedDevices: number;
  maxDevices: number;
}

export type AuthStateListener = (session: DimeStallSession | null) => void;
```

---

## Error Handling (`DimeStallAuthError`)

All SDK-thrown authentication and verification errors are instances of `DimeStallAuthError` with a machine-readable `code` property:

```ts
import { DimeStallAuthError } from "@dimestall/auth";

try {
  await dsAuth.handleCallback();
} catch (err) {
  if (err instanceof DimeStallAuthError) {
    console.error(err.code, err.message);
  }
}
```

### Common Error Codes

| `err.code` | Origin | Meaning & Recommended Action |
| :--- | :--- | :--- |
| `MISSING_CALLBACK_URL` | SDK | `handleCallback()` was called outside a browser without passing a `callbackUrl` argument. |
| `MISSING_CODE` | SDK | Callback URL has no `?code=` query parameter. |
| `INVALID_OAUTH_STATE` | SDK | Missing or mismatched PKCE/CSRF `state` in storage (e.g. callback visited directly, origin changed between `localhost` and `127.0.0.1`, or `handleCallback()` called twice). Prompt the user to sign in again. |
| `INVALID_NONCE` | SDK | Returned OIDC `id_token` `nonce` did not match the stored nonce. Reject login and retry. |
| `TOKEN_EXCHANGE_FAILED` | SDK | Fallback code when `/api/v1/oauth/token` fails without a specific `error` code. |
| `ENTITLEMENT_CHECK_FAILED` | SDK | Non-401 failure returned by `/api/v1/entitlements/check`. |
| `LICENSE_VERIFY_FAILED` | SDK | `/api/v1/licenses/verify` returned a malformed/non-JSON response. |
| `access_denied` | OAuth | User declined consent on the Dimestall authorization page. |
| `UNKNOWN_CLIENT` | Server | `clientId` was not found or OAuth sign-in is disabled in Creator Studio. |
| `INVALID_CODE` / `CODE_ALREADY_USED` / `CODE_EXPIRED` | Server | Authorization codes are single-use and expire after 5 minutes. |
| `REDIRECT_URI_MISMATCH` | Server | `redirectUri` does not match the URI used during `signIn()` or the Creator Studio allowlist. |
| `INVALID_PKCE_VERIFIER` | Server | PKCE `S256` verification failed. |
| `REFRESH_TOKEN_REUSE_DETECTED` | Server | A previously rotated refresh token was replayed; Dimestall revoked the token family for safety. Re-authenticate the user. |
| `REFRESH_TOKEN_EXPIRED` | Server | 30-day refresh token expired. Re-authenticate the user. |

---

## Security, Token Lifecycle & 48-Hour Refunds

- **PKCE `S256`, `state`, & `nonce`:** Every `signIn()` generates 32 bytes of Web Crypto randomness for PKCE `S256` (`SHA-256`), 16 bytes for CSRF `state`, and 16 bytes for OIDC `nonce`.
- **Token Lifetimes:**
  - `accessToken` & `idToken` (RS256 JWTs): **1 hour (`3600s`)**.
  - `refreshToken` (opaque `ds_rt_...`): **30 days**, **rotated on every refresh** with server-side reuse/theft detection.
  - Built-in **single-flight deduplication** ensures parallel `getAccessToken()` calls trigger only one refresh request so rotation never causes false reuse revocations.
- **Instant 48-Hour Refund Sync:** Dimestall offers buyers a 48-hour broken-app refund window. Calling `dsAuth.getEntitlement({ forceRefresh: true })` (or `verifyLicenseKey()` for Managed License Keys) checks live state immediately so refunded licenses are revoked right away.
- **Server-Side Authorization:** Client-side state is suitable for gating local UI/desktop features. If your app talks to your own backend API, **always verify the Bearer token server-side** using [`@dimestall/server`](https://www.npmjs.com/package/@dimestall/server) (offline RS256 JWKS verification and/or live entitlement checks) rather than trusting client flags.

---

## Pairing with `@dimestall/server` & OIDC Discovery

| Use Case | Recommended Package |
| :--- | :--- |
| Browser, React, Next.js client, Electron, Tauri, Chrome MV3 sign-in + `DS-XXXX` key checks | **`@dimestall/auth`** *(this package)* |
| Node.js backend RS256 JWKS JWT verification, HMAC webhooks, Dynamic Fulfillment (`purchase.provision_key`), Creator Key Pool CI/CD | [`@dimestall/server`](https://www.npmjs.com/package/@dimestall/server) |
| Native Android, iOS, Flutter, Python, Go, Rust | Standard OIDC (`https://dimestall.com/.well-known/openid-configuration`) + REST APIs |

### Standard OIDC Endpoints

- **Discovery Document:** `https://dimestall.com/.well-known/openid-configuration`
- **Public JWKS (RS256):** `https://dimestall.com/.well-known/jwks.json`
- **Authorization:** `https://dimestall.com/oauth/authorize`
- **Token:** `https://dimestall.com/api/v1/oauth/token`
- **UserInfo:** `https://dimestall.com/api/v1/oauth/userinfo`
- **Revocation:** `https://dimestall.com/api/v1/oauth/revoke`
- **Live Entitlements:** `https://dimestall.com/api/v1/entitlements/check`
- **Managed License Verify:** `https://dimestall.com/api/v1/licenses/verify`

---

## Troubleshooting & FAQ

### Why do I get `INVALID_OAUTH_STATE` on callback?
1. **React Strict Mode (dev):** React runs `useEffect` twice in development, and `handleCallback()` consumes and deletes the stored PKCE state on the first call. Guard your callback effect with a `useRef` (see the [Dedicated Callback Route](#dedicated-authcallback-route-pattern-recommended-for-nextjs) example) and strip `?code=&state=` from the URL after success.
2. **Origin mismatch:** Starting `signIn()` on `http://localhost:3000` and returning to `http://127.0.0.1:3000` uses separate `localStorage` origins, so the stored PKCE state won't be found. Keep the hostname identical.
3. **Different storage tab:** If you configured `storage: "sessionStorage"` and the callback opened in a new browser tab, the PKCE record won't exist in the new tab. Use `"localStorage"` (default) if sign-in may open across tabs.

### Why is `session.user.email` `undefined`?
Dimestall protects user privacy by default. To receive `email`, you must both:
1. Enable the **`email` scope** in **Creator Studio → Auth & Webhooks**, and
2. Request `scopes: ["openid", "profile", "email", "entitlements"]` in `createDimeStallAuth()` or `signIn()`.

### Why do I get `REDIRECT_URI_MISMATCH`?
Check trailing slashes, scheme (`http` vs `https`), and hostname. Every redirect URI must match an entry in **Creator Studio → Auth & Webhooks** verbatim (the only wildcard allowed is an omitted port on `http://localhost/...` or `http://127.0.0.1/...` per RFC 8252).

### Is `@dimestall/auth` safe to import in Next.js SSR / Server Components?
`createDimeStallAuth()` uses an SSR-safe browser storage wrapper that falls back to in-memory storage when `window` is undefined. The React helpers in `@dimestall/auth/react` include `"use client"` so they work seamlessly with the Next.js App Router.

---

## License

MIT © [Dimestall](https://dimestall.com) — [Full Developer Docs](https://dimestall.com/docs)
