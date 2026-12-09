export const PERSONA_LEVELS = ["beginner", "intermediate", "pro"] as const;
export type PersonaLevel = (typeof PERSONA_LEVELS)[number];

export const DEFAULT_PERSONA_LEVEL: PersonaLevel = "beginner";

export const PERSONA_LEVEL_LABEL: Record<PersonaLevel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  pro: "Pro",
};

export type PersonaLevelMeta = {
  id: PersonaLevel;
  label: string;
  shortDesc: string;
  susunRule: string;
  xpPerDrill: number;
  xpPerfectBonus: number;
  maxDistractors: number;
  patternHint: "always" | "toggle" | "hidden";
};

export const PERSONA_LEVEL_META: Record<PersonaLevel, PersonaLevelMeta> = {
  beginner: {
    id: "beginner",
    label: "Beginner",
    shortDesc: "Kalimat pendek & pola dasar (3–6 kata) untuk membangun refleks urutan kata.",
    susunRule: "Pola kalimat tampil langsung · pengecoh ringan (1–2 chip)",
    xpPerDrill: 10,
    xpPerfectBonus: 20,
    maxDistractors: 2,
    patternHint: "always",
  },
  intermediate: {
    id: "intermediate",
    label: "Intermediate",
    shortDesc: "Kalimat menengah (6–9 kata) dengan modal, keterangan waktu, dan perubahan bentuk.",
    susunRule: "Pola kalimat bisa dibuka jika perlu · pengecoh sedang (2–3 chip)",
    xpPerDrill: 15,
    xpPerfectBonus: 25,
    maxDistractors: 3,
    patternHint: "toggle",
  },
  pro: {
    id: "pro",
    label: "Pro",
    shortDesc: "Kalimat kompleks & bernuansa (10+ kata) dengan klausa anak dan konteks nyata.",
    susunRule: "Tanpa bocoran pola saat menyusun · pengecoh ketat (3–4 chip)",
    xpPerDrill: 20,
    xpPerfectBonus: 35,
    maxDistractors: 4,
    patternHint: "hidden",
  },
};

export function isPersonaLevel(value: string | null | undefined): value is PersonaLevel {
  return !!value && (PERSONA_LEVELS as readonly string[]).includes(value);
}

export function normalizePersonaLevel(value: string | null | undefined): PersonaLevel {
  if (isPersonaLevel(value)) return value;
  if (value === "junior") return "beginner";
  if (value === "mid") return "intermediate";
  if (value === "senior") return "pro";
  return DEFAULT_PERSONA_LEVEL;
}
