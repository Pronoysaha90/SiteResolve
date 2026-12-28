import { useState } from "react";
import type { FormEvent } from "react";
import logoImg from "../assets/img/logo.png";
import loginImg from "../assets/img/login.jpg";
import { api, residentSignup } from "../lib/api";
import type { Snapshot } from "../types";
import { SvgIcon } from "./Icons";

const demoAccounts: [string, string][] = [
  ["admin@siteresolve.test", "Super Admin"],
  ["manager@siteresolve.test", "Manager"],
  ["coordinator@siteresolve.test", "Coordinator"],
  ["rahim@example.test", "Technician"],
  ["nadia@example.test", "Resident"],
];

const REMEMBER_KEY = "siteresolve_remember_email";

export function Login({ onLogin }: { onLogin: (snapshot: Snapshot) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  // Resident signup fields (Plan Section 3)
  const [buildingCode, setBuildingCode] = useState("");
  const [sName, setSName] = useState("");
  const [sPhone, setSPhone] = useState("");
  const [sEmail, setSEmail] = useState("");
  const [sUnit, setSUnit] = useState("");
  const [idDoc, setIdDoc] = useState("");
  const [agreementDoc, setAgreementDoc] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api("login", "POST", { email, password });
      try {
        if (remember) localStorage.setItem(REMEMBER_KEY, email.trim());
        else localStorage.removeItem(REMEMBER_KEY);
      } catch {
        // ignore storage errors
      }
      onLogin(await api<Snapshot>("state"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await residentSignup({
        buildingCode,
        name: sName,
        phone: sPhone,
        email: sEmail,
        unit: sUnit,
        idDoc: idDoc || undefined,
        agreementDoc: agreementDoc || undefined,
      });
      setSuccess("Registration submitted! Your account is Pending manager approval.");
      setBuildingCode("");
      setSName("");
      setSPhone("");
      setSEmail("");
      setSUnit("");
      setIdDoc("");
      setAgreementDoc("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to submit signup");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-[#f3ece4] p-0 sm:p-6">
      {/* Minimal 2-tone split backdrop inspired by clean editorial auth design */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 hidden sm:grid sm:grid-cols-[38%_62%]">
        <div className="bg-[#6d0911]" />
        <div className="bg-[#f8efe3]" />
      </div>

      {/* Main Card */}
      <div className="relative z-10 flex min-h-screen w-full flex-col bg-white sm:min-h-0 sm:max-w-[940px] sm:overflow-hidden sm:rounded-[26px] sm:shadow-[0_28px_80px_rgba(52,12,14,0.22)] md:grid md:min-h-[560px] md:grid-cols-[0.95fr_1.05fr]">
        {/* LEFT BRAND + ILLUSTRATION PANEL (minimal, clean, bigger logo) */}
        <section className="relative flex flex-col items-center justify-between bg-[#790b13] px-6 pb-8 pt-7 text-white md:items-start md:p-9">
          <img
            alt="SiteResolve"
            className="h-12 w-auto object-contain md:h-14"
            src={logoImg}
          />

          <div className="mt-6 w-full max-w-[240px] rounded-2xl bg-white p-3 shadow-[0_18px_40px_rgba(32,3,6,0.28)] md:my-auto md:max-w-[330px] md:self-center md:p-4">
            <img
              alt="SiteResolve secure workspace"
              className="mx-auto h-[150px] w-full rounded-xl object-contain md:h-[250px]"
              src={loginImg}
            />
          </div>

          <div className="hidden md:block" />
        </section>

        {/* RIGHT MINIMAL FORM PANEL */}
        <section className="flex flex-1 flex-col justify-center bg-white px-6 py-8 sm:px-10 md:px-12 md:py-10">
          {mode === "login" ? (
            <>
              <h1 className="text-[26px] font-extrabold leading-[1.18] tracking-tight text-wine md:text-[30px]">
                Welcome back
                <span className="block text-ink">Sign in to continue</span>
              </h1>

              <form autoComplete="on" className="mt-7 grid gap-4" name="login" onSubmit={handleLogin}>
                <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">
                  Email
                  <div className="flex h-12 items-center gap-2.5 rounded-xl border border-[#dfd4cb] bg-[#fcfaf8] px-3.5 transition focus-within:border-wine focus-within:bg-white focus-within:ring-3 focus-within:ring-wine/10">
                    <SvgIcon name="mail" className="h-[18px] w-[18px] text-muted" />
                    <input
                      autoComplete="username"
                      className="h-full w-full min-w-0 bg-transparent text-[14px] font-normal text-ink placeholder:text-[#9c8f8b]"
                      name="email"
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      type="email"
                      value={email}
                    />
                  </div>
                </label>

                <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">
                  Password
                  <div className="flex h-12 items-center gap-2.5 rounded-xl border border-[#dfd4cb] bg-[#fcfaf8] px-3.5 transition focus-within:border-wine focus-within:bg-white focus-within:ring-3 focus-within:ring-wine/10">
                    <SvgIcon name="lock" className="h-[18px] w-[18px] text-muted" />
                    <input
                      autoComplete="current-password"
                      className="h-full w-full min-w-0 bg-transparent text-[14px] font-normal text-ink placeholder:text-[#9c8f8b]"
                      name="password"
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                      type={showPassword ? "text" : "password"}
                      value={password}
                    />
                    <button
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-[#f2ebe4] hover:text-ink"
                      onClick={() => setShowPassword((prev) => !prev)}
                      type="button"
                    >
                      <SvgIcon name={showPassword ? "eyeOff" : "eye"} className="h-4 w-4" />
                    </button>
                  </div>
                </label>

                <div className="flex items-center justify-between gap-2 text-[12.5px]">
                  <label className="inline-flex cursor-pointer select-none items-center gap-2 font-medium text-muted">
                    <input
                      checked={remember}
                      className="h-4 w-4 accent-wine"
                      onChange={(e) => setRemember(e.target.checked)}
                      type="checkbox"
                    />
                    Remember &amp; save login
                  </label>
                  <button
                    className="font-semibold text-wine hover:underline"
                    onClick={() => {
                      setMode("signup");
                      setError("");
                      setSuccess("");
                    }}
                    type="button"
                  >
                    Resident signup
                  </button>
                </div>

                {error && (
                  <p role="alert" className="rounded-xl border border-[#f2c9c4] bg-[#fdf1ef] px-3.5 py-2.5 text-[12.5px] font-medium text-wine">
                    {error}
                  </p>
                )}

                <button
                  className="mt-1 h-12 w-full rounded-xl bg-wine text-[14px] font-bold text-white shadow-[0_10px_22px_rgba(121,11,19,0.22)] transition hover:bg-dark active:scale-[0.99] disabled:opacity-60"
                  disabled={busy}
                  type="submit"
                >
                  {busy ? "Signing in…" : "Login"}
                </button>
              </form>

              <details className="mt-6 border-t border-line pt-4 text-xs text-muted">
                <summary className="cursor-pointer select-none font-semibold text-wine">Demo accounts</summary>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {demoAccounts.map(([account, label]) => {
                    const selected = email.trim().toLowerCase() === account;
                    return (
                      <button
                        className={`rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition ${
                          selected
                            ? "border-wine bg-wine text-white"
                            : "border-[#e4d9cf] bg-[#fcfaf8] text-wine hover:bg-cream"
                        }`}
                        key={account}
                        onClick={() => {
                          setEmail(account);
                          setPassword("");
                          setError("");
                        }}
                        type="button"
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-muted">
                  Default password: <code className="rounded bg-[#f5eee7] px-1.5 py-0.5 font-semibold text-ink">SiteResolve2026</code>
                </p>
              </details>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-[24px] font-extrabold tracking-tight text-ink">Resident Signup</h1>
                <button
                  className="text-xs font-bold text-wine hover:underline"
                  onClick={() => {
                    setMode("login");
                    setError("");
                    setSuccess("");
                  }}
                  type="button"
                >
                  Back to login
                </button>
              </div>
              <p className="mt-1 text-[12.5px] text-muted">
                Use your building code. Manager approves before login activates.
              </p>

              <form className="mt-5 grid gap-3" onSubmit={handleSignup}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs font-semibold text-ink">
                    Building Code
                    <input className="field uppercase" onChange={(e) => setBuildingCode(e.target.value)} placeholder="SR-NORTH-26" required value={buildingCode} />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-ink">
                    Flat / Unit
                    <input className="field" onChange={(e) => setSUnit(e.target.value)} placeholder="A-402" required value={sUnit} />
                  </label>
                </div>
                <label className="grid gap-1 text-xs font-semibold text-ink">
                  Full Name
                  <input className="field" onChange={(e) => setSName(e.target.value)} placeholder="Your name" required value={sName} />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs font-semibold text-ink">
                    Phone
                    <input className="field" onChange={(e) => setSPhone(e.target.value)} placeholder="017XX-XXXXXX" required value={sPhone} />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-ink">
                    Email
                    <input className="field" onChange={(e) => setSEmail(e.target.value)} placeholder="you@example.com" required type="email" value={sEmail} />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs font-semibold text-ink">
                    ID Document (file)
                    <input
                      className="field text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-cream file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-wine"
                      onChange={(e) => setIdDoc(e.target.files?.[0]?.name ?? "")}
                      type="file"
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-ink">
                    Rental Agreement
                    <input
                      className="field text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-cream file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-wine"
                      onChange={(e) => setAgreementDoc(e.target.files?.[0]?.name ?? "")}
                      type="file"
                    />
                  </label>
                </div>

                {error && <p role="alert" className="rounded-xl border border-[#f2c9c4] bg-[#fdf1ef] px-3 py-2 text-xs font-medium text-wine">{error}</p>}
                {success && <p role="status" className="rounded-xl border border-[#b9e1c7] bg-[#e7f4ec] px-3 py-2 text-xs font-semibold text-[#1f6246]">{success}</p>}

                <button
                  className="mt-1 h-11 w-full rounded-xl bg-wine text-[13.5px] font-bold text-white transition hover:bg-dark disabled:opacity-60"
                  disabled={busy}
                  type="submit"
                >
                  {busy ? "Submitting…" : "Submit for approval"}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
