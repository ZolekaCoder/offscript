import { OffscriptError } from "../repo";
import { findVerified, type VerifiedModel } from "./registry";

export interface ChatRequest {
  system: string;
  user: string;
  /** JSON schema the model output must follow (Ollama structured outputs). */
  schema: object;
  temperature?: number;
  timeoutMs?: number;
}

export interface ChatResult {
  text: string;
  promptTokens: number | null;
  completionTokens: number | null;
  tokenSource: "actual" | "estimated" | "unavailable";
}

export interface EmbedResult { vectors: number[][]; promptTokens: number | null }

export interface Provider {
  name: string;
  model: string;
  verified: VerifiedModel | undefined;
  embedModel?: string;
  embedVerified?: VerifiedModel | undefined;
  chat(req: ChatRequest): Promise<ChatResult>;
  embed?(texts: string[]): Promise<EmbedResult>;
  health(): Promise<{ ok: boolean; detail: string }>;
}

export function providerConfig() {
  return {
    provider: process.env.OFFSCRIPT_PROVIDER ?? "ollama",
    model: process.env.OFFSCRIPT_MODEL ?? "qwen2.5:7b",
    embedModel: process.env.OFFSCRIPT_EMBED_MODEL ?? "nomic-embed-text",
    baseUrl: (process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434").replace(/\/$/, ""),
  };
}

export class OllamaProvider implements Provider {
  name = "ollama";
  verified: VerifiedModel | undefined;
  embedVerified: VerifiedModel | undefined;
  constructor(
    public model: string,
    private baseUrl: string,
    public embedModel: string = "nomic-embed-text",
  ) {
    this.verified = findVerified("ollama", model);
    this.embedVerified = findVerified("ollama", embedModel, "embedding");
  }

  async embed(texts: string[]): Promise<EmbedResult> {
    if (!this.embedVerified) throw new OffscriptError("provider_not_verified", `${this.embedModel} is not a verified free embedding model`);
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/api/embed`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(120_000),
        body: JSON.stringify({ model: this.embedModel, input: texts }),
      });
    } catch (e) {
      throw new OffscriptError("provider_unavailable", `Could not reach Ollama for embeddings: ${(e as Error).message}`);
    }
    if (!res.ok) throw new OffscriptError("provider_unavailable", `Embedding model returned HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = (await res.json()) as { embeddings?: number[][]; prompt_eval_count?: number };
    if (!body.embeddings || body.embeddings.length !== texts.length) throw new OffscriptError("invalid_output", "Embedding response had the wrong shape");
    return { vectors: body.embeddings, promptTokens: typeof body.prompt_eval_count === "number" ? body.prompt_eval_count : null };
  }

  async health() {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return { ok: false, detail: `Ollama answered HTTP ${res.status}` };
      const body = (await res.json()) as { models?: { name: string }[] };
      const has = body.models?.some((m) => m.name === this.model);
      return has
        ? { ok: true, detail: `Ollama is running and ${this.model} is installed` }
        : { ok: false, detail: `Ollama is running but ${this.model} is not installed. Run: ollama pull ${this.model}` };
    } catch {
      return { ok: false, detail: `Ollama is not reachable at ${this.baseUrl}. Start it with: ollama serve` };
    }
  }

  async chat(req: ChatRequest): Promise<ChatResult> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(req.timeoutMs ?? 240_000),
        body: JSON.stringify({
          model: this.model,
          stream: false,
          format: req.schema,
          options: { temperature: req.temperature ?? 0.3, num_ctx: 8192 },
          messages: [
            { role: "system", content: req.system },
            { role: "user", content: req.user },
          ],
        }),
      });
    } catch (e) {
      throw new OffscriptError("provider_unavailable", `Could not reach Ollama: ${(e as Error).message}`);
    }
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      throw new OffscriptError("provider_unavailable", `Ollama returned HTTP ${res.status}: ${detail}`);
    }
    const body = (await res.json()) as { message?: { content?: string }; prompt_eval_count?: number; eval_count?: number };
    const hasCounts = typeof body.prompt_eval_count === "number" && typeof body.eval_count === "number";
    return {
      text: body.message?.content ?? "",
      promptTokens: hasCounts ? body.prompt_eval_count! : null,
      completionTokens: hasCounts ? body.eval_count! : null,
      tokenSource: hasCounts ? "actual" : "unavailable",
    };
  }
}

let override: Provider | null = null;
/** Tests inject a labelled test double here; the app never does. */
export function setProviderForTests(p: Provider | null) {
  override = p;
}

export function getProvider(): Provider {
  if (override) return override;
  const cfg = providerConfig();
  if (cfg.provider !== "ollama") {
    throw new OffscriptError(
      "provider_not_verified",
      `Provider "${cfg.provider}" is not in the verified free registry. Offscript refuses to call it.`,
    );
  }
  return new OllamaProvider(cfg.model, cfg.baseUrl, cfg.embedModel);
}

/** Rough estimate (~4 characters per token), used only when a provider reports no counts. */
export function estimateTokens(s: string): number {
  return Math.ceil(s.length / 4);
}
