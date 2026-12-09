import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBuildThemes, isBuildTheme } from "@/lib/build";
import {
  PERSONA_LEVEL_LABEL,
  PERSONA_LEVEL_META,
  getActiveLevel,
  getActivePersona,
  isPersonaLevel,
} from "@/lib/persona";
import { BuildSession } from "@/components/build-session";

type Props = {
  searchParams: Promise<{ theme?: string; level?: string }>;
};

export default async function BuildPlayPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const persona = await getActivePersona(session.user.id);
  if (!persona) redirect("/dashboard");

  const { theme: themeRaw, level: levelRaw } = await searchParams;
  const theme = themeRaw && isBuildTheme(themeRaw, persona) ? themeRaw : "all";
  if (themeRaw && !isBuildTheme(themeRaw, persona)) redirect("/build");

  const savedLevel = await getActiveLevel(session.user.id, persona);
  const level = isPersonaLevel(levelRaw) ? levelRaw : savedLevel;
  const levelMeta = PERSONA_LEVEL_META[level];
  const meta = getBuildThemes(persona).find((item) => item.id === theme);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Link
        href="/build"
        className="text-sm text-[var(--muted)] hover:text-[var(--ink)]"
      >
        ← Lobby Susun
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-2xl tracking-tight text-[var(--ink)]">
          {meta?.titleId ?? "Sesi susun"}
        </h1>
        <span className="inline-flex items-center rounded-full border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-0.5 text-xs font-medium text-[var(--accent)]">
          {PERSONA_LEVEL_LABEL[level]}
        </span>
      </div>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {meta?.description ?? "Susun dulu, lalu ubah bentuk kalimat yang sama."}
      </p>
      <p className="mt-1 text-xs text-[var(--accent)]">{levelMeta.susunRule}</p>
      <div className="mt-8">
        <BuildSession theme={theme} level={level} />
      </div>
    </div>
  );
}
