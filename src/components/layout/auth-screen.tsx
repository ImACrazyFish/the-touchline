"use client";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Photo } from "@/components/ui/photo";
import { getSupabase } from "@/lib/supabase/client";
import { Logo } from "./logo";

export function AuthScreen() {
  const toast = useToast();
  const invited = usePathname().startsWith("/join/");
  const [mode, setMode] = useState<"signin" | "signup">(invited ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const sb = getSupabase();
    // Comes back to this page after confirming, so an invite link isn't lost.
    const signUp = async () => {
      const res = await sb.auth.signUp({ email, password, options: { emailRedirectTo: window.location.href } });
      if (!res.error) toast("success", res.data.session ? "Welcome to the press box." : "Account created. Click the link in the email we sent you, then sign in.");
      return res;
    };
    const { error } = mode === "signin"
      ? await sb.auth.signInWithPassword({ email, password })
      : await signUp();
    setBusy(false);
    if (error) toast("error", error.message);
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden lg:block">
        <Photo name="floodlights" className="absolute inset-0 size-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/20" />
        <div className="absolute bottom-12 left-12 right-12">
          <p className="kicker mb-3">Your save. Your universe.</p>
          <h1 className="headline text-5xl font-semibold text-chalk">Every career deserves a back page.</h1>
        </div>
      </div>
      <div className="flex items-center justify-center p-8">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <Logo />
          <div>
            <h2 className="headline text-2xl font-semibold">{mode === "signin" ? "Sign in to the press box" : "Create your press pass"}</h2>
            <p className="mt-1 text-sm text-fog">{invited ? "Someone invited you to their Football Manager league. You need a free account to read along." : "Your saves and stories are private to your account, unless you share a league."}</p>
          </div>
          <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          <Field label="Password"><Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} /></Field>
          <Button type="submit" loading={busy} className="w-full">{mode === "signin" ? "Sign in" : "Create account"}</Button>
          <button type="button" onClick={() => setMode(mode === "signin" ? "signup" : "signin")} className="w-full text-center text-xs text-fog hover:text-chalk">
            {mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
