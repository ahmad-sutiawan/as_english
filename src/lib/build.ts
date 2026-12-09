import { readFileSync } from "fs";
import path from "path";
import { prisma } from "@/lib/db";
import { jakartaDateKey } from "@/lib/quick";
import type { BuildDrill, BuildStep } from "@/types/build";
import {
  DEFAULT_PERSONA_LEVEL,
  PERSONA_LEVELS,
  PERSONA_LEVEL_META,
  normalizePersonaLevel,
  type PersonaId,
  type PersonaLevel,
} from "@/lib/persona";

export const BUILD_SESSION_SIZE = 8;
export const BUILD_XP_DRILL = 10;
export const BUILD_XP_PERFECT_BONUS = 20;

export const IT_BUILD_THEMES = [
  {
    id: "all",
    titleId: "Semua tema",
    description: "Acak dari seluruh bank kalimat, dasar sampai percakapan kerja.",
  },
  {
    id: "tobe",
    titleId: "To be",
    description: "Am, is, are, was, dan were. Susun seluruh chip dari awal.",
  },
  {
    id: "dasar",
    titleId: "Dasar",
    description: "Urutan kata, be, tempat, waktu, lalu negatif atau pertanyaan.",
  },
  {
    id: "standup",
    titleId: "Standup",
    description: "Blocker, ETA, dan minta bantuan di sync harian.",
  },
  {
    id: "incident",
    titleId: "Insiden",
    description: "Severity, mitigasi, bridge, dan pemulihan layanan.",
  },
  {
    id: "manager",
    titleId: "Update manager",
    description: "Status, risiko, anggaran, dan minta keputusan.",
  },
  {
    id: "code-review",
    titleId: "Code review",
    description: "Komentar, tes, dan saran di pull request.",
  },
  {
    id: "one-on-one",
    titleId: "1:1",
    description: "Kepemilikan, coaching, dan umpan balik.",
  },
  {
    id: "interview",
    titleId: "Wawancara",
    description: "Jawaban singkat behavioral dan teknis.",
  },
  {
    id: "slack",
    titleId: "Slack dan email",
    description: "Balasan, nada, pemilik tugas, dan menutup thread.",
  },
  {
    id: "presentation",
    titleId: "Presentasi",
    description: "Pembuka, demo, slide, dan sesi tanya jawab.",
  },
  {
    id: "postmortem",
    titleId: "Postmortem",
    description: "Dampak, timeline, akar masalah, dan tindak lanjut.",
  },
  {
    id: "vendor",
    titleId: "Lintas tim",
    description: "Deadline vendor, scope, dan dorongan yang sopan.",
  },
  {
    id: "negotiation",
    titleId: "Negosiasi",
    description: "Tawaran, gaji, tanggal mulai, dan counter-offer.",
  },
  {
    id: "meeting",
    titleId: "Rapat",
    description: "Agenda, keputusan, notulen, dan tindak lanjut.",
  },
  {
    id: "small-talk",
    titleId: "Obrolan ringan",
    description: "Sapaan kantor, makan siang, dan kabar singkat.",
  },
  {
    id: "phone",
    titleId: "Telepon",
    description: "Membuka panggilan, koneksi, dan janji menelepon balik.",
  },
  {
    id: "clarification",
    titleId: "Klarifikasi",
    description: "Meminta ulang, memastikan arti, dan merangkum keputusan.",
  },
  {
    id: "troubleshooting",
    titleId: "Pemecahan masalah",
    description: "Log, error, hotfix, dan dugaan penyebab.",
  },
  {
    id: "onboarding",
    titleId: "Onboarding",
    description: "Akses, buddy, minggu pertama, dan shadowing.",
  },
  {
    id: "release",
    titleId: "Rilis",
    description: "Jendela deploy, freeze, rollback, dan changelog.",
  },
  {
    id: "estimation",
    titleId: "Estimasi",
    description: "Poin, buffer, dan memotong scope.",
  },
  {
    id: "customer",
    titleId: "Pelanggan",
    description: "Status, keterlambatan, dan solusi sementara.",
  },
  {
    id: "handover",
    titleId: "Serah terima",
    description: "Cuti, pemilik baru, dan runbook.",
  },
  {
    id: "retro",
    titleId: "Retro",
    description: "Yang lancar, yang macet, dan tindakan tim.",
  },
  {
    id: "pairing",
    titleId: "Pairing",
    description: "Driver, navigator, dan belajar bareng.",
  },
  {
    id: "security",
    titleId: "Keamanan",
    description: "Kunci, phishing, MFA, dan review akses.",
  },
  {
    id: "escalation",
    titleId: "Eskalasi",
    description: "Kapan naik, siapa pemilik, dan urgensi.",
  },
  {
    id: "documentation",
    titleId: "Dokumentasi",
    description: "Runbook, ADR, dan catatan yang ketinggalan.",
  },
  {
    id: "direksi",
    titleId: "Direksi",
    description: "Hasil, risiko, dan keputusan untuk Direksi, tanpa jargon.",
  },
  {
    id: "sprint",
    titleId: "Sprint",
    description: "Komitmen, sisa pekerjaan, potong scope, dan kesiapan demo.",
  },
  {
    id: "tiket",
    titleId: "Tiket",
    description: "Terima tiket, penyebab singkat, solusi sementara, dan ETA.",
  },
  {
    id: "basis-data",
    titleId: "Basis data",
    description: "Migrasi, backup, query lambat, dan kunci tabel.",
  },
  {
    id: "monitoring",
    titleId: "Monitoring",
    description: "Alert, ambang, noise, dan dashboard.",
  },
  {
    id: "integrasi",
    titleId: "Integrasi",
    description: "Kontrak API, timeout, retry, dan perubahan yang memecah klien.",
  },
  {
    id: "perubahan",
    titleId: "Perubahan",
    description: "Jendela perubahan, dampak, persetujuan, dan pemilik rollback.",
  },
  {
    id: "kapasitas",
    titleId: "Kapasitas",
    description: "Beban, skala, sisa kapasitas, dan biaya.",
  },
  {
    id: "akses",
    titleId: "Akses",
    description: "Hak minimum, masa berlaku, dan persetujuan akses.",
  },
  {
    id: "usulan",
    titleId: "Usulan teknis",
    description: "Masalah, opsi, rekomendasi, dan tradeoff.",
  },
] as const;

