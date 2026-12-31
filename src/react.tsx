"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  formatEntitlementPrice,
  type HandleCallbackOptions,
  type SignInOptions,
  type DimeStallAuthClient,
  type DimeStallEntitlement,
  type DimeStallSession,
  type DimeStallUser,
} from "./index";

/** Auth and entitlement state exposed by {@link useDimeStall}. */
export interface DimeStallReactState {
  /** `true` during initial session hydration, callback exchange, or entitlement refresh. */
  loading: boolean;
  /** Current persisted session, or `null` when signed out. */
  session: DimeStallSession | null;
  /** Convenience shorthand for `session?.user ?? null`. */
  user: DimeStallUser | null;
  /** Convenience shorthand for `session?.entitlement ?? null`. */
  entitlement: DimeStallEntitlement | null;
  /** Convenience shorthand for `Boolean(session?.entitlement.licensed)`. */
  isLicensed: boolean;
  /**
   * Validated Dimestall checkout URL when the signed-in user does not yet own a
   * paid product (`null` when signed out, licensed, or free).
   *
   * STRICT STORE RULE: Ignore in Google Play (Android) and Apple App Store (iOS) binaries.
   */
  purchaseUrl: string | null;
  /** Latest human-readable authentication error message, or `null`. */
  error: string | null;
  /** Starts the OAuth 2.0 PKCE sign-in flow. */
  signIn: (options?: SignInOptions) => Promise<void>;
  /** Exchanges an OAuth callback URL (`window.location.href` by default) for a session. */
  handleCallback: (
    url?: string,
    options?: HandleCallbackOptions
  ) => Promise<DimeStallSession>;
  /** Forces a live entitlement verification against DimeStall (`forceRefresh: true`). */
  refreshEntitlement: () => Promise<void>;
  /** Revokes tokens and clears the current session. */
  signOut: () => Promise<void>;
}

const DimeStallContext = createContext<DimeStallReactState | null>(null);

/**
 * React context provider that hydrates the DimeStall session, subscribes to
 * `onAuthStateChange`, and exposes auth & entitlement helpers via {@link useDimeStall}.
 */
export function DimeStallProvider({
  client,
  autoHandleCallback = false,
  redirectToPurchaseIfUnlicensed = false,
  navigateToPurchase,
  autoRefreshOnFocus = false,
  children,
}: {
  /** Shared client instance created with `createDimeStallAuth()`. */
  client: DimeStallAuthClient;
  /** When `true`, automatically calls `client.handleCallback()` on mount if `?code=` is present in the URL. */
  autoHandleCallback?: boolean;
  /**
   * Opt-in one-shot redirect to Dimestall checkout when `autoHandleCallback` completes
   * for a signed-in user who does not own a paid product.
   * Keep `false` (default) in Google Play / Apple App Store builds.
   */
  redirectToPurchaseIfUnlicensed?: boolean;
  /** Optional custom navigation hook for `redirectToPurchaseIfUnlicensed`. */
  navigateToPurchase?: (url: string) => void | Promise<void>;
  /**
   * When `true` and signed in without an active license, automatically re-verifies
   * entitlement when the browser tab regains focus (unlocks immediately on return from checkout).
   */
  autoRefreshOnFocus?: boolean;
  children: React.ReactNode;
}) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<DimeStallSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastFocusRefreshMs = useRef(0);

  useEffect(() => {
    let active = true;
    const unsub = client.onAuthStateChange((next) => {
      if (active) setSession(next);
    });

    (async () => {
      try {
        if (
          autoHandleCallback &&
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).has("code")
        ) {
          const s = await client.handleCallback(window.location.href, {
            redirectToPurchaseIfUnlicensed,
            navigateToPurchase,
          });
          if (active) setSession(s);
        } else {
          const existing = await client.getSession();
          if (active) setSession(existing);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Authentication error");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      unsub();
    };
  }, [
    client,
    autoHandleCallback,
    redirectToPurchaseIfUnlicensed,
    navigateToPurchase,
  ]);

  useEffect(() => {
    if (
      !autoRefreshOnFocus ||
      typeof window === "undefined" ||
      !session ||
      session.entitlement.licensed
    ) {
      return;
    }

    const triggerRefresh = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      const now = Date.now();
      if (now - lastFocusRefreshMs.current < 2000) return;
      lastFocusRefreshMs.current = now;
      void client.getEntitlement({ forceRefresh: true }).catch(() => {
        // Ignore transient offline errors on background focus refresh
      });
    };

    window.addEventListener("focus", triggerRefresh);
    document.addEventListener("visibilitychange", triggerRefresh);
    return () => {
      window.removeEventListener("focus", triggerRefresh);
      document.removeEventListener("visibilitychange", triggerRefresh);
    };
  }, [autoRefreshOnFocus, client, session]);

  const signIn = useCallback(
    async (options?: SignInOptions) => {
      setError(null);
      await client.signIn(options);
    },
    [client]
  );

  const handleCallback = useCallback(
    async (url?: string, options?: HandleCallbackOptions) => {
      setLoading(true);
      setError(null);
      try {
        return await client.handleCallback(url, options);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Callback failed";
        setError(msg);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );

  const refreshEntitlement = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await client.getEntitlement({ forceRefresh: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to verify license"
      );
    } finally {
      setLoading(false);
    }
  }, [client]);

  const signOut = useCallback(async () => {
    setError(null);
    await client.signOut();
  }, [client]);

  const purchaseUrl = useMemo(
    () => (session ? client.resolvePurchaseUrl(session.entitlement) : null),
    [client, session]
  );

  const value = useMemo<DimeStallReactState>(
    () => ({
      loading,
      session,
      user: session?.user ?? null,
      entitlement: session?.entitlement ?? null,
      isLicensed: Boolean(session?.entitlement.licensed),
      purchaseUrl,
      error,
      signIn,
      handleCallback,
      refreshEntitlement,
      signOut,
    }),
    [
      loading,
      session,
      purchaseUrl,
      error,
      signIn,
      handleCallback,
      refreshEntitlement,
      signOut,
    ]
  );

  return (
    <DimeStallContext.Provider value={value}>
      {children}
    </DimeStallContext.Provider>
  );
}

