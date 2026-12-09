import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSession,
  countDrillsByLevel,
  countDrillsByTheme,
  getBuildDrills,
  getBuildThemes,
  tokensMatch,
} from "./build";
import { PERSONA_IDS, type PersonaId } from "./persona";
import {
  PERSONA_LEVELS,
  PERSONA_LEVEL_META,
  isPersonaLevel,
  normalizePersonaLevel,
} from "./persona-levels";

test("persona level normalization maps legacy and invalid values safely", () => {
  assert.equal(normalizePersonaLevel("beginner"), "beginner");
  assert.equal(normalizePersonaLevel("intermediate"), "intermediate");
  assert.equal(normalizePersonaLevel("pro"), "pro");
  assert.equal(normalizePersonaLevel("junior"), "beginner");
  assert.equal(normalizePersonaLevel("mid"), "intermediate");
  assert.equal(normalizePersonaLevel("senior"), "pro");
  assert.equal(normalizePersonaLevel("unknown"), "beginner");
  assert.equal(normalizePersonaLevel(null), "beginner");
  assert.equal(isPersonaLevel("pro"), true);
  assert.equal(isPersonaLevel("mid"), false);
});

test("difficulty rules strictly scale from beginner to intermediate to pro", () => {
  const b = PERSONA_LEVEL_META.beginner;
  const i = PERSONA_LEVEL_META.intermediate;
  const p = PERSONA_LEVEL_META.pro;

  assert.ok(b.maxDistractors < i.maxDistractors && i.maxDistractors < p.maxDistractors);
  assert.ok(b.xpPerDrill < i.xpPerDrill && i.xpPerDrill < p.xpPerDrill);
  assert.ok(b.xpPerfectBonus < i.xpPerfectBonus && i.xpPerfectBonus < p.xpPerfectBonus);
  assert.equal(b.patternHint, "always");
  assert.equal(i.patternHint, "toggle");
  assert.equal(p.patternHint, "hidden");
});

test("every persona and every theme has drills for beginner, intermediate, and pro", () => {
  for (const persona of PERSONA_IDS) {
    const levelCounts = countDrillsByLevel(persona);
    for (const level of PERSONA_LEVELS) {
      assert.ok(
        levelCounts[level] > 0,
        `Persona ${persona} missing drills for level ${level}`,
      );
      const themeCounts = countDrillsByTheme(persona, level);
      assert.equal(themeCounts.all, levelCounts[level]);

      for (const theme of getBuildThemes(persona)) {
        assert.ok(
          (themeCounts[theme.id] ?? 0) > 0,
          `Persona ${persona} theme ${theme.id} has 0 drills at level ${level}`,
        );
      }
    }
  }
});

test("all drills across all personas pass structural and distractor integrity checks", () => {
  for (const persona of PERSONA_IDS as readonly PersonaId[]) {
    const drills = getBuildDrills(persona);
    const seenIds = new Set<string>();

    for (const drill of drills) {
      assert.ok(!seenIds.has(drill.id), `Duplicate drill id ${drill.id} in ${persona}`);
      seenIds.add(drill.id);
      assert.ok(
        isPersonaLevel(drill.level),
        `Invalid drill level ${drill.level} on ${drill.id}`,
      );
      assert.ok(drill.meaningId.trim().length >= 3, `Empty meaningId on ${drill.id}`);

      for (const [stepName, step] of [
        ["assemble", drill.assemble],
        ["transform", drill.transform],
      ] as const) {
        assert.ok(step.tokens.length >= 2, `${drill.id}.${stepName} has too few tokens`);
        assert.ok(step.slots.length >= 1, `${drill.id}.${stepName} has empty slots`);

        const joined = step.tokens.join(" ").toLowerCase();
        const normalizedSentence = step.sentence
          .trim()
          .replace(/[.?!]+$/g, "")
          .replace(/,/g, "")
          .toLowerCase();
        assert.equal(
          joined,
          normalizedSentence,
          `${drill.id}.${stepName} tokens do not match sentence`,
        );

        const tokenSet = new Set(step.tokens.map((t) => t.toLowerCase()));
        for (const distractor of step.distractors) {
          assert.ok(
            !tokenSet.has(distractor.toLowerCase()),
            `${drill.id}.${stepName} distractor "${distractor}" collides with token`,
          );
        }
      }
    }
  }
});

test("buildSession strictly filters by persona, theme, and level", () => {
  for (const persona of PERSONA_IDS) {
    const themes = getBuildThemes(persona);
    const sampleTheme = themes[1]?.id ?? "all";
    for (const level of PERSONA_LEVELS) {
      const sessionAll = buildSession(persona, "all", 8, level);
      assert.ok(sessionAll.length > 0 && sessionAll.length <= 8);
      for (const drill of sessionAll) {
        assert.equal(drill.level, level);
      }

      const sessionTheme = buildSession(persona, sampleTheme, 8, level);
      assert.ok(sessionTheme.length > 0);
      for (const drill of sessionTheme) {
        assert.equal(drill.theme, sampleTheme);
        assert.equal(drill.level, level);
      }
    }
  }
});

test("tokensMatch checks exact order and length", () => {
  assert.equal(tokensMatch(["I", "work"], ["I", "work"]), true);
  assert.equal(tokensMatch(["work", "I"], ["I", "work"]), false);
  assert.equal(tokensMatch(["I"], ["I", "work"]), false);
});