export const HOME_BUILD_THEMES = [
  {
    id: "all",
    titleId: "Semua tema",
    description: "Acak dari seluruh bank kalimat rumah, dasar sampai percakapan keluarga.",
  },
  {
    id: "tobe",
    titleId: "To be",
    description: "Am, is, are, was, dan were untuk kegiatan rumah. Susun seluruh chip dari awal.",
  },
  {
    id: "dasar",
    titleId: "Dasar",
    description: "Urutan kata untuk kegiatan rumah: masak, bersih-bersih, dan waktu.",
  },
  {
    id: "pagi",
    titleId: "Rencana pagi",
    description: "Jadwal sekolah, sarapan, dan siapa yang mengantar.",
  },
  {
    id: "darurat",
    titleId: "Darurat rumah",
    description: "Bocor, listrik mati, dan kabar yang tenang.",
  },
  {
    id: "kabar",
    titleId: "Kabar keluarga",
    description: "Status, risiko, dan minta keputusan ke pasangan atau orang tua.",
  },
  {
    id: "pesan",
    titleId: "Pesan",
    description: "Chat ke keluarga, tetangga, atau pemilik rumah.",
  },
  {
    id: "rencana",
    titleId: "Rencana",
    description: "Liburan, renovasi, dan menjelaskan langkahnya.",
  },
  {
    id: "umpan-balik",
    titleId: "Umpan balik",
    description: "Masukan sopan soal tugas rumah dan pekerjaan rumah tangga.",
  },
  {
    id: "tetangga",
    titleId: "Tetangga",
    description: "Sekolah, tukang, dan batas yang sopan.",
  },
  {
    id: "obrolan",
    titleId: "Obrolan",
    description: "Pasangan, anak, dan orang tua.",
  },
  {
    id: "belanja",
    titleId: "Belanja",
    description: "Daftar belanja, pasar, dan anggaran harian.",
  },
  {
    id: "perbaikan",
    titleId: "Perbaikan",
    description: "Keran, lampu, dan memanggil tukang.",
  },
  {
    id: "anggaran",
    titleId: "Anggaran",
    description: "Tagihan, tabungan, dan keputusan belanja.",
  },
  {
    id: "cerita",
    titleId: "Cerita",
    description: "Menceritakan kejadian di rumah dengan urutan yang jelas.",
  },
  {
    id: "cara-kerja",
    titleId: "Cara kerja",
    description: "Menjelaskan alat rumah dan langkah memasak.",
  },
  {
    id: "masak",
    titleId: "Masak",
    description: "Menu, bahan, dan giliran dapur.",
  },
  {
    id: "sekolah",
    titleId: "Sekolah",
    description: "PR, antar jemput, dan kabar ke guru.",
  },
  {
    id: "kesehatan",
    titleId: "Kesehatan",
    description: "Demam, obat, dan janji ke klinik.",
  },
  {
    id: "tamu",
    titleId: "Tamu",
    description: "Menjamu, kamar, dan waktu pulang.",
  },
  {
    id: "akhir-pekan",
    titleId: "Akhir pekan",
    description: "Istirahat, jalan-jalan, dan rencana Minggu.",
  },
] as const;

