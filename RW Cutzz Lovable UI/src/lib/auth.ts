import { useEffect, useState } from "react";
import { HAS_BACKEND } from "./env";

const KEY = "rw_mock_signed_in";

export function useMockAuth() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    setSignedIn(localStorage.getItem(KEY) === "1");
  }, []);
  return {
    signedIn,
    signIn: () => {
      localStorage.setItem(KEY, "1");
      setSignedIn(true);
    },
    signOut: () => {
      localStorage.removeItem(KEY);
      setSignedIn(false);
    },
    hasBackend: HAS_BACKEND,
  };
}
