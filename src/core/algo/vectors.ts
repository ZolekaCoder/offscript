import { tokenize } from "./graph";

export function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** LEXICAL FALLBACK (labelled as such wherever it is used): TF-IDF vectors over a shared vocabulary. */
export function tfidfVectors(texts: string[]): number[][] {
  const toks = texts.map(tokenize);
  const vocab = [...new Set(toks.flat())];
  const index = new Map(vocab.map((w, i) => [w, i]));
  const df = new Map<string, number>();
  for (const t of toks) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1);
  return toks.map((t) => {
    const v = new Array(vocab.length).fill(0);
    for (const w of t) v[index.get(w)!] += 1;
    for (const [w, i] of index) if (v[i]) v[i] *= Math.log((1 + texts.length) / (1 + (df.get(w) ?? 0))) + 1;
    return v;
  });
}
