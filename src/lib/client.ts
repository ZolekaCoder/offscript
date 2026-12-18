"use client";

export class ApiError extends Error {
  constructor(public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, method: string, payload?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
  } catch {
    throw new ApiError("network", "Could not reach the Offscript server. Is `npm run dev` still running?");
  }
  const json = (await res.json().catch(() => null)) as { ok: boolean; data?: T; error?: { code: string; message: string; details?: unknown } } | null;
  if (!json) throw new ApiError("internal", `Server returned HTTP ${res.status}`);
  if (!json.ok) throw new ApiError(json.error!.code, json.error!.message, json.error!.details);
  return json.data as T;
}