export const PARENT_BUILD_THEMES = [
  {
    id: "all",
    titleId: "Semua tema",
    description: "Acak dari seluruh percakapan orang tua dengan anak usia 3–6 tahun.",
  },
  {
    id: "bangun",
    titleId: "Bangun pagi",
    description: "Gigi, pakaian, dan bersiap sebelum keluar kamar.",
  },
  {
    id: "makan",
    titleId: "Makan",
    description: "Tangan, sendok, dan duduk bersama di meja.",
  },
  {
    id: "main",
    titleId: "Main dan berbagi",
    description: "Giliran, mainan, dan bermain bersama teman.",
  },
  {
    id: "perasaan",
    titleId: "Perasaan",
    description: "Tenang, marah, sedih, dan kata-kata untuk perasaan besar.",
  },
  {
    id: "aturan",
    titleId: "Aturan lembut",
    description: "Jalan, suara, dan batas yang menjaga anak tetap aman.",
  },
  {
    id: "tidur",
    titleId: "Tidur",
    description: "Piama, cerita, dan lampu yang dimatikan pelan-pelan.",
  },
  {
    id: "berangkat",
    titleId: "Berangkat",
    description: "Tas, antar ke sekolah, dan jemput sore hari.",
  },
  {
    id: "jalan",
    titleId: "Jalan-jalan",
    description: "Pasar, taman, dan tetap dekat saat berjalan.",
  },
  {
    id: "sakit",
    titleId: "Sakit",
    description: "Demam, istirahat, air, dan menemani sampai reda.",
  },
  {
    id: "pujian",
    titleId: "Pujian",
    description: "Usaha, giliran, dan kata baik yang diperhatikan.",
  },
  {
    id: "tolong",
    titleId: "Minta tolong",
    description: "Bantuan kecil di rumah yang anak bisa ikut kerjakan.",
  },
] as const;

export type BuildTheme = {
  id: string;
  titleId: string;
  description: string;
};

export function getBuildThemes(persona: PersonaId): readonly BuildTheme[] {
  if (persona === "home") return HOME_BUILD_THEMES;
  if (persona === "parent") return PARENT_BUILD_THEMES;
  return IT_BUILD_THEMES;
}

function drillsPath(persona: PersonaId) {
  const base = path.join(process.cwd(), "content");
  if (persona === "home") return path.join(base, "home", "build", "drills.json");
  if (persona === "parent") return path.join(base, "parent", "build", "drills.json");
  return path.join(base, "build", "drills.json");
}

function readDrills(persona: PersonaId): BuildDrill[] {
  const raw = readFileSync(drillsPath(persona), "utf-8");
  return JSON.parse(raw) as BuildDrill[];
}

export function getBuildDrills(persona: PersonaId): BuildDrill[] {
  return readDrills(persona);
}

