import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  getActiveLevel,
  getActivePersona,
  isPersonaId,
  isPersonaLevel,
  setActiveLevel,
  setActivePersona,
} from "@/lib/persona";

const bodySchema = z.object({
  persona: z.string().optional(),
  level: z.string().optional(),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.persona && !parsed.data.level)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  let activePersona = await getActivePersona(session.user.id);

  if (parsed.data.persona !== undefined) {
    if (!isPersonaId(parsed.data.persona)) {
      return NextResponse.json({ error: "Persona tidak dikenal." }, { status: 400 });
    }
    await setActivePersona(session.user.id, parsed.data.persona);
    activePersona = parsed.data.persona;
  }

  if (parsed.data.level !== undefined) {
    if (!activePersona) {
      return NextResponse.json({ error: "Pilih persona dulu." }, { status: 409 });
    }
    if (!isPersonaLevel(parsed.data.level)) {
      return NextResponse.json({ error: "Level tidak dikenal." }, { status: 400 });
    }
    await setActiveLevel(session.user.id, activePersona, parsed.data.level);
  }

  const level = activePersona
    ? await getActiveLevel(session.user.id, activePersona)
    : null;

  return NextResponse.json({ persona: activePersona, level });
}
