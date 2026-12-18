/**
 * Runtime models Offscript is allowed to call. A model that is not listed here is
 * refused (fail closed). There is deliberately no paid fallback.
 */
export interface VerifiedModel {
  provider: "ollama";
  model: string;
  role: "generation" | "embedding";
  licence: string;
  cost: string;
  verifiedOn: string;
  verification: string;
}

export const VERIFIED_MODELS: VerifiedModel[] = [
  {
    provider: "ollama",
    model: "qwen2.5:7b",
    role: "generation",
    licence: "Apache-2.0 (open weights, Qwen2.5-7B-Instruct)",
    cost: "Free: runs locally through Ollama, no API key, no quota",
    verifiedOn: "2026-12-18",
    verification: "Licence read with `ollama show qwen2.5:7b --license` on the development machine (Ollama 0.40.23).",
  },
  {
    provider: "ollama",
    model: "nomic-embed-text",
    role: "embedding",
    licence: "Apache-2.0 (open weights, nomic-embed-text v1.5)",
    cost: "Free: runs locally through Ollama, no API key, no quota",
    verifiedOn: "2026-12-18",
    verification: "Licence read with `ollama show nomic-embed-text --license` on the development machine (Ollama 0.40.23).",
  },
];

export function findVerified(provider: string, model: string, role: VerifiedModel["role"] = "generation"): VerifiedModel | undefined {
  return VERIFIED_MODELS.find((m) => m.provider === provider && m.model === model && m.role === role);
}
