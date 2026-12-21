import type { NextConfig } from "next";

// NEXT_PUBLIC_ values end up in the browser. Refuse to build with a Supabase key that opens the whole database.
for (const name of ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]) {
  const key = (process.env[name] ?? "").trim();
  const payload = key.startsWith("eyJ") ? Buffer.from(key.split(".")[1] ?? "", "base64url").toString() : "";
  if (key.startsWith("sb_secret_") || payload.includes('"service_role"')) {
    throw new Error(`${name} holds a SECRET Supabase key. Use the publishable (or anon) key instead, and rotate the secret key in Supabase.`);
  }
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // The app shell renders per-user data in the browser (demo mode / Supabase with RLS),
    // so only validate segments that opt in explicitly.
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
