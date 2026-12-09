"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { BuildDrill, BuildSlot, BuildStep } from "@/types/build";
import { SpeakButton } from "@/components/speak-button";
import type { SlotReason } from "@/lib/build-explain";
import {
  DEFAULT_PERSONA_LEVEL,
  PERSONA_LEVEL_META,
  type PersonaLevel,
} from "@/lib/persona-levels";
import { speak } from "@/lib/tts";

type Chip = { id: string; text: string };

type Feedback = {
  correct: boolean;
  sentence: string;
  sentenceId: string;
  why: string;
  pattern: string;
  slots: BuildSlot[];
  reasons: SlotReason[];
};

type Summary = {
  drillsDone: number;
  wrongChecks: number;
  xpGained: number;
  xpTotal: number;
  streak: number;
  bestStreak: number;
};

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function chipsFor(step: BuildStep, maxDistractors: number): Chip[] {
  const distractors = step.distractors.slice(0, maxDistractors);
  const texts = [...step.tokens, ...distractors];
  return shuffle(texts.map((text, index) => ({ id: `${index}-${text}`, text })));
}

type Props = {
  theme?: string;
  level?: PersonaLevel;
};

export function BuildSession({ theme = "all", level = DEFAULT_PERSONA_LEVEL }: Props) {
  const levelMeta = PERSONA_LEVEL_META[level];
  const [sessionKey, setSessionKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<BuildDrill[]>([]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"assemble" | "transform">("assemble");
  const [bank, setBank] = useState<Chip[]>([]);
  const [placed, setPlaced] = useState<Chip[]>([]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [showPatternHint, setShowPatternHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrongChecks, setWrongChecks] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);

  const drill = items[index] ?? null;
  const step: BuildStep | null = drill
    ? phase === "assemble"
      ? drill.assemble
      : drill.transform
    : null;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchSession() {
      try {
        const res = await fetch("/api/build/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ theme, level }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error ?? "Gagal memuat sesi.");
          setItems([]);
          setLoading(false);
          return;
        }
        const nextItems = data.items as BuildDrill[];
        setItems(nextItems);
        setIndex(0);
        setPhase("assemble");
        setWrongChecks(0);
        setSummary(null);
        setFeedback(null);
        setShowPatternHint(false);
        setPlaced([]);
        setBank(
          nextItems[0]
            ? chipsFor(nextItems[0].assemble, levelMeta.maxDistractors)
            : [],
        );
        setError(null);
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setError("Koneksi gagal.");
      } finally {
        if (active) {
          setBusy(false);
          setLoading(false);
        }
      }
    }

    void fetchSession();
    return () => {
      active = false;
      controller.abort();
    };
  }, [theme, level, levelMeta.maxDistractors, sessionKey]);

  function restartSession() {
    setLoading(true);
    setBusy(false);
    setError(null);
    setSummary(null);
    setFeedback(null);
    setShowPatternHint(false);
    setPlaced([]);
    setBank([]);
    setSessionKey((key) => key + 1);
  }

  const progressLabel = useMemo(() => {
    if (!items.length) return "";
    return `${index + 1} / ${items.length}`;
  }, [index, items.length]);

  function placeChip(chip: Chip) {
    if (busy || feedback?.correct) return;
    setFeedback(null);
    setBank((prev) => prev.filter((c) => c.id !== chip.id));
    setPlaced((prev) => [...prev, chip]);
  }

  function unplaceChip(chip: Chip) {
    if (busy || feedback?.correct) return;
    setFeedback(null);
    setPlaced((prev) => prev.filter((c) => c.id !== chip.id));
    setBank((prev) => [...prev, chip]);
  }

  function resetPlaced() {
    if (busy || feedback?.correct || placed.length === 0) return;
    setFeedback(null);
    setBank((prev) => [...prev, ...placed]);
    setPlaced([]);
  }

  async function finish(drillsDone: number, misses: number) {
    try {
      const res = await fetch("/api/build/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drillsDone,
          wrongChecks: misses,
          perfect: misses === 0,
          level,
        }),
      });
      const data = await res.json();
      setSummary({
        drillsDone,
        wrongChecks: misses,
        xpGained: data.xpGained ?? 0,
        xpTotal: data.xpTotal ?? 0,
        streak: data.streak ?? 0,
        bestStreak: data.bestStreak ?? 0,
      });
    } catch {
      setSummary({
        drillsDone,
        wrongChecks: misses,
        xpGained: 0,
        xpTotal: 0,
        streak: 0,
        bestStreak: 0,
      });
    } finally {
      setBusy(false);
    }
  }

  function goNext(fromPhase: "assemble" | "transform", misses: number) {
    if (!drill || busy) return;
    if (fromPhase === "assemble") {
      setPhase("transform");
      setFeedback(null);
      setShowPatternHint(false);
      setPlaced([]);
      setBank(chipsFor(drill.transform, levelMeta.maxDistractors));
      return;
    }
    const isLast = index >= items.length - 1;
    if (isLast) {
      setBusy(true);
      void finish(items.length, misses);
      return;
    }
    const next = items[index + 1];
    setIndex(index + 1);
    setPhase("assemble");
    setFeedback(null);
    setShowPatternHint(false);
    setPlaced([]);
    setBank(chipsFor(next.assemble, levelMeta.maxDistractors));
  }

  async function onCheck() {
    if (!drill || !step || busy || placed.length === 0) return;
    const tokens = placed.map((chip) => chip.text);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/build/attempt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drillId: drill.id,
          step: phase,
          tokens,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memeriksa.");
        return;
      }
      const fb: Feedback = {
        correct: data.correct,
        sentence: data.sentence,
        sentenceId: data.sentenceId,
        why: data.why,
        pattern: data.pattern,
        slots: data.slots,
        reasons: data.reasons ?? [],
      };
      setFeedback(fb);
      if (!data.correct) {
        setWrongChecks((count) => count + 1);
      }
      if (data.correct) {
        speak(data.sentence);
      }
    } catch {
      setError("Koneksi gagal.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-[var(--muted)]">Menyiapkan kalimat…</p>;
  }

  if (error && items.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
        <button
          type="button"
          onClick={restartSession}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--ink)] hover:border-[var(--accent)]"
        >
          Coba lagi
        </button>
      </div>
    );
  }

  if (summary) {
    return (
      <section className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-5 py-6">
        <p className="text-xs uppercase tracking-wide text-[var(--accent)]">
          Level {levelMeta.label}
        </p>
        <h2 className="mt-1 font-display text-2xl text-[var(--ink)]">Sesi selesai</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {summary.drillsDone} kalimat disusun.
          {summary.wrongChecks === 0
            ? " Semua benar pada percobaan pertama."
            : ` ${summary.wrongChecks} langkah perlu diperbaiki dulu.`}
        </p>
        <dl className="mt-6 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs uppercase tracking-wide text-[var(--muted)]">XP sesi</dt>
            <dd className="mt-1 text-xl font-semibold text-[var(--accent)]">+{summary.xpGained}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-[var(--muted)]">Streak</dt>
            <dd className="mt-1 text-xl font-semibold text-[var(--ink)]">{summary.streak} hari</dd>
          </div>
        </dl>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={restartSession}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[#06221e] hover:bg-[var(--accent-hover)]"
          >
            Latihan lagi
          </button>
          <Link
            href="/build"
            className="rounded-md border border-[var(--border)] px-4 py-2 text-sm text-[var(--ink)] hover:border-[var(--accent)]"
          >
            Kembali ke lobby
          </Link>
        </div>
      </section>
    );
  }

  if (!drill || !step) return null;

  return (
    <section>
      <div className="flex items-center justify-between text-xs uppercase tracking-wide text-[var(--muted)]">
        <span>{progressLabel}</span>
        <span>{phase === "assemble" ? "Susun" : step.command}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
        <div
          className="h-full bg-[var(--accent)]"
          style={{ width: `${(index / items.length) * 100}%` }}
        />
      </div>

      <p className="mt-6 text-sm text-[var(--muted)]">Arti</p>
      <p className="mt-1 text-lg text-[var(--ink)]">{drill.meaningId}</p>
      {levelMeta.patternHint === "always" ? (
        <p className="mt-3 text-xs text-[var(--accent)]">{step.pattern || drill.pattern}</p>
      ) : levelMeta.patternHint === "toggle" ? (
        <div className="mt-3">
          {showPatternHint ? (
            <p className="text-xs text-[var(--accent)]">{step.pattern || drill.pattern}</p>
          ) : (
            <button
              type="button"
              onClick={() => setShowPatternHint(true)}
              className="text-xs text-[var(--muted)] underline decoration-dotted underline-offset-4 hover:text-[var(--accent)]"
            >
              Lihat petunjuk pola
            </button>
          )}
        </div>
      ) : (
        <p className="mt-3 text-xs text-[var(--muted)]">
          Mode Pro · susun langsung tanpa petunjuk pola
        </p>
      )}

      {phase === "transform" && step.commandId ? (
        <p className="mt-4 rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2 text-sm text-[var(--ink)]">
          {step.commandId}
          {step.command ? ` · ${step.command}` : ""}
        </p>
      ) : (
        <p className="mt-4 text-sm text-[var(--muted)]">Susun chip menjadi kalimat English.</p>
      )}

      <div className="mt-4 min-h-16 rounded-md border border-dashed border-[var(--border)] bg-[var(--surface)] px-3 py-3">
        {placed.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Ketuk chip di bawah.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {placed.map((chip) => (
              <li key={chip.id}>
                <button
                  type="button"
                  onClick={() => unplaceChip(chip)}
                  className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-[#06221e]"
                >
                  {chip.text}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ul className="mt-4 flex flex-wrap gap-2">
        {bank.map((chip) => (
          <li key={chip.id}>
            <button
              type="button"
              onClick={() => placeChip(chip)}
              className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--ink)] hover:border-[var(--accent)]"
            >
              {chip.text}
            </button>
          </li>
        ))}
      </ul>

      {error ? (
        <p className="mt-4 text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}

      {feedback ? (
        <div
          className={`mt-5 rounded-md border px-4 py-3 text-sm ${
            feedback.correct
              ? "border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success-ink)]"
              : "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--ink)]"
          }`}
        >
          <p className="font-medium">
            {feedback.correct ? "Benar." : "Hampir. Lihat fungsi tiap bagian."}
          </p>
          <p className="mt-2">{feedback.sentence}</p>
          <p className="mt-1 text-[var(--muted)]">{feedback.sentenceId}</p>
          <p className="mt-2">{feedback.why}</p>
          <p className="mt-2 text-xs uppercase tracking-wide text-[var(--accent)]">
            {feedback.pattern}
          </p>
          <ul className="mt-3 space-y-2">
            {feedback.reasons.map((reason, idx) => (
              <li key={`${reason.roleId}-${reason.text}-${idx}`}>
                <span className="font-medium text-[var(--ink)]">
                  {reason.roleId}: {reason.text}.
                </span>{" "}
                <span className="text-[var(--muted)]">{reason.becauseId}</span>
              </li>
            ))}
          </ul>
          {feedback.correct ? (
            <div className="mt-3">
              <SpeakButton text={feedback.sentence} />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        {feedback?.correct ? (
          <button
            type="button"
            onClick={() => goNext(phase, wrongChecks)}
            disabled={busy}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[#06221e] hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            Lanjut
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void onCheck()}
              disabled={busy || placed.length === 0}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[#06221e] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              Cek
            </button>
            {placed.length > 0 ? (
              <button
                type="button"
                onClick={resetPlaced}
                disabled={busy}
                className="rounded-md border border-[var(--border)] px-4 py-2 text-sm text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--ink)] disabled:opacity-50"
              >
                Bersihkan
              </button>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
