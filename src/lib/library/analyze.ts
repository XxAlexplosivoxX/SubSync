import { canonicalKey } from "@/lib/contracts/camelot";

export interface SuggestedAnalysis {
  bpm: number | null;
  musicalKey: string | null;
}

type EssentiaInstance = {
  arrayToVector(values: Float32Array): unknown;
  RhythmExtractor2013(signal: unknown): { bpm?: number };
  KeyExtractor(signal: unknown): { key?: string; scale?: string };
  shutdown?: (): void;
};

type EssentiaModule = {
  Essentia: new (wasm: unknown) => EssentiaInstance;
  EssentiaWASM: unknown;
};

/** Essentia is optional at runtime: a WASM or analysis failure leaves manual entry available. */
export async function suggestBpmAndKey(
  samples: Float32Array,
  sampleRate: number,
): Promise<SuggestedAnalysis> {
  try {
    const { Essentia, EssentiaWASM } = (await import("essentia.js")) as unknown as EssentiaModule;
    const essentia = new Essentia(EssentiaWASM);
    try {
      const signal = essentia.arrayToVector(samples);
      const rhythm = essentia.RhythmExtractor2013(signal);
      const key = essentia.KeyExtractor(signal);
      const rawKey = key.key && key.scale ? `${key.key}${key.scale.toLowerCase() === "minor" ? "m" : ""}` : "";
      const bpm = typeof rhythm.bpm === "number" && Number.isFinite(rhythm.bpm) && rhythm.bpm > 0
        ? Math.round(rhythm.bpm * 100) / 100
        : null;
      return { bpm, musicalKey: rawKey ? canonicalKey(rawKey) : null };
    } finally {
      essentia.shutdown?.();
      void sampleRate;
    }
  } catch {
    return { bpm: null, musicalKey: null };
  }
}
