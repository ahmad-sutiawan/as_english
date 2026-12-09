import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { BuildThemeList } from "@/components/build-theme-list";
import { LevelSwitch } from "@/components/level-switch";
import {
  BUILD_SESSION_SIZE,
  countDrillsByLevel,
  countDrillsByTheme,
  getBuildThemes,
  getOrCreateBuildStats,
} from "@/lib/build";
import {
  PERSONA_LABEL,
  PERSONA_LEVEL_LABEL,
  PERSONA_LEVEL_META,
  getActiveLevel,
  getActivePersona,
} from "@/lib/persona";
import { getLearnerState } from "@/lib/memory";
import { LobbyFrame, StatTile } from "@/components/lobby-frame";

export default async function BuildLobbyPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const persona = await getActivePersona(session.user.id);
  if (!persona) redirect("/dashboard");

  const level = await getActiveLevel(session.user.id, persona);
  const levelMeta = PERSONA_LEVEL_META[level];

  const stats = await getOrCreateBuildStats(session.user.id, persona);
  const learner = await getLearnerState(session.user.id, persona);
  const locked = persona === "it" && !learner.placementPassed;
  const counts = countDrillsByTheme(persona, level);
  const countsByLevel = countDrillsByLevel(persona);
  const [featured, ...themes] = getBuildThemes(persona);

  return (
    <LobbyFrame
      kicker={`Konstruksi · ${PERSONA_LABEL[persona]}`}
      title="Susun kalimat"
      lede="Susun chip dari awal, lalu ubah kalimat yang sama. Pilih level Beginner, Intermediate, atau Pro untuk menyesuaikan panjang kalimat, pengecoh, dan petunjuk pola."
    >
      <section className="grid gap-3 sm:grid-cols-3">
        <StatTile label="XP" value={String(stats.xp)} hint="Jalur Susun" />
        <StatTile label="Streak" value={String(stats.streak)} hint="Hari beruntun" />
        <StatTile
          label={`Pola ${PERSONA_LEVEL_LABEL[level]}`}
          value={String(counts.all)}
          hint={`Dari ${countsByLevel.beginner + countsByLevel.intermediate + countsByLevel.pro} total bank`}
        />
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--ink)]">Level kesulitan</h2>
          <p className="text-xs text-[var(--muted)]">
            Berlaku untuk persona {PERSONA_LABEL[persona]}
          </p>
        </div>
        <div className="mt-3">
          <LevelSwitch level={level} layout="cards" countsByLevel={countsByLevel} />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold text-[var(--ink)]">
          Tema percakapan · {PERSONA_LEVEL_LABEL[level]}
        </h2>
        <BuildThemeList
          locked={locked}
          level={level}
          featured={{
            id: featured.id,
            titleId: featured.titleId,
            description: featured.description,
            count: counts[featured.id] ?? 0,
          }}
          themes={themes.map((theme) => ({
            id: theme.id,
            titleId: theme.titleId,
            description: theme.description,
            count: counts[theme.id] ?? 0,
          }))}
        />
      </section>

      <p className="mt-8 text-sm text-[var(--muted)]">
        Sesi {levelMeta.label} memakai sampai {BUILD_SESSION_SIZE} kalimat dari tema itu. +
        {levelMeta.xpPerDrill} XP per kalimat selesai, +{levelMeta.xpPerfectBonus} XP jika
        seluruh sesi benar pada percobaan pertama.
      </p>
    </LobbyFrame>
  );
}
