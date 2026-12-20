import { Lock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/I18nContext";

interface AuthGateProps {
  loading: boolean;
  onGoogleCredential: (credential: string) => Promise<void>;
}

export function AuthGate({ loading, onGoogleCredential }: AuthGateProps) {
  const { t } = useI18n();
  const btnContainerRef = useRef<HTMLDivElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientId = (import.meta.env.VITE_GMAIL_CLIENT_ID ?? "").trim();

  useEffect(() => {
    if (loading || !clientId) return;

    let canceled = false;
    let rendered = false;

    const tryInit = () => {
      const idApi = window.google?.accounts?.id;
      const el = btnContainerRef.current;
      if (!idApi || !el || rendered) return false;

      rendered = true;
      idApi.initialize({
        client_id: clientId,
        callback: (resp) => {
          if (!resp.credential) {
            setError(t("authRestricted"));
            return;
          }
          setSubmitting(true);
          setError(null);
          void onGoogleCredential(resp.credential)
            .catch((err) => {
              setError(err instanceof Error ? err.message : t("authRestricted"));
            })
            .finally(() => {
              if (!canceled) setSubmitting(false);
            });
        },
      });

      el.innerHTML = "";
      idApi.renderButton(el, {
        theme: "filled_black",
        size: "large",
        shape: "pill",
        text: "continue_with",
        width: 280,
      });
      return true;
    };

    if (tryInit()) return;

    const timer = window.setInterval(() => {
      if (tryInit()) {
        window.clearInterval(timer);
      }
    }, 150);

    return () => {
      canceled = true;
      window.clearInterval(timer);
    };
  }, [loading, clientId, onGoogleCredential, t]);

  return (
    <main className="auth-gate">
      <section className="auth-card" aria-label={t("authTitle")}>
        <div className="auth-brand-row">
          <span className="brand-mark" aria-hidden="true">
            <Lock size={14} strokeWidth={2} />
          </span>
          <span style={{ fontSize: 18, fontWeight: 600, letterSpacing: -0.3 }}>MulaKeepr</span>
        </div>

        <h1 className="auth-title">{t("authTitle")}</h1>
        <p className="auth-sub">{t("authSub")}</p>

        {loading ? (
          <div className="mono muted" style={{ fontSize: 13, padding: "12px 0" }}>
            {t("authChecking")}
          </div>
        ) : !clientId ? (
          <div className="auth-error">{t("authMissingClient")}</div>
        ) : (
          <div className="auth-btn-slot">
            <div ref={btnContainerRef} />
            {submitting && (
              <div className="mono muted" style={{ fontSize: 12 }}>
                {t("authChecking")}
              </div>
            )}
          </div>
        )}

        {error && <div className="auth-error">{error}</div>}
      </section>
    </main>
  );
}
