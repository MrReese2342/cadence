import { useTranslation } from "react-i18next";
import { Landing } from "./Landing";
import { Admin } from "./Admin";
import { classifySource } from "./traffic";
import { ThemeToggle, useTheme } from "./Theme";
import { tr, locale, LanguagePicker } from "./i18n";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, LogOut } from "lucide-react";
import "./auth.css";
import logo from "./cadence.svg";

type User = {
  firstVisit?: boolean;
  hasPassword: boolean;
  email: string;
  ref: string;
  expiresAt: string;
};
export type Account = User & {
  signOut: () => Promise<void>;
  changePassword: (fields: object) => Promise<void>;
};
type Action = "login" | "register";
type Result = { user: User };
const temporary = import.meta.env.CADENCE_SOURCE === "temporary";

async function auth(
  path:
    Action | "google" | "google/challenge" | "session" | "logout" | "password",
  body?: object,
  ref?: string,
) {
  const response = await fetch("/api/auth/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "X-Cadence-Client": "dashboard",
      ...(body && { "Content-Type": "application/json" }),
      ...(ref && { "X-Cadence-Session": ref }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  if (response.status === 204 || (path === "logout" && response.status === 401))
    return;
  const data = await response.json();
  if (!response.ok) {
    if (ref && response.status === 401)
      window.dispatchEvent(new CustomEvent("cadence-expired", { detail: ref }));
    throw new AuthError(
      data.issues?.[0]?.message ?? data.error ?? "Please try again.",
    );
  }
  return data;
}

class AuthError extends Error {}

export function AccountControls({ account }: { account: Account }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, edit] = useState(false);
  return (
    <div className="account-controls">
      <span>{account.email}</span>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await account.signOut();
          } catch {
            setBusy(false);
            setError("Could not confirm sign-out. Reconnect and try again.");
          }
        }}
      >
        <LogOut size={16} />
        {tr("Sign out")}
      </button>
      {account.hasPassword && (
        <button
          disabled={busy}
          onClick={() => {
            edit(!editing);
            setError("");
          }}
        >
          <KeyRound size={16} />
          {editing ? tr("Cancel") : tr("Change password")}
        </button>
      )}
      {editing && (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            setError("");
            setBusy(true);
            try {
              await account.changePassword(
                Object.fromEntries(new FormData(event.currentTarget)),
              );
            } catch (reason) {
              setBusy(false);
              setError(
                reason instanceof AuthError
                  ? reason.message
                  : "Could not confirm the change. Check your connection.",
              );
            }
          }}
        >
          <label>
            {tr("Current password")}
            <input
              type="password"
              name="currentPassword"
              required
              autoComplete="current-password"
              maxLength={256}
            />
          </label>
          <label>
            {tr("New password")}
            <input
              type="password"
              name="password"
              required
              autoComplete="new-password"
              placeholder={tr("At least 12 characters")}
              minLength={12}
              maxLength={256}
            />
          </label>
          <p>{tr("Changing your password signs out other devices.")}</p>
          <button disabled={busy}>{tr("Save password")}</button>
        </form>
      )}
      {error && <p role="alert">{tr(error)}</p>}
    </div>
  );
}

