"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

interface HoldCountdownProps {
  /** Epoch milliseconds when the seats go back on sale. */
  readonly deadline: number;
  readonly onExpire: () => void;
}

export function HoldCountdown({ deadline, onExpire }: HoldCountdownProps) {
  const [now, setNow] = useState(() => Date.now());
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const expired = seconds === 0;

  useEffect(() => {
    if (expired) {
      onExpire();
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expired, onExpire]);

  return (
    <div
      className={cn(
        "flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-semibold",
        seconds <= 120 ? "border-destructive/30 bg-destructive/5 text-destructive" : "border-border bg-muted/50"
      )}
    >
      <span className="flex items-center gap-2">
        <Clock className="h-4 w-4" aria-hidden />
        Your seats are held for
      </span>
      <span role="timer" className="font-mono text-lg tabular-nums">
        {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
      </span>
    </div>
  );
}
