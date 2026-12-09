import { prisma } from "@/lib/db";
import {
  DEFAULT_PERSONA_LEVEL,
  PERSONA_LEVELS,
  PERSONA_LEVEL_LABEL,
  PERSONA_LEVEL_META,
  isPersonaLevel,
  normalizePersonaLevel,
  type PersonaLevel,
  type PersonaLevelMeta,
} from "@/lib/persona-levels";

export {
  DEFAULT_PERSONA_LEVEL,
  PERSONA_LEVELS,
  PERSONA_LEVEL_LABEL,
  PERSONA_LEVEL_META,
  isPersonaLevel,
  normalizePersonaLevel,
  type PersonaLevel,
  type PersonaLevelMeta,
};

export const PERSONA_IDS = ["it", "home", "parent"] as const;
export type PersonaId = (typeof PERSONA_IDS)[number];

export const PERSONA_LABEL: Record<PersonaId, string> = {
  it: "Kerja IT",
  home: "Rumah",
  parent: "Parent",
};

export function isPersonaId(value: string | null | undefined): value is PersonaId {
  return !!value && (PERSONA_IDS as readonly string[]).includes(value);
}

export async function getActivePersona(userId: string): Promise<PersonaId | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { activePersona: true },
  });
  return isPersonaId(user?.activePersona) ? user.activePersona : null;
}

export async function setActivePersona(userId: string, persona: PersonaId) {
  await prisma.user.update({
    where: { id: userId },
    data: { activePersona: persona },
  });
}

export async function getActiveLevel(
  userId: string,
  persona: PersonaId,
): Promise<PersonaLevel> {
  const row = await prisma.learnerState.findUnique({
    where: { userId_persona: { userId, persona } },
    select: { level: true },
  });
  return normalizePersonaLevel(row?.level);
}

export async function setActiveLevel(
  userId: string,
  persona: PersonaId,
  level: PersonaLevel,
) {
  await prisma.learnerState.upsert({
    where: { userId_persona: { userId, persona } },
    create: { userId, persona, level },
    update: { level },
  });
}
