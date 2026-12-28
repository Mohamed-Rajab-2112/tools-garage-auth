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
  ToolsGarageAuthClient,
  ToolsGarageEntitlement,
  ToolsGarageSession,
  ToolsGarageUser,
} from "./index";

/** Auth and entitlement state exposed by {@link useToolsGarage}. */
export interface ToolsGarageReactState {
  /** `true` during initial session hydration, callback exchange, or entitlement refresh. */
  loading: boolean;
  /** Current persisted session, or `null` when signed out. */
  session: ToolsGarageSession | null;
  /** Convenience shorthand for `session?.user ?? null`. */
  user: ToolsGarageUser | null;
  /** Convenience shorthand for `session?.entitlement ?? null`. */
  entitlement: ToolsGarageEntitlement | null;
  /** Convenience shorthand for `Boolean(session?.entitlement.licensed)`. */
  isLicensed: boolean;
  /** Latest human-readable authentication error message, or `null`. */
  error: string | null;
  /** Starts the OAuth 2.0 PKCE sign-in flow. */
  signIn: (options?: SignInOptions) => Promise<void>;
  /** Exchanges an OAuth callback URL (`window.location.href` by default) for a session. */
  handleCallback: (url?: string) => Promise<ToolsGarageSession>;
  /** Forces a live entitlement verification against Tools Garage (`forceRefresh: true`). */
  refreshEntitlement: () => Promise<void>;
  /** Revokes tokens and clears the current session. */
  signOut: () => Promise<void>;
}

const ToolsGarageContext = createContext<ToolsGarageReactState | null>(null);

/**
 * React context provider that hydrates the Tools Garage session, subscribes to
 * `onAuthStateChange`, and exposes auth & entitlement helpers via {@link useToolsGarage}.
 */
export function ToolsGarageProvider({
  client,
  autoHandleCallback = false,
  children,
}: {
  /** Shared client instance created with `createToolsGarageAuth()`. */
  client: ToolsGarageAuthClient;
  /** When `true`, automatically calls `client.handleCallback()` on mount if `?code=` is present in the URL. */
  autoHandleCallback?: boolean;
  children: React.ReactNode;
}) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<ToolsGarageSession | null>(null);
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

  const value = useMemo<ToolsGarageReactState>(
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
    <ToolsGarageContext.Provider value={value}>
      {children}
    </ToolsGarageContext.Provider>
  );
}

/**
 * Reads the current Tools Garage auth and entitlement state from {@link ToolsGarageProvider}.
 * @throws {Error} When called outside a `<ToolsGarageProvider />`.
 */
export function useToolsGarage(): ToolsGarageReactState {
  const ctx = useContext(ToolsGarageContext);
  if (!ctx) {
    throw new Error(
      "useToolsGarage must be used inside a <ToolsGarageProvider />."
    );
  }
  return ctx;
}

/**
 * Ready-to-use "Sign in with Tools Garage" button connected to {@link useToolsGarage}.
 * Passing `className` disables the default inline styles so Tailwind or custom CSS classes apply cleanly.
 */
export function SignInWithToolsGarageButton({
  label = "Sign in with Tools Garage",
  returnTo,
  className,
  style,
}: {
  /** Button label text (default: `"Sign in with Tools Garage"`). */
  label?: string;
  /** Optional post-login path forwarded to `signIn({ returnTo })`. */
  returnTo?: string;
  /** Custom CSS / Tailwind class names (replaces default inline styles when provided). */
  className?: string;
  /** Optional inline style overrides. */
  style?: React.CSSProperties;
}) {
  const { signIn, loading } = useToolsGarage();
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
              background: "#1c1917",
              color: "#ffffff",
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
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="3"
          y="4"
          width="18"
          height="16"
          rx="3"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path d="M3 9.5h18M12 9.5V20" stroke="currentColor" strokeWidth="2" />
      </svg>
      <span>{label}</span>
    </button>
  );
}