// Keep the dashboard unmounted until the server confirms the session.
export function AuthGate({
  children,
}: {
  children: (account: Account) => ReactNode;
}) {
  useTranslation();
  const [session, setSession] = useState<Result | null>();
  const [googleId, setGoogleId] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [attempt, retry] = useState(0);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    auth("session")
      .then(({ user, googleId }) => {
        if (!active) return;
        if (user && location.pathname !== "/admin")
          history.replaceState(null, "", "/app");
        else if (location.pathname === "/app")
          history.replaceState(null, "", "/login");
        setGoogleId(googleId);
        setSession(user ? { user } : null);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const accountChannel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (!session) return;
    const expire = () => {
      history.replaceState(null, "", "/login");
      setNotice("Your session changed or expired. Sign in again.");
      setSession(null);
    };
    const expired = (event: Event) => {
      if ((event as CustomEvent).detail === session.user.ref) expire();
    };
    const channel = new BroadcastChannel("cadence-account");
    accountChannel.current = channel;
    channel.onmessage = (event) => {
      if (event.data !== session.user.ref) expire();
    };
    const timer = window.setTimeout(
      expire,
      Date.parse(session.user.expiresAt) - Date.now(),
    );
    window.addEventListener("cadence-expired", expired);
    return () => {
      accountChannel.current = null;
      channel.close();
      clearTimeout(timer);
      window.removeEventListener("cadence-expired", expired);
    };
  }, [session]);

  function change(result: Result | null) {
    // Reuse the listener so a password change cannot expire its own tab.
    const channel =
      accountChannel.current ?? new BroadcastChannel("cadence-account");
    channel.postMessage(result?.user.ref ?? null);
    if (!accountChannel.current) channel.close();
    setNotice("");
    history.replaceState(
      null,
      "",
      result ? (location.pathname === "/admin" ? "/admin" : "/app") : "/login",
    );
    setSession(result);
  }
  useEffect(() => {
    if (session !== null || location.pathname !== "/") return;
    const timer = setTimeout(() => {
      if (document.visibilityState !== "visible") return;
      void fetch("/api/visit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Cadence-Client": "dashboard",
        },
        referrerPolicy: "origin",
        body: JSON.stringify({
          source: classifySource(new URL(location.href), document.referrer),
        }),
        keepalive: true,
      }).catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [session]);
  if (!session && location.pathname === "/") return <Landing />;
  if (session === undefined)
    return (
      <main className="shell connection">
        <img src={logo} alt="" width="42" />
        {offline ? (
          <>
            <p role="alert">
              {tr("Could not reach Cadence. Check your connection.")}
            </p>
            <button
              className="primary"
              onClick={() => {
                setOffline(false);
                retry(attempt + 1);
              }}
            >
              {tr("Try again")}
            </button>
          </>
        ) : (
          <p role="status">{tr("Opening Cadence…")}</p>
        )}
      </main>
    );
  if (session) {
    if (location.pathname === "/admin")
      return <Admin key={session.user.ref} session={session.user.ref} />;
    return children({
      ...session.user,
      changePassword: async (fields) => {
        change(await auth("password", fields, session.user.ref));
      },
      signOut: async () => {
        await auth("logout", {}, session.user.ref);
        change(null);
      },
    });
  }
  return (
    <main className="auth-page">
      <div className="auth-art">
        <a className="back-home" href="/">
          <strong>
            <img src={logo} alt="" width="38" />
            Cadence
          </strong>
        </a>
        <div className="auth-headline">
          {tr("Find your")}
          <br />
          <em>{tr("rhythm.")}</em>
        </div>
        <svg
          viewBox="0 0 760 470"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="wave" x1="0" x2="1" y1="0" y2="0">
              <stop stopColor="#73edc4" stopOpacity=".14" />
              <stop offset=".55" stopColor="#73edc4" />
              <stop offset="1" stopColor="#c5fff1" />
            </linearGradient>
          </defs>
          {Array.from({ length: 36 }, (_, i) => (
            <path
              key={i}
              d={`M-8 ${285 + i * 4} C145 ${280 + i * 6} 172 ${80 + i * 11} 338 ${165 + i * 7} S537 ${270 - i * 2} 638 ${100 + i * 7} Q705 ${-5 + i * 11} 780 ${54 + i * 8}`}
              stroke="url(#wave)"
              strokeWidth={i === 0 ? 3 : 1.2}
              opacity={Math.exp(-i / 15)}
              fill="none"
            />
          ))}
          <circle cx="638" cy="100" r="28" fill="#73edc423" />
          <circle
            cx="638"
            cy="100"
            r="10"
            stroke="#113e33"
            strokeWidth="4"
            fill="#afffe4"
          />
        </svg>
      </div>
      <div className="auth-panel">
        <div className="actions auth-preferences">
          <ThemeToggle />
          <LanguagePicker />
        </div>
        <SignIn googleId={googleId} onSuccess={change} notice={notice} />
      </div>
    </main>
  );
}

type GoogleApi = {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(target: HTMLElement, options: object): void;
};
let sdk: Promise<GoogleApi> | undefined;
function loadGoogle() {
  return (sdk ??= new Promise<GoogleApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () =>
      resolve(
        (window as Window & { google?: { accounts: { id: GoogleApi } } })
          .google!.accounts.id,
      );
    script.onerror = reject;
    document.head.append(script);
  }));
}

