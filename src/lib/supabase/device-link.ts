"use client";
import { getSupabase } from "./client";

// There is no login. A browser is linked to your clubs by a key it keeps itself (a Supabase session),
// which is also what the database rules check. To link another browser, you open a private link made
// here: it carries a long random key in the part after the #, which browsers never send to a server.
// The key is the password of the database user that owns the clubs, and nobody ever has to type it.

const encode = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const decode = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `${encode(String.fromCharCode(...bytes))}aA1!`; // the tail satisfies any password rule set in Supabase
}

/** The private link for this set of clubs. `fresh` makes a new one: the old link and every other browser stop working. */
export async function deviceLink(fresh = false): Promise<string> {
  const { auth } = getSupabase();
  // Ask the server, not this browser's copy: another device may have made the link already.
  const { data, error } = await auth.getUser();
  if (error || !data.user?.email) throw new Error(error?.message ?? "This browser isn't linked to your clubs.");
  let key = data.user.user_metadata.device_key as string | undefined;
  if (!key || fresh) {
    key = newKey();
    const res = await auth.updateUser({ password: key, data: { device_key: key } });
    if (res.error) throw new Error(`Couldn't make the link. ${res.error.message}`);
  }
  return `${window.location.origin}/open#${encode(`${data.user.email}\n${key}`)}`;
}

/** Has a link been made before? Making the first one unlinks browsers that signed in the old way. */
export async function hasDeviceLink(): Promise<boolean> {
  const { data } = await getSupabase().auth.getUser();
  return Boolean(data.user?.user_metadata.device_key);
}

async function open(): Promise<string | null> {
  if (window.location.pathname !== "/open" || !window.location.hash) return null;
  const code = window.location.hash.slice(1);
  window.history.replaceState(null, "", "/open"); // keep the key out of the address bar and history
  let email = "", key = "";
  try { [email, key] = decode(code).split("\n"); } catch { /* not one of our links */ }
  if (!email || !key) return "This link is incomplete. Copy the whole link and open it again.";
  const { error } = await getSupabase().auth.signInWithPassword({ email, password: key });
  if (!error) return null;
  return error.status === 400 ? "This link no longer works. Make a new one on a device that still shows your clubs." : `Couldn't open the link. ${error.message}`;
}

let opening: Promise<string | null> | null = null;
/** If this page was opened with a private link, link this browser. Resolves to what went wrong, or null. */
export const openDeviceLink = () => (opening ??= open());
