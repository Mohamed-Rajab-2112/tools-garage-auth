"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  SignInOptions,
  DimeStallAuthClient,
  DimeStallEntitlement,
  DimeStallSession,
  DimeStallUser,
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
  /** Latest human-readable authentication error message, or `null`. */
  error: string | null;
  /** Starts the OAuth 2.0 PKCE sign-in flow. */
  signIn: (options?: SignInOptions) => Promise<void>;
  /** Exchanges an OAuth callback URL (`window.location.href` by default) for a session. */
  handleCallback: (url?: string) => Promise<DimeStallSession>;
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
  children,
}: {
  /** Shared client instance created with `createDimeStallAuth()`. */
  client: DimeStallAuthClient;
  /** When `true`, automatically calls `client.handleCallback()` on mount if `?code=` is present in the URL. */
  autoHandleCallback?: boolean;
  children: React.ReactNode;
}) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<DimeStallSession | null>(null);
  const [error, setError] = useState<string | null>(null);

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
          const s = await client.handleCallback(window.location.href);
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
  }, [client, autoHandleCallback]);

  const signIn = useCallback(
    async (options?: SignInOptions) => {
      setError(null);
      await client.signIn(options);
    },
    [client]
  );

  const handleCallback = useCallback(
    async (url?: string) => {
      setLoading(true);
      setError(null);
      try {
        return await client.handleCallback(url);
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

  const value = useMemo<DimeStallReactState>(
    () => ({
      loading,
      session,
      user: session?.user ?? null,
      entitlement: session?.entitlement ?? null,
      isLicensed: Boolean(session?.entitlement.licensed),
      error,
      signIn,
      handleCallback,
      refreshEntitlement,
      signOut,
    }),
    [loading, session, error, signIn, handleCallback, refreshEntitlement, signOut]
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

// Canonical single-word "Dimestall" React aliases
export type DimestallReactState = DimeStallReactState;
export const DimestallProvider = DimeStallProvider;
export const useDimestall = useDimeStall;
export const DimestallSignInButton = SignInWithDimeStallButton;
export const SignInWithDimestallButton = SignInWithDimeStallButton;