/** Parent practice uses the Rumah bank, so its placement gate uses those Dasar drills. */
export function getPlacementDrills(persona: PersonaId): BuildDrill[] {
  const source = persona === "parent" ? "home" : persona;
  return getBuildDrills(source)
    .filter((drill) => drill.theme === "dasar")
    .slice(0, 12);
}

export function getBuildDrill(id: string, persona: PersonaId): BuildDrill | null {
  return readDrills(persona).find((d) => d.id === id) ?? null;
}

export function tokensMatch(given: string[], expected: string[]): boolean {
  if (given.length !== expected.length) return false;
  return given.every((token, index) => token === expected[index]);
}

export function stepFor(drill: BuildDrill, step: "assemble" | "transform"): BuildStep {
  return step === "assemble" ? drill.assemble : drill.transform;
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function yesterdayJakartaKey(todayKey: string): string {
  const [y, m, day] = todayKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day, 5, 0, 0));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return jakartaDateKey(dt);
}

export function isBuildTheme(theme: string, persona: PersonaId): boolean {
  return getBuildThemes(persona).some((item) => item.id === theme);
}

export function countDrillsByTheme(
  persona: PersonaId,
  level?: PersonaLevel,
): Record<string, number> {
  const counts: Record<string, number> = { all: 0 };
  for (const drill of getBuildDrills(persona)) {
    if (level && normalizePersonaLevel(drill.level) !== level) continue;
    counts.all += 1;
    counts[drill.theme] = (counts[drill.theme] ?? 0) + 1;
  }
  return counts;
}

export function countDrillsByLevel(persona: PersonaId): Record<PersonaLevel, number> {
  const counts: Record<PersonaLevel, number> = {
    beginner: 0,
    intermediate: 0,
    pro: 0,
  };
  for (const drill of getBuildDrills(persona)) {
    const lvl = normalizePersonaLevel(drill.level);
    if ((PERSONA_LEVELS as readonly string[]).includes(lvl)) {
      counts[lvl] += 1;
    }
  }
  return counts;
}

export function buildSession(
  persona: PersonaId,
  theme = "all",
  size = BUILD_SESSION_SIZE,
  level?: PersonaLevel,
): BuildDrill[] {
  const drills = getBuildDrills(persona);
  const byTheme =
    theme === "all" ? drills : drills.filter((drill) => drill.theme === theme);
  const pool = level
    ? byTheme.filter((drill) => normalizePersonaLevel(drill.level) === level)
    : byTheme;
  const effectivePool = pool.length > 0 ? pool : byTheme;
  return shuffle(effectivePool).slice(0, size);
}

export async function getOrCreateBuildStats(userId: string, persona: PersonaId) {
  return prisma.buildStats.upsert({
    where: { userId_persona: { userId, persona } },
    create: { userId, persona },
    update: {},
  });
}

export type CompleteBuildResult = {
  xpGained: number;
  xpTotal: number;
  streak: number;
  bestStreak: number;
};

export async function completeBuildSession(
  userId: string,
  persona: PersonaId,
  opts: { drillsDone: number; perfect: boolean; level?: PersonaLevel },
): Promise<CompleteBuildResult> {
  const levelMeta = PERSONA_LEVEL_META[opts.level ?? DEFAULT_PERSONA_LEVEL];
  const xpGained =
    opts.drillsDone * levelMeta.xpPerDrill +
    (opts.perfect ? levelMeta.xpPerfectBonus : 0);

  const today = jakartaDateKey();
  const stats = await getOrCreateBuildStats(userId, persona);
  const lastKey = stats.lastPlayDate ? jakartaDateKey(stats.lastPlayDate) : null;

  let streak = stats.streak;
  if (lastKey === today) {
    // already played today
  } else if (lastKey === yesterdayJakartaKey(today)) {
    streak = stats.streak + 1;
  } else {
    streak = 1;
  }

  const bestStreak = Math.max(stats.bestStreak, streak);
  const updated = await prisma.buildStats.update({
    where: { userId_persona: { userId, persona } },
    data: {
      xp: stats.xp + xpGained,
      streak,
      bestStreak,
      lastPlayDate: new Date(),
    },
  });

  return {
    xpGained,
    xpTotal: updated.xp,
    streak: updated.streak,
    bestStreak: updated.bestStreak,
  };
}
