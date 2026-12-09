"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PersonaId } from "@/lib/persona";
import {
  DEFAULT_PERSONA_LEVEL,
  PERSONA_LEVELS,
  PERSONA_LEVEL_META,
  type PersonaLevel,
} from "@/lib/persona-levels";

const CHOICES: {
  id: PersonaId;
  title: string;
  detail: string;
}[] = [
  {
    id: "it",
    title: "Kerja IT",
    detail: "Wawancara, standup, insiden, update manager, dan percakapan engineering.",
  },
  {
    id: "home",
    title: "Rumah",
    detail: "Keluarga, dapur, tetangga, sekolah, dan urusan sehari-hari di rumah.",
  },
  {
    id: "parent",
    title: "Parent",
    detail: "Susun kalimat orang tua kepada anak usia 3–6 tahun. Menu lain tetap mengikuti Rumah.",
  },
];

export function PersonaPicker() {
  const router = useRouter();
  const [level, setLevel] = useState<PersonaLevel>(DEFAULT_PERSONA_LEVEL);
  const [pending, setPending] = useState<PersonaId | null>(null);
  const [error, setError] = useState("");

  async function choose(persona: PersonaId) {
    setPending(persona);
    setError("");
    const response = await fetch("/api/persona", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ persona, level }),
    });
    if (!response.ok) {
      setPending(null);
      setError("Pilihan belum tersimpan. Coba lagi.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="dash-shell">
      <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <p className="text-xs uppercase tracking-[0.22em] text-[var(--accent)]">Dunia latihan</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight text-[var(--ink)] sm:text-5xl">
          Pilih persona &amp; level
        </h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--muted)]">
          Kerja IT dan Rumah mengubah seluruh latihan. Parent mengubah menu Susun; Latihan
          dan Review tetap mengikuti Rumah. Level Beginner, Intermediate, dan Pro menyesuaikan
          tingkat kesulitan soal Susun dan bisa diganti kapan saja.
        </p>

        <div className="mt-8">
          <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
            1. Pilih level awal
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Level awal">
            {PERSONA_LEVELS.map((id) => {
              const meta = PERSONA_LEVEL_META[id];
              const active = id === level;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={pending !== null}
                  onClick={() => setLevel(id)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border)] bg-[var(--surface)]/70 hover:border-[var(--accent)]"
                  }`}
                >
                  <span className="font-display text-xl text-[var(--ink)]">{meta.label}</span>
                  <span className="mt-1.5 block text-xs leading-relaxed text-[var(--muted)]">
                    {meta.shortDesc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <p className="mt-8 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
          2. Pilih persona
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {CHOICES.map((choice) => (
            <button
              key={choice.id}
              type="button"
              disabled={pending !== null}
              onClick={() => choose(choice.id)}
              className="rounded-3xl border border-[var(--border)] bg-[var(--surface)]/70 p-6 text-left transition hover:-translate-y-0.5 hover:border-[var(--accent)] disabled:opacity-60"
            >
              <span className="font-display text-3xl text-[var(--ink)]">{choice.title}</span>
              <span className="mt-3 block text-sm leading-relaxed text-[var(--muted)]">
                {choice.detail}
              </span>
              <span className="mt-5 inline-flex h-10 items-center rounded-full bg-[var(--accent)] px-4 text-sm font-medium text-[#06221e]">
                {pending === choice.id ? "Menyimpan…" : "Pakai dunia ini"}
              </span>
            </button>
          ))}
        </div>
        {error ? <p className="mt-4 text-sm text-[var(--danger)]">{error}</p> : null}
      </div>
    </div>
  );
}
