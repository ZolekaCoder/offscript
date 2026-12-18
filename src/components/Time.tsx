"use client";
import { useEffect, useState } from "react";

/** Renders a stable UTC string on the server, then the viewer's local time after mount. */
export function Time({ iso, style = "datetime" }: { iso: string; style?: "datetime" | "time" }) {
  const [local, setLocal] = useState<string | null>(null);
  useEffect(() => {
    const d = new Date(iso);
    setLocal(style === "time" ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }));
  }, [iso, style]);
  return <time dateTime={iso}>{local ?? (style === "time" ? iso.slice(11, 16) + " UTC" : iso.slice(0, 16).replace("T", " ") + " UTC")}</time>;
}
