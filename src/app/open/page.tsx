"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { Skeleton } from "@/components/ui/panel";

/** Where a private link lands. The provider links the browser (lib/supabase/device-link.ts), then you go to your clubs. */
export default function OpenPage() {
  const { ready } = useTouchline();
  const router = useRouter();
  useEffect(() => { if (ready) router.replace("/"); }, [ready, router]);
  return <Skeleton className="h-56" />;
}
