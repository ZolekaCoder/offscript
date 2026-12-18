"use client";
import { useEffect } from "react";

export function Toast({ msg, kind, onDone }: { msg: string | null; kind?: "error" | "info"; onDone: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDone, kind === "error" ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [msg, kind, onDone]);
  if (!msg) return null;
  return (
    <div className={`toast ${kind === "error" ? "error" : ""}`} role={kind === "error" ? "alert" : "status"}>
      {msg}
    </div>
  );
}