function GoogleButton({
  clientId,
  onSuccess,
}: {
  clientId: string;
  onSuccess: (r: Result) => void;
}) {
  const lang = locale();
  const [widget, setWidget] = useState<GoogleApi>();
  const target = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState<{ credential: string; email: string }>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(credential: string, password?: string) {
    setPending(true);
    setError("");
    try {
      const data = await auth("google", {
        credential,
        password,
        personalize: true,
      });
      if (data.linkEmail) setLink({ credential, email: data.linkEmail });
      else onSuccess(data);
    } catch (e) {
      setError(
        e instanceof AuthError
          ? e.message
          : "Could not sign in with Google. Try again.",
      );
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    let active = true;
    Promise.all([loadGoogle(), auth("google/challenge", {})])
      .then(([google, { nonce }]) => {
        if (!active || !target.current) return;
        google.initialize({
          client_id: clientId,
          nonce,
          callback: ({ credential }) => {
            if (active) void submit(credential);
          },
        });
        setWidget(google);
      })
      .catch(() => {
        if (active)
          setError("Google is unavailable. Use email or reload the page.");
      });
    return () => {
      active = false;
    };
  }, [clientId]);
  const { light } = useTheme();
  // Redrawing for theme or language changes must not replace the authentication challenge.
  useEffect(() => {
    const container = target.current;
    if (!widget || !container) return;
    let lastWidth = 0;
    const observer = new ResizeObserver(() => {
      const width = container.clientWidth;
      if (!width || width === lastWidth) return;
      lastWidth = width;
      container.replaceChildren();
      widget.renderButton(container, {
        theme: light ? "outline" : "filled_black",
        size: "large",
        shape: "pill",
        text: "continue_with",
        locale: lang,
        width,
      });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [widget, lang, light]);
  return (
    <div className="google-login">
      <div className="google-button" hidden={!!link} ref={target} />
      {link && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!pending)
              void submit(
                link.credential,
                String(new FormData(event.currentTarget).get("current")),
              );
          }}
        >
          <p>
            {tr(
              "Confirm your Cadence password to link Google to {{email}} and keep your trackers.",
              { email: link.email },
            )}
          </p>
          <label>
            {tr("Cadence password")}
            <input
              required
              name="current"
              type="password"
              autoComplete="current-password"
            />
          </label>
          <button className="primary" disabled={pending}>
            {tr("Link Google account")}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setLink(undefined);
              setError("");
            }}
          >
            {tr("Cancel")}
          </button>
        </form>
      )}
      {error && <p role="alert">{tr(error)}</p>}
      <div className="auth-divider">{tr("or")}</div>
    </div>
  );
}

function SignIn({
  googleId,
  onSuccess,
  notice,
}: {
  googleId: string | null;
  onSuccess: (result: Result) => void;
  notice: string;
}) {
  const [action, setAction] = useState<Action>(
    location.pathname === "/register" ? "register" : "login",
  );
  const [email, setEmail] = useState("");
  const [visible, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const login = action === "login",
    register = action === "register";
  function switchTo(next: Action) {
    history.replaceState(
      null,
      "",
      next === "register" ? "/register" : "/login",
    );
    setAction(next);
    show(false);
    setError("");
  }
  return (
    <div className="auth-box">
      <h1>{login ? tr("Welcome back") : tr("Create an account")}</h1>
      <p>
        {login
          ? tr("Sign in to your Cadence account.")
          : tr("Pick your interests and create your first trackers.")}
      </p>
      {temporary && (
        <p className="auth-demo">
          {tr(
            "Temporary demo. Use test details. Accounts clear when the server stops.",
          )}
        </p>
      )}
      {googleId && <GoogleButton clientId={googleId} onSuccess={onSuccess} />}
      <form
        key={action}
        aria-busy={busy}
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          setError("");
          setBusy(true);
          try {
            onSuccess(
              await auth(
                action,
                register ? { ...fields, personalize: true } : fields,
              ),
            );
          } catch (reason) {
            setError(
              reason instanceof AuthError
                ? reason.message
                : "Could not reach Cadence. Check your connection and try again.",
            );
            setBusy(false);
          }
        }}
      >
        <label>
          {tr("Email address")}
          <input
            required
            name="email"
            autoComplete="email"
            type="email"
            maxLength={254}
            placeholder={tr("you@example.com")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <div>
          <div className="row">
            <label htmlFor="password">
              {login ? tr("Password") : tr("New password")}
            </label>
          </div>
          <div className="secret-input">
            <input
              required
              id="password"
              name="password"
              maxLength={256}
              minLength={login ? 1 : 12}
              autoComplete={login ? "current-password" : "new-password"}
              type={visible ? "text" : "password"}
              placeholder={
                login ? tr("Enter your password") : tr("At least 12 characters")
              }
            />
            <button
              type="button"
              aria-label={visible ? tr("Hide password") : tr("Show password")}
              onClick={() => show(!visible)}
            >
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {!login && (
            <small>
              {tr(
                "Use 12 or more characters. A few unrelated words work well.",
              )}
            </small>
          )}
        </div>
        {error ? (
          <p role="alert">{tr(error)}</p>
        ) : (
          notice && login && <p role="status">{tr(notice)}</p>
        )}
        <button className="primary" disabled={busy}>
          {busy
            ? tr("Please wait…")
            : login
              ? tr("Sign in")
              : tr("Create account")}{" "}
          <ArrowRight size={18} />
        </button>
      </form>
      <div className="auth-switch">
        {login
          ? tr("New to Cadence?")
          : register
            ? tr("Already have an account?")
            : ""}
        <button
          className="auth-link"
          disabled={busy}
          onClick={() => switchTo(login ? "register" : "login")}
        >
          {login ? tr("Create account") : tr("Back to sign in")}
        </button>
      </div>
    </div>
  );
}
