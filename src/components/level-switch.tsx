"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  PERSONA_LEVELS,
  PERSONA_LEVEL_LABEL,
  PERSONA_LEVEL_META,
  type PersonaLevel,
} from "@/lib/persona-levels";

type Props = {
  level: PersonaLevel;
  layout?: "bar" | "cards";
  countsByLevel?: Record<PersonaLevel, number>;
  onChanged?: (next: PersonaLevel) => void;
};

export function LevelSwitch({
  level,
  layout = "bar",
  countsByLevel,
  onChanged,
}: Props) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();
  const [pending, setPending] = useState<PersonaLevel | null>(null);
  const [error, setError] = useState("");

  const activeLevel = pending ?? level;
  const busy = pending !== null || isRefreshing;

  async function select(next: PersonaLevel) {
    if (next === activeLevel || busy) return;
    setPending(next);
    setError("");
    try {
      const response = await fetch("/api/persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ level: next }),
      });
      if (!response.ok) {
        setPending(null);
        setError("Level belum tersimpan. Coba lagi.");
        return;
      }
      onChanged?.(next);
      startTransition(() => {
        router.refresh();
      });
      setPending(null);
    } catch {
      setPending(null);
      setError("Koneksi gagal.");
    }
  }

  if (layout === "cards") {
    return (
      <div>
        <div className="grid gap-3 md:grid-cols-3" role="radiogroup" aria-label="Level kesulitan">
          {PERSONA_LEVELS.map((id) => {
            const meta = PERSONA_LEVEL_META[id];
            const active = id === activeLevel;
            const isSaving = pending === id;
            const count = countsByLevel?.[id];
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={busy}
                onClick={() => void select(id)}
                className={`flex flex-col rounded-2xl border p-4 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-60 ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-[var(--border)] bg-[var(--surface)]/70 hover:border-[var(--accent)]"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-display text-2xl text-[var(--ink)]">{meta.label}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      active
                        ? "bg-[var(--accent)] text-[#06221e]"
                        : "bg-[var(--surface-2)] text-[var(--muted)]"
                    }`}
                  >
                    {isSaving
                      ? "Menyimpan…"
                      : count !== undefined
                        ? `${count} pola`
                        : `+${meta.xpPerDrill} XP`}
                  </span>
                </span>
                <span className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                  {meta.shortDesc}
                </span>
                <span className="mt-3 text-[11px] font-medium text-[var(--accent)]">
                  {meta.susunRule}
                </span>
              </button>
            );
          })}
        </div>
        {error ? (
          <p className="mt-2 text-xs text-[var(--danger)]" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <div
        className="inline-flex h-9 items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1"
        role="group"
        aria-label="Level kesulitan"
      >
        {PERSONA_LEVELS.map((id) => {
          const active = id === activeLevel;
          return (
            <button
              key={id}
              type="button"
              disabled={busy}
              aria-pressed={active}
              onClick={() => void select(id)}
              className={`inline-flex h-7 items-center rounded-full px-3 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-60 ${
                active
                  ? "bg-[var(--accent)] font-medium text-[#06221e]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {PERSONA_LEVEL_LABEL[id]}
            </button>
          );
        })}
      </div>
      {error ? (
        <p className="text-xs text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