/**
 * Reads the current DimeStall auth and entitlement state from {@link DimeStallProvider}.
 * @throws {Error} When called outside a `<DimeStallProvider />`.
 */
export function useDimeStall(): DimeStallReactState {
  const ctx = useContext(DimeStallContext);
  if (!ctx) {
    throw new Error(
      "useDimeStall must be used inside a <DimeStallProvider />."
    );
  }
  return ctx;
}

/**
 * Ready-to-use "Sign in with DimeStall" button connected to {@link useDimeStall}.
 * Passing `className` disables the default inline styles so Tailwind or custom CSS classes apply cleanly.
 */
export function SignInWithDimeStallButton({
  label = "Sign in with DimeStall",
  returnTo,
  className,
  style,
}: {
  /** Button label text (default: `"Sign in with DimeStall"`). */
  label?: string;
  /** Optional post-login path forwarded to `signIn({ returnTo })`. */
  returnTo?: string;
  /** Custom CSS / Tailwind class names (replaces default inline styles when provided). */
  className?: string;
  /** Optional inline style overrides. */
  style?: React.CSSProperties;
}) {
  const { signIn, loading } = useDimeStall();
  return (
    <button
      type="button"
      disabled={loading}
      onClick={() => void signIn({ returnTo })}
      className={className}
      style={
        className
          ? style
          : {
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              height: "42px",
              padding: "0 18px",
              borderRadius: "10px",
              border: "none",
              background: "#0a1a33",
              color: "#f4f5f7",
              fontWeight: 600,
              fontSize: "14px",
              cursor: loading ? "wait" : "pointer",
              ...style,
            }
      }
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="18" cy="18" r="15.5" stroke="currentColor" strokeWidth="2.4" />
        <path
          d="M5.4 23.2C8.6 18.2 13.6 16.4 18.2 18.8C22.4 21 26.8 20.1 30.8 16.4C30.4 24.4 24.7 31 18 31C12.2 31 7.4 27.9 5.4 23.2Z"
          fill="currentColor"
        />
        <path
          d="M6.8 17.8C9.8 12.1 15.6 9.8 20.4 12.2C23.1 13.6 24.1 16.6 21.8 17.8C19.9 18.8 17.8 17.5 17.9 15.7"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
      <span>{label}</span>
    </button>
  );
}

/**
 * Ready-to-use "Buy through Dimestall" button connected to {@link useDimeStall}.
 * Automatically hides itself when the user is already licensed or the product is free.
 *
 * STRICT STORE RULE: For Web, Desktop, Extension, and direct distributions ONLY —
 * NEVER render inside Google Play (Android) or Apple App Store (iOS) binaries.
 */
export function BuyOnDimeStallButton({
  label = "Buy through Dimestall",
  showPrice = true,
  openInNewTab = false,
  navigate,
  className,
  style,
}: {
  /** Base button label text (default: `"Buy through Dimestall"`). */
  label?: string;
  /** Appends formatted price (e.g. `" ($5.99)"`) when pricing metadata is available (default: `true`). */
  showPrice?: boolean;
  /** Opens checkout in a new tab (`target="_blank"`) instead of navigating the current tab. */
  openInNewTab?: boolean;
  /** Optional custom navigation handler (e.g. Electron `shell.openExternal` or Tauri `openUrl`). */
  navigate?: (url: string) => void | Promise<void>;
  /** Custom CSS / Tailwind class names (replaces default inline styles when provided). */
  className?: string;
  /** Optional inline style overrides. */
  style?: React.CSSProperties;
}) {
  const { isLicensed, purchaseUrl, entitlement } = useDimeStall();
  if (isLicensed || !purchaseUrl) return null;

  const formattedPrice = showPrice ? formatEntitlementPrice(entitlement) : null;
  const displayLabel = formattedPrice ? `${label} (${formattedPrice})` : label;

  const defaultStyle: React.CSSProperties | undefined = className
    ? style
    : {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px",
        height: "42px",
        padding: "0 18px",
        borderRadius: "10px",
        border: "none",
        background: "#059669",
        color: "#ffffff",
        fontWeight: 600,
        fontSize: "14px",
        textDecoration: "none",
        cursor: "pointer",
        ...style,
      };

  if (navigate) {
    return (
      <button
        type="button"
        onClick={() => void navigate(purchaseUrl)}
        className={className}
        style={defaultStyle}
      >
        <span>{displayLabel}</span>
      </button>
    );
  }

  return (
    <a
      href={purchaseUrl}
      target={openInNewTab ? "_blank" : undefined}
      rel={openInNewTab ? "noopener noreferrer" : undefined}
      className={className}
      style={defaultStyle}
    >
      <span>{displayLabel}</span>
    </a>
  );
}

// Canonical single-word "Dimestall" React aliases
export type DimestallReactState = DimeStallReactState;
export const DimestallProvider = DimeStallProvider;
export const useDimestall = useDimeStall;
export const DimestallSignInButton = SignInWithDimeStallButton;
export const SignInWithDimestallButton = SignInWithDimeStallButton;
export const BuyOnDimestallButton = BuyOnDimeStallButton;
