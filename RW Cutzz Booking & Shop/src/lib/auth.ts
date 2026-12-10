import { useEffect, useState } from "react";
import { HAS_BACKEND } from "./env";
import { supabase } from "./supabase";

const KEY = "rw_mock_signed_in";

export function useMockAuth() {
  const [accountId, setAccountId] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!HAS_BACKEND || !supabase) {
      setAccountId(localStorage.getItem(KEY) === "1" ? "demo" : null);
      return;
    }
    supabase.auth.getSession().then(({ data }) => setAccountId(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setAccountId(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return {
    signedIn: accountId !== null,
    accountId,
    sendMagicLink: async (email: string) => {
      if (!supabase) return;
      await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin + "/account" },
      });
    },
    signIn: () => {
      if (HAS_BACKEND) return;
      localStorage.setItem(KEY, "1");
      setAccountId("demo");
    },
    signOut: async () => {
      if (HAS_BACKEND && supabase) {
        await supabase.auth.signOut();
        setAccountId(null);
        return;
      }
      localStorage.removeItem(KEY);
      setAccountId(null);
    },
    hasBackend: HAS_BACKEND,
  };
}
