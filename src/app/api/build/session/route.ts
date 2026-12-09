import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { BUILD_SESSION_SIZE, buildSession, isBuildTheme } from "@/lib/build";
import {
  getActiveLevel,
  getActivePersona,
  isPersonaLevel,
  type PersonaLevel,
} from "@/lib/persona";

const bodySchema = z.object({
  theme: z.string().optional().default("all"),
  level: z.string().optional(),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const persona = await getActivePersona(session.user.id);
  if (!persona) {
    return NextResponse.json({ error: "Pilih persona dulu." }, { status: 409 });
  }

  let theme = "all";
  let level: PersonaLevel = await getActiveLevel(session.user.id, persona);
  try {
    const json = await request.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success || !isBuildTheme(parsed.data.theme, persona)) {
      return NextResponse.json({ error: "Tema tidak dikenal." }, { status: 404 });
    }
    theme = parsed.data.theme;
    if (parsed.data.level !== undefined) {
      if (!isPersonaLevel(parsed.data.level)) {
        return NextResponse.json({ error: "Level tidak dikenal." }, { status: 400 });
      }
      level = parsed.data.level;
    }
  } catch {
    // empty body uses every theme and active level
  }

  const items = buildSession(persona, theme, BUILD_SESSION_SIZE, level);
  if (items.length === 0) {
    return NextResponse.json({ error: "Tidak ada latihan untuk tema ini." }, { status: 404 });
  }

  return NextResponse.json({
    items,
    theme,
    level,
    sessionSize: Math.min(BUILD_SESSION_SIZE, items.length),
  });
}
