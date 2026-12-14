import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import { apiError } from "../api/client";
import { AuthShell } from "./AuthShared";
import { useAuth } from "../store/auth";
import { useToast } from "../components/ui";
import { useI18n } from "../i18n";

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      toast("error", t("auth.pwMismatch"));
      return;
    }
    setBusy(true);
    try {
      await register(name.trim(), email.trim().toLowerCase(), password);
      toast("success", t("auth.createdToast"));
      navigate("/app");
    } catch (err) {
      toast("error", apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={t("auth.registerTitle")}
      subtitle={t("auth.registerSub2")}
      footer={
        <>
          {t("auth.haveAccount")}{" "}
          <Link to="/auth/login" className="font-medium text-mint hover:text-mint-soft">
            {t("auth.signInLink")}
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-5">
        <div>
          <label className="label" htmlFor="name">{t("auth.name")}</label>
          <input
            id="name"
            className="field"
            required
            minLength={2}
            autoComplete="name"
            placeholder="Anita Verma"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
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
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="password">{t("auth.password")}</label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="field"
              placeholder={t("auth.pw8")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="confirm">{t("auth.confirm")}</label>
            <input
              id="confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="field"
              placeholder={t("auth.repeatIt")}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
        </div>
        <button className="btn-primary w-full" disabled={busy} type="submit">
          <UserPlus className="h-4 w-4" />
          {busy ? t("auth.creating") : t("auth.signUp")}
        </button>
      </form>
    </AuthShell>
  );
}
