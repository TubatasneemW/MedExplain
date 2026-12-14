import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";
import { apiError } from "../api/client";
import { AuthShell } from "./AuthShared";
import { useAuth } from "../store/auth";
import { useToast } from "../components/ui";
import { useI18n } from "../i18n";

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email.trim().toLowerCase(), password);
      toast("success", "Welcome back.");
      navigate("/app");
    } catch (err) {
      toast("error", apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={t("auth.loginTitle")}
      subtitle={t("auth.loginSub2")}
      footer={
        <>
          {t("auth.newHere")}{" "}
          <Link to="/auth/register" className="font-medium text-mint hover:text-mint-soft">
            {t("auth.createAccount")}
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-5">
        <div>
          <label className="label" htmlFor="email">{t("auth.email")}</label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            className="field"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="password">{t("auth.password")}</label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete="current-password"
            className="field"
            placeholder={t("auth.pwMin")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button className="btn-primary w-full" disabled={busy} type="submit">
          <LogIn className="h-4 w-4" />
          {busy ? t("auth.signingIn") : t("auth.signIn")}
        </button>
      </form>
    </AuthShell>
  );
}
