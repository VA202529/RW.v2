import { useEffect, useState } from "react";
import { holdSecondsRemaining } from "@/lib/booking-hold-clock";

export function Countdown({
  deadline,
  onExpire,
}: {
  deadline: number;
  onExpire?: () => void;
}) {
  const [remaining, setRemaining] = useState(() =>
    holdSecondsRemaining(deadline, performance.now()),
  );

  useEffect(() => {
    let expired = false;
    const update = () => {
      if (expired) return;
      const r = holdSecondsRemaining(deadline, performance.now());
      setRemaining(r);
      if (r === 0) {
        expired = true;
        clearInterval(t);
        onExpire?.();
      }
    };
    const t = setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    update();
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", update);
    };
  }, [deadline, onExpire]);

  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  return (
    <span className="font-mono">
      {String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}
    </span>
  );
}
