import { NextResponse } from "next/server";
import { OffscriptError } from "@/core/repo";

const STATUS: Record<OffscriptError["code"], number> = {
  not_found: 404,
  validation: 422,
  stale_revision: 409,
  forbidden: 403,
  precondition: 412,
  provider_unavailable: 503,
  provider_not_verified: 503,
  invalid_output: 502,
  busy: 409,
};

export async function handle(fn: () => Promise<unknown> | unknown) {
  try {
    const data = await fn();
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    if (e instanceof OffscriptError) {
      return NextResponse.json({ ok: false, error: { code: e.code, message: e.message, details: e.details } }, { status: STATUS[e.code] });
    }
    console.error("[offscript] unexpected error:", (e as Error).message);
    return NextResponse.json({ ok: false, error: { code: "internal", message: "Something went wrong. Nothing was changed." } }, { status: 500 });
  }
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new OffscriptError("validation", "Request body must be JSON");
  }
}

const KINDS = ["onboarding", "brand", "audience", "story", "concepts", "plan"] as const;
export function kindParam(k: string): (typeof KINDS)[number] {
  if (!(KINDS as readonly string[]).includes(k)) throw new OffscriptError("not_found", "Unknown document");
  return k as (typeof KINDS)[number];
}
