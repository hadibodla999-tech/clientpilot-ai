"use client";
import { useState } from "react";
import Gyro from "@/components/Gyro";
import { createClient } from "@/lib/supabase/client";

export default function Login() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email"));
    const password = String(f.get("password"));
    const auth = createClient().auth;
    const { data, error } =
      mode === "in"
        ? await auth.signInWithPassword({ email, password })
        : await auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback` } });
    if (error) return setMsg(error.message);
    if (data.session) location.href = "/dashboard";
    else setMsg("Check your email to confirm your account.");
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-5xl items-center gap-10 p-6 md:grid-cols-2">
      <form onSubmit={submit} className="sheet flex flex-col gap-4 p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{mode === "in" ? "Sign in" : "Create your account"}</h1>
        <input name="email" type="email" required placeholder="Email" aria-label="Email" className="field" />
        <input name="password" type="password" required minLength={6} placeholder="Password" aria-label="Password" className="field" />
        <button className="btn mt-1">{mode === "in" ? "Sign in" : "Sign up"}</button>
        {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
        <button type="button" onClick={() => setMode(mode === "in" ? "up" : "in")} className="self-start text-sm text-muted hover:text-ink">
          {mode === "in" ? "No account yet? Sign up" : "Already have an account? Sign in"}
        </button>
      </form>
      <div className="hidden justify-center md:flex"><Gyro size="min(34vw, 340px)" /></div>
    </main>
  );
}
