"use client";
import { useState } from "react";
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
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">{mode === "in" ? "Sign in" : "Create account"}</h1>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input name="email" type="email" required placeholder="Email" className="rounded border p-2" />
        <input name="password" type="password" required minLength={6} placeholder="Password" className="rounded border p-2" />
        <button className="rounded bg-black p-2 text-white">{mode === "in" ? "Sign in" : "Sign up"}</button>
      </form>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
      <button onClick={() => setMode(mode === "in" ? "up" : "in")} className="text-sm underline">
        {mode === "in" ? "Need an account? Sign up" : "Have an account? Sign in"}
      </button>
    </main>
  );
}
