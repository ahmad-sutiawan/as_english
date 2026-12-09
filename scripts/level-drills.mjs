import { readFileSync, writeFileSync } from "fs";
import path from "path";

const ROOT = process.cwd();

const EXTRA_DISTRACTOR_POOL = [
  "is",
  "are",
  "am",
  "was",
  "were",
  "do",
  "does",
  "did",
  "don't",
  "doesn't",
  "didn't",
  "will",
  "would",
  "can",
  "could",
  "should",
  "have",
  "has",
  "had",
  "been",
  "being",
  "not",
  "to",
  "for",
  "in",
  "on",
  "at",
];

function ensureDistractors(step, targetCount) {
  const tokenSet = new Set(step.tokens.map((t) => t.toLowerCase()));
  const existing = [];
  const seen = new Set();
  for (const d of step.distractors || []) {
    const k = d.toLowerCase();
    if (!tokenSet.has(k) && !seen.has(k)) {
      existing.push(d);
      seen.add(k);
    }
  }
  if (existing.length > targetCount) {
    return existing.slice(0, targetCount);
  }
  const hasBe = step.tokens.some((t) =>
    ["am", "is", "are", "was", "were", "isn't", "aren't", "wasn't", "weren't"].includes(
      t.toLowerCase(),
    ),
  );
  const hasModal = step.tokens.some((t) =>
    ["will", "can", "should", "must", "would", "could", "won't", "can't"].includes(
      t.toLowerCase(),
    ),
  );
  const preferred = hasBe
    ? ["is", "are", "was", "were", "do", "does", "been"]
    : hasModal
      ? ["would", "could", "does", "did", "is", "are", "to"]
      : ["does", "did", "is", "are", "was", "have", "has"];

  for (const cand of [...preferred, ...EXTRA_DISTRACTOR_POOL]) {
    if (existing.length >= targetCount) break;
    const k = cand.toLowerCase();
    if (!tokenSet.has(k) && !seen.has(k)) {
      existing.push(cand);
      seen.add(k);
    }
  }
  return existing;
}

function tokenizeSentence(sentence) {
  return sentence
    .trim()
    .replace(/[.?!]+$/g, "")
    .split(/\s+/)
    .filter(Boolean);
}

function stripIdClause(idText) {
  const clean = idText.trim();
  const punct = clean.endsWith("?") ? "?" : ".";
  const body = clean.replace(/[.?!]+$/g, "");
  const match = body.match(
    /\s+(karena|sebelum|setelah|sesudah|saat|ketika|jika|kalau|agar|supaya|sementara|selama|selagi|sampai|hingga)\s+/i,
  );
  if (!match || match.index === undefined) return null;
  const main = body.slice(0, match.index).trim().replace(/,+$/g, "");
  if (!main) return null;
  return `${main}${punct}`;
}

function stripEnClause(step) {
  const punct = step.sentence.trim().endsWith("?") ? "?" : ".";
  const body = step.sentence.trim().replace(/[.?!]+$/g, "");
  const match = body.match(
    /\s+(because|before|after|when|if|so that|while|until|unless)\s+/i,
  );
  if (!match || match.index === undefined) return null;
  const mainEn = body.slice(0, match.index).trim().replace(/,+$/g, "");
  if (!mainEn) return null;
  const tokens = tokenizeSentence(mainEn);
  if (tokens.length < 3 || tokens.length > 7) return null;
  const slots = step.slots.filter(
    (s) =>
      !(
        s.role === "Adverbial" &&
        /^(because|before|after|when|if|so that|while|until|unless)\b/i.test(
          s.text.trim(),
        )
      ),
  );
  const pattern = step.pattern
    .replace(/\s*\+\s*ADVERBIAL\s*$/i, "")
    .trim();
  return {
    tokens,
    sentence: `${mainEn}${punct}`,
    slots: slots.length > 0 ? slots : step.slots.slice(0, -1),
    pattern: pattern || step.pattern,
  };
}

const TIME_WORD_RE =
  /\b(today|tomorrow|yesterday|now|tonight|morning|afternoon|evening|night|week|month|year|day|friday|monday|sunday|soon|early|late|already|still|before|after)\b/i;

const IT_INTERMEDIATE_TIME_TAILS = [
  { en: "today", id: "hari ini", role: "Adverbial", roleId: "Keterangan" },
  { en: "this afternoon", id: "sore ini", role: "Adverbial", roleId: "Keterangan" },
  { en: "before lunch", id: "sebelum makan siang", role: "Adverbial", roleId: "Keterangan" },
  { en: "right now", id: "sekarang juga", role: "Adverbial", roleId: "Keterangan" },
];

const IT_INTERMEDIATE_CONTEXT_TAILS = [
  { en: "for the team", id: "untuk tim", role: "Adverbial", roleId: "Keterangan" },
  { en: "in this sprint", id: "di sprint ini", role: "Adverbial", roleId: "Keterangan" },
  { en: "with the team", id: "bersama tim", role: "Adverbial", roleId: "Keterangan" },
  { en: "for this release", id: "untuk rilis ini", role: "Adverbial", roleId: "Keterangan" },
];

const HOME_INTERMEDIATE_TIME_TAILS = [
  { en: "every morning", id: "setiap pagi", role: "Adverbial", roleId: "Keterangan" },
  { en: "after dinner", id: "setelah makan malam", role: "Adverbial", roleId: "Keterangan" },
  { en: "this evening", id: "malam ini", role: "Adverbial", roleId: "Keterangan" },
  { en: "on weekends", id: "di akhir pekan", role: "Adverbial", roleId: "Keterangan" },
];

const HOME_INTERMEDIATE_CONTEXT_TAILS = [
  { en: "in the kitchen", id: "di dapur", role: "Adverbial", roleId: "Keterangan" },
  { en: "for the family", id: "untuk keluarga", role: "Adverbial", roleId: "Keterangan" },
  { en: "at home", id: "di rumah", role: "Adverbial", roleId: "Keterangan" },
  { en: "with care", id: "dengan hati-hati", role: "Adverbial", roleId: "Keterangan" },
];

const PARENT_INTERMEDIATE_TIME_TAILS = [
  { en: "after breakfast", id: "setelah sarapan", role: "Adverbial", roleId: "Keterangan" },
  { en: "right now", id: "sekarang ya", role: "Adverbial", roleId: "Keterangan" },
  { en: "before bedtime", id: "sebelum tidur", role: "Adverbial", roleId: "Keterangan" },
  { en: "after lunch", id: "setelah makan siang", role: "Adverbial", roleId: "Keterangan" },
];

const PARENT_INTERMEDIATE_CONTEXT_TAILS = [
  { en: "with mommy", id: "bersama ibu", role: "Adverbial", roleId: "Keterangan" },
  { en: "in your room", id: "di kamarmu", role: "Adverbial", roleId: "Keterangan" },
  { en: "very gently", id: "dengan pelan", role: "Adverbial", roleId: "Keterangan" },
  { en: "together with me", id: "bersamaku", role: "Adverbial", roleId: "Keterangan" },
];

function pickIntermediateTail(begDrill, index, timeTails, contextTails) {
  const hasTime =
    TIME_WORD_RE.test(begDrill.assemble.sentence) ||
    begDrill.transform.command === "PAST" ||
    begDrill.transform.command === "FUTURE";
  const pool = hasTime ? contextTails : [...contextTails, ...timeTails];
  return pool[index % pool.length];
}

const HOME_PRO_CLAUSES = {
  dasar: [
    { en: "because the house feels calmer when everything is tidy", id: "karena rumah terasa lebih tenang saat semuanya rapi" },
    { en: "before the family gathers in the living room tonight", id: "sebelum keluarga berkumpul di ruang tamu malam ini" },
    { en: "so that everyone can start the morning without rushing", id: "agar semua orang bisa memulai pagi tanpa terburu-buru" },
    { en: "while the children finish their homework at the table", id: "selagi anak-anak menyelesaikan PR mereka di meja" },
  ],
  tobe: [
    { en: "because we cleaned every room before the guests arrived", id: "karena kami membersihkan semua kamar sebelum tamu datang" },
    { en: "while the rain keeps falling outside the kitchen window", id: "selagi hujan terus turun di luar jendela dapur" },
    { en: "so that everyone feels comfortable during the family dinner", id: "agar semua orang merasa nyaman selama makan malam keluarga" },
    { en: "before we turn off the lights for the night", id: "sebelum kita mematikan lampu untuk malam ini" },
  ],
  pagi: [
    { en: "because the school bus arrives before seven every weekday", id: "karena bus sekolah tiba sebelum jam tujuh setiap hari kerja" },
    { en: "so that nobody forgets their lunchbox at the front door", id: "agar tidak ada yang melupakan kotak bekal di pintu depan" },
    { en: "before the morning traffic gets too busy on the main road", id: "sebelum lalu lintas pagi menjadi terlalu padat di jalan utama" },
    { en: "while the kids put on their shoes near the porch", id: "selagi anak-anak memakai sepatu mereka di dekat teras" },
  ],
  darurat: [
    { en: "because the water pipe started leaking behind the sink", id: "karena pipa air mulai bocor di belakang wastafel" },
    { en: "before the floor gets slippery near the electrical outlet", id: "sebelum lantai menjadi licin di dekat stopkontak listrik" },
    { en: "so that the family stays safe until the technician arrives", id: "agar keluarga tetap aman sampai teknisi tiba" },
    { en: "while we turn off the main breaker near the garage", id: "selagi kita mematikan sakelar utama di dekat garasi" },
  ],
  kabar: [
    { en: "so that my parents know our schedule for this weekend", id: "agar orang tua tahu jadwal kita untuk akhir pekan ini" },
    { en: "because we need to decide our travel plan before Friday", id: "karena kita perlu memutuskan rencana perjalanan sebelum Jumat" },
    { en: "before everyone makes separate plans for the holiday", id: "sebelum semua orang membuat rencana terpisah untuk liburan" },
    { en: "if the doctor recommends a follow-up visit next week", id: "jika dokter menyarankan kunjungan lanjutan minggu depan" },
  ],
  pesan: [
    { en: "so that the landlord can send a plumber tomorrow morning", id: "agar pemilik rumah bisa mengirim tukang ledeng besok pagi" },
    { en: "because the delivery driver could not find our gate", id: "karena kurir pengantar tidak bisa menemukan gerbang kita" },
    { en: "before the neighbor leaves for work early tomorrow", id: "sebelum tetangga berangkat kerja pagi-pagi besok" },
    { en: "if the package arrives while nobody is at home", id: "jika paketnya tiba saat tidak ada orang di rumah" },
  ],
  rencana: [
    { en: "so that the whole family agrees on the holiday budget", id: "agar seluruh keluarga sepakat dengan anggaran liburan" },
    { en: "before the contractor starts painting the living room wall", id: "sebelum tukang mulai mengecat dinding ruang tamu" },
    { en: "because booking early saves money on train tickets", id: "karena memesan lebih awal menghemat biaya tiket kereta" },
    { en: "if the weather stays clear for our Sunday trip", id: "jika cuaca tetap cerah untuk perjalanan hari Minggu kita" },
  ],
  "umpan-balik": [
    { en: "so that house chores feel fair for everyone every week", id: "agar pekerjaan rumah terasa adil bagi semua orang setiap minggu" },
    { en: "because small reminders help us keep the kitchen clean", id: "karena pengingat kecil membantu kita menjaga dapur tetap bersih" },
    { en: "before the laundry pile grows too big on Sunday", id: "sebelum tumpukan cucian menjadi terlalu besar di hari Minggu" },
    { en: "while we discuss how to split the evening routine", id: "selagi kita membahas cara membagi rutinitas malam" },
  ],
  tetangga: [
    { en: "because the tree branches are touching our roof tiles", id: "karena dahan pohon sudah menyentuh genteng rumah kita" },
    { en: "so that both families can park comfortably on the street", id: "agar kedua keluarga bisa parkir dengan nyaman di jalan" },
    { en: "before the repair workers start making noise in the morning", id: "sebelum tukang perbaikan mulai membuat bising di pagi hari" },
    { en: "while our children play safely in the front yard", id: "selagi anak-anak kita bermain dengan aman di halaman depan" },
  ],
  obrolan: [
    { en: "because we rarely have quiet time together on weekdays", id: "karena kita jarang punya waktu tenang bersama di hari kerja" },
    { en: "after the children finish their evening shower and homework", id: "setelah anak-anak selesai mandi sore dan mengerjakan PR" },
    { en: "so that everyone feels heard before we make a decision", id: "agar semua orang merasa didengar sebelum kita mengambil keputusan" },
    { en: "while we drink warm tea on the porch tonight", id: "selagi kita minum teh hangat di teras malam ini" },
  ],
  belanja: [
    { en: "because fresh vegetables run out quickly at the morning market", id: "karena sayuran segar cepat habis di pasar pagi" },
    { en: "so that we do not buy duplicate items at the supermarket", id: "agar kita tidak membeli barang ganda di supermarket" },
    { en: "before the weekly grocery budget goes over our limit", id: "sebelum anggaran belanja mingguan melewati batas kita" },
    { en: "if the local shop has a discount on cooking oil", id: "jika toko sekitar punya diskon untuk minyak goreng" },
  ],
  perbaikan: [
    { en: "because the kitchen faucet has been dripping all night", id: "karena keran dapur terus menetes sepanjang malam" },
    { en: "before the loose hinge breaks the bedroom door completely", id: "sebelum engsel yang longgar merusak pintu kamar sepenuhnya" },
    { en: "so that the living room lamp works safely again tonight", id: "agar lampu ruang tamu berfungsi dengan aman lagi malam ini" },
    { en: "while the handyman checks the roof tiles above the porch", id: "selagi tukang memeriksa genteng di atas teras" },
  ],
  anggaran: [
    { en: "so that our monthly savings stay on track this year", id: "agar tabungan bulanan kita tetap sesuai rencana tahun ini" },
    { en: "because electricity and water bills rose slightly last month", id: "karena tagihan listrik dan air naik sedikit bulan lalu" },
    { en: "before we decide to buy a new washing machine", id: "sebelum kita memutuskan untuk membeli mesin cuci baru" },
    { en: "if we set aside extra money for school fees", id: "jika kita menyisihkan uang tambahan untuk biaya sekolah" },
  ],
  cerita: [
    { en: "because everyone laughed when the cat jumped onto the table", id: "karena semua orang tertawa saat kucing melompat ke meja" },
    { en: "after we finally found the missing keys under the sofa", id: "setelah kami akhirnya menemukan kunci yang hilang di bawah sofa" },
    { en: "while my grandmother shared stories from her childhood home", id: "selagi nenek berbagi cerita dari rumah masa kecilnya" },
    { en: "before the power came back on during the heavy storm", id: "sebelum listrik menyala kembali saat badai deras" },
  ],
  "cara-kerja": [
    { en: "so that the rice cooker switches to warm automatically", id: "agar penanak nasi berpindah ke mode hangat secara otomatis" },
    { en: "before you press the start button on the washing machine", id: "sebelum kamu menekan tombol mulai pada mesin cuci" },
    { en: "because the blender lid must lock tightly before blending", id: "karena tutup blender harus terkunci rapat sebelum memblender" },
    { en: "if the water filter light turns red on the display", id: "jika lampu filter air menyala merah pada layar" },
  ],
  masak: [
    { en: "so that the soup stays hot until everyone sits down", id: "agar sup tetap panas sampai semua orang duduk" },
    { en: "because the garlic burns quickly if the pan is too hot", id: "karena bawang putih cepat gosong jika wajan terlalu panas" },
    { en: "before we serve dinner to the whole family tonight", id: "sebelum kita menyajikan makan malam untuk seluruh keluarga malam ini" },
    { en: "while the rice finishes steaming in the kitchen corner", id: "selagi nasi selesai dikukus di sudut dapur" },
  ],
  sekolah: [
    { en: "because the math teacher asked parents to sign the notebook", id: "karena guru matematika meminta orang tua menandatangani buku catatan" },
    { en: "so that our child feels ready for tomorrow's reading test", id: "agar anak kita merasa siap untuk ujian membaca besok" },
    { en: "before the school gate closes at seven thirty sharp", id: "sebelum gerbang sekolah ditutup tepat pukul tujuh tiga puluh" },
    { en: "if the afternoon club ends earlier than usual today", id: "jika kegiatan sore selesai lebih awal dari biasanya hari ini" },
  ],
  kesehatan: [
    { en: "because the fever did not go down after resting all afternoon", id: "karena demamnya tidak turun setelah beristirahat sepanjang siang" },
    { en: "so that the doctor can check the symptoms properly today", id: "agar dokter bisa memeriksa gejalanya dengan baik hari ini" },
    { en: "before we give the second dose of medicine tonight", id: "sebelum kita memberikan dosis obat kedua malam ini" },
    { en: "while we keep plenty of warm water beside the bed", id: "selagi kita menyiapkan banyak air hangat di samping tempat tidur" },
  ],
  tamu: [
    { en: "so that our relatives feel welcome when they arrive tonight", id: "agar kerabat kita merasa disambut saat mereka tiba malam ini" },
    { en: "before the guests reach the house from the train station", id: "sebelum para tamu sampai di rumah dari stasiun kereta" },
    { en: "because the spare bedroom needs fresh sheets and clean towels", id: "karena kamar tamu membutuhkan seprai baru dan handuk bersih" },
    { en: "while we prepare hot coffee and snacks in the kitchen", id: "selagi kita menyiapkan kopi panas dan camilan di dapur" },
  ],
  "akhir-pekan": [
    { en: "because everyone needs a slow morning after a busy week", id: "karena semua orang butuh pagi yang santai setelah minggu yang sibuk" },
    { en: "so that we can visit the park before the sun gets hot", id: "agar kita bisa mengunjungi taman sebelum matahari menjadi panas" },
    { en: "before we start preparing uniforms for Monday morning", id: "sebelum kita mulai menyiapkan seragam untuk Senin pagi" },
    { en: "if the rain stops before noon on Sunday", id: "jika hujan berhenti sebelum tengah hari pada hari Minggu" },
  ],
};

function appendTail(step, tail, targetDistractors) {
  const punct = step.sentence.trim().endsWith("?") ? "?" : ".";
  const baseEn = step.sentence.trim().replace(/[.?!]+$/g, "");
  const baseId = step.sentenceId.trim().replace(/[.?!]+$/g, "");
  const newSentence = `${baseEn} ${tail.en}${punct}`;
  const newSentenceId = `${baseId} ${tail.id}${punct}`;
  const tokens = tokenizeSentence(newSentence);
  const newSlots = [
    ...step.slots,
    { role: tail.role || "Adverbial", roleId: tail.roleId || "Keterangan", text: tail.en },
  ];
  const newPattern = step.pattern.includes("ADVERBIAL")
    ? step.pattern
    : `${step.pattern} + ADVERBIAL`;
  return {
    ...step,
    tokens,
    distractors: ensureDistractors({ ...step, tokens }, targetDistractors),
    sentence: newSentence,
    sentenceId: newSentenceId,
    pattern: newPattern,
    slots: newSlots,
  };
}

function makeBeginnerFromComplex(drill, idPrefix) {
  const mainAsm = stripEnClause(drill.assemble);
  const mainTr = stripEnClause(drill.transform);
  const mainId = stripIdClause(drill.meaningId);
  const trId = stripIdClause(drill.transform.sentenceId);
  if (!mainAsm || !mainTr || !mainId || !trId) return null;

  return {
    id: `${idPrefix}-${drill.id}`,
    theme: drill.theme,
    level: "beginner",
    meaningId: mainId,
    pattern: mainAsm.pattern,
    assemble: {
      ...drill.assemble,
      tokens: mainAsm.tokens,
      distractors: ensureDistractors(
        { tokens: mainAsm.tokens, distractors: drill.assemble.distractors },
        2,
      ),
      sentence: mainAsm.sentence,
      sentenceId: mainId,
      why: `Fokus pada kalimat inti terlebih dahulu: ${mainAsm.pattern}.`,
      pattern: mainAsm.pattern,
      slots: mainAsm.slots,
    },
    transform: {
      ...drill.transform,
      tokens: mainTr.tokens,
      distractors: ensureDistractors(
        { tokens: mainTr.tokens, distractors: drill.transform.distractors },
        2,
      ),
      sentence: mainTr.sentence,
      sentenceId: trId,
      why: `Ubah kalimat inti sesuai perintah (${drill.transform.command ?? "TRANSFORM"}) tanpa mengubah urutan utama.`,
      pattern: mainTr.pattern,
      slots: mainTr.slots,
    },
  };
}

function makeIntermediateFromBeginner(begDrill, idPrefix, tail) {
  // Avoid duplicate tail words already in sentence
  const lower = begDrill.assemble.sentence.toLowerCase();
  if (lower.includes(tail.en.toLowerCase())) return null;
  const asm = appendTail(begDrill.assemble, tail, 3);
  const tr = appendTail(begDrill.transform, tail, 3);
  if (asm.tokens.length < 6 || asm.tokens.length > 10) return null;
  return {
    id: `${idPrefix}-${begDrill.id.replace(/^beg-/, "")}`,
    theme: begDrill.theme,
    level: "intermediate",
    meaningId: asm.sentenceId,
    pattern: asm.pattern,
    assemble: {
      ...asm,
      why: `Tambahkan keterangan "${tail.en}" di akhir kalimat inti agar konteks waktu/situasi lebih jelas.`,
    },
    transform: {
      ...tr,
      why: `Pada bentuk ${tr.command ?? "ubah"}, kata bantu berubah di depan sementara keterangan "${tail.en}" tetap di akhir.`,
    },
  };
}

function makeProFromSimple(drill, idPrefix, clause) {
  const asm = appendTail(
    drill.assemble,
    { en: clause.en, id: clause.id, role: "Adverbial", roleId: "Keterangan" },
    4,
  );
  const tr = appendTail(
    drill.transform,
    { en: clause.en, id: clause.id, role: "Adverbial", roleId: "Keterangan" },
    4,
  );
  return {
    id: `${idPrefix}-${drill.id}`,
    theme: drill.theme,
    level: "pro",
    meaningId: asm.sentenceId,
    pattern: `${drill.pattern} + CLAUSE`,
    assemble: {
      ...asm,
      pattern: `${drill.assemble.pattern} + CLAUSE`,
      why: `Kalimat utama diikuti klausa keterangan "${clause.en}" untuk menyampaikan konteks lengkap.`,
    },
    transform: {
      ...tr,
      pattern: `${drill.transform.pattern} + CLAUSE`,
      why: `Transformasi ${tr.command ?? ""} hanya mengubah klausa utama; klausa keterangan tetap utuh di akhir.`,
    },
  };
}

// Hand-crafted Pro drills for IT dasar & tobe, and Intermediate for IT tobe
const IT_EXTRA_DRILLS = [
  // IT dasar PRO
  {
    id: "pro-dasar-1",
    theme: "dasar",
    level: "pro",
    meaningId: "Tim kami merilis pembaruan setiap Jumat sore karena trafik pelanggan paling rendah saat itu.",
    pattern: "SUBJECT + VERB + OBJECT + CLAUSE",
    modelAnswers: [
      "Our team ships updates every Friday because customer traffic stays lowest then.",
      "Our team usually ships updates every Friday because customer traffic stays lowest then.",
    ],
    slots: [
      { role: "Subject", roleId: "Subjek", text: "Our team", noteId: "Subjek kalimat ini adalah \"Our team\"." },
      { role: "Verb", roleId: "Predikat", text: "ships", noteId: "Karena subjek tunggal, predikat memakai \"ships\"." },
      { role: "Object", roleId: "Objek", text: "updates every Friday", noteId: "Objek yang dirilis adalah \"updates every Friday\"." },
      { role: "Adverbial", roleId: "Keterangan", text: "because customer traffic stays lowest then", noteId: "Klausa alasan memakai \"because customer traffic stays lowest then\"." },
    ],
    commonErrors: [
      { pattern: "Our team ship", correctionId: "Subjek tunggal \"Our team\" membutuhkan akhiran -s: \"ships\"." },
    ],
    assemble: {
      tokens: ["Our", "team", "ships", "updates", "every", "Friday", "because", "customer", "traffic", "stays", "lowest", "then"],
      distractors: ["ship", "shipping", "stay", "is"],
      sentence: "Our team ships updates every Friday because customer traffic stays lowest then.",
      sentenceId: "Tim kami merilis pembaruan setiap Jumat sore karena trafik pelanggan paling rendah saat itu.",
      why: "Our team adalah subjek tunggal sehingga verb memakai ships; klausa alasan because duduk di akhir.",
      pattern: "SUBJECT + VERB + OBJECT + CLAUSE",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "Our team" },
        { role: "Verb", roleId: "Kata kerja", text: "ships" },
        { role: "Object", roleId: "Objek", text: "updates every Friday" },
        { role: "Adverbial", roleId: "Keterangan", text: "because customer traffic stays lowest then" },
      ],
    },
    transform: {
      command: "NEGATIVE",
      commandId: "Ubah menjadi negatif",
      tokens: ["Our", "team", "doesn't", "ship", "updates", "every", "Friday", "because", "customer", "traffic", "stays", "lowest", "then"],
      distractors: ["don't", "ships", "didn't", "isn't"],
      sentence: "Our team doesn't ship updates every Friday because customer traffic stays lowest then.",
      sentenceId: "Tim kami tidak merilis pembaruan setiap Jumat karena trafik pelanggan paling rendah saat itu.",
      why: "Setelah doesn't, verb kembali ke bentuk dasar ship tanpa -s.",
      pattern: "SUBJECT + doesn't + VERB + OBJECT + CLAUSE",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "Our team" },
        { role: "Auxiliary", roleId: "Kata bantu", text: "doesn't" },
        { role: "Verb", roleId: "Kata kerja", text: "ship" },
        { role: "Object", roleId: "Objek", text: "updates every Friday" },
        { role: "Adverbial", roleId: "Keterangan", text: "because customer traffic stays lowest then" },
      ],
    },
  },
  {
    id: "pro-dasar-2",
    theme: "dasar",
    level: "pro",
    meaningId: "Saya meninjau log produksi setiap pagi sebelum saya membuka tiket baru.",
    pattern: "SUBJECT + VERB + OBJECT + CLAUSE",
    modelAnswers: [
      "I review production logs every morning before I open new tickets.",
      "I always review production logs every morning before I open new tickets.",
    ],
    slots: [
      { role: "Subject", roleId: "Subjek", text: "I", noteId: "Subjek kalimat ini adalah \"I\"." },
      { role: "Verb", roleId: "Predikat", text: "review", noteId: "Predikat untuk subjek I adalah bentuk dasar \"review\"." },
      { role: "Object", roleId: "Objek", text: "production logs every morning", noteId: "Objeknya adalah \"production logs every morning\"." },
      { role: "Adverbial", roleId: "Keterangan", text: "before I open new tickets", noteId: "Klausa waktu memakai \"before I open new tickets\"." },
    ],
    commonErrors: [
      { pattern: "I reviews", correctionId: "Subjek \"I\" memakai bentuk dasar \"review\", tanpa -s." },
    ],
    assemble: {
      tokens: ["I", "review", "production", "logs", "every", "morning", "before", "I", "open", "new", "tickets"],
      distractors: ["reviews", "reviewed", "opens", "am"],
      sentence: "I review production logs every morning before I open new tickets.",
      sentenceId: "Saya meninjau log produksi setiap pagi sebelum saya membuka tiket baru.",
      why: "Subjek I memakai kata kerja dasar review; klausa waktu before menjelaskan urutan kerja.",
      pattern: "SUBJECT + VERB + OBJECT + CLAUSE",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "I" },
        { role: "Verb", roleId: "Kata kerja", text: "review" },
        { role: "Object", roleId: "Objek", text: "production logs every morning" },
        { role: "Adverbial", roleId: "Keterangan", text: "before I open new tickets" },
      ],
    },
    transform: {
      command: "QUESTION",
      commandId: "Ubah menjadi pertanyaan",
      tokens: ["Do", "you", "review", "production", "logs", "every", "morning", "before", "you", "open", "new", "tickets"],
      distractors: ["Does", "Did", "Are", "reviews"],
      sentence: "Do you review production logs every morning before you open new tickets?",
      sentenceId: "Apakah kamu meninjau log produksi setiap pagi sebelum membuka tiket baru?",
      why: "Pertanyaan present simple memakai Do di depan subjek you.",
      pattern: "Do + SUBJECT + VERB + OBJECT + CLAUSE",
      slots: [
        { role: "Auxiliary", roleId: "Kata bantu", text: "Do" },
        { role: "Subject", roleId: "Subjek", text: "you" },
        { role: "Verb", roleId: "Kata kerja", text: "review" },
        { role: "Object", roleId: "Objek", text: "production logs every morning" },
        { role: "Adverbial", roleId: "Keterangan", text: "before you open new tickets" },
      ],
    },
  },
  {
    id: "pro-dasar-3",
    theme: "dasar",
    level: "pro",
    meaningId: "Dia menulis catatan rilis dengan jelas agar tim dukungan memahami perubahannya.",
    pattern: "SUBJECT + VERB + OBJECT + CLAUSE",
    modelAnswers: [
      "She writes release notes clearly so that support teams understand the changes.",
      "She always writes release notes clearly so that support teams understand the changes.",
    ],
    slots: [
      { role: "Subject", roleId: "Subjek", text: "She", noteId: "Subjek kalimat ini adalah \"She\"." },
      { role: "Verb", roleId: "Predikat", text: "writes", noteId: "Subjek She memakai \"writes\"." },
      { role: "Object", roleId: "Objek", text: "release notes clearly", noteId: "Objeknya adalah \"release notes clearly\"." },
      { role: "Adverbial", roleId: "Keterangan", text: "so that support teams understand the changes", noteId: "Klausa tujuan memakai \"so that support teams understand the changes\"." },
    ],
    commonErrors: [
      { pattern: "She write", correctionId: "Subjek \"She\" membutuhkan akhiran -s: \"writes\"." },
    ],
    assemble: {
      tokens: ["She", "writes", "release", "notes", "clearly", "so", "that", "support", "teams", "understand", "the", "changes"],
      distractors: ["write", "understands", "is", "are"],
      sentence: "She writes release notes clearly so that support teams understand the changes.",
      sentenceId: "Dia menulis catatan rilis dengan jelas agar tim dukungan memahami perubahannya.",
      why: "She memakai writes; support teams jamak memakai understand.",
      pattern: "SUBJECT + VERB + OBJECT + CLAUSE",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "She" },
        { role: "Verb", roleId: "Kata kerja", text: "writes" },
        { role: "Object", roleId: "Objek", text: "release notes clearly" },
        { role: "Adverbial", roleId: "Keterangan", text: "so that support teams understand the changes" },
      ],
    },
    transform: {
      command: "PAST",
      commandId: "Ubah menjadi waktu lampau",
      tokens: ["She", "wrote", "release", "notes", "clearly", "so", "that", "support", "teams", "understood", "the", "changes"],
      distractors: ["writes", "writed", "understand", "did"],
      sentence: "She wrote release notes clearly so that support teams understood the changes.",
      sentenceId: "Dia menulis catatan rilis dengan jelas agar tim dukungan memahami perubahannya.",
      why: "Bentuk lampau tidak beraturan dari write adalah wrote, dan understand menjadi understood.",
      pattern: "SUBJECT + VERB(PAST) + OBJECT + CLAUSE",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "She" },
        { role: "Verb", roleId: "Kata kerja", text: "wrote" },
        { role: "Object", roleId: "Objek", text: "release notes clearly" },
        { role: "Adverbial", roleId: "Keterangan", text: "so that support teams understood the changes" },
      ],
    },
  },
  {
    id: "pro-dasar-4",
    theme: "dasar",
    level: "pro",
    meaningId: "Kami akan memantau penggunaan memori jika permintaan melonjak setelah peluncuran.",
    pattern: "SUBJECT + will + VERB + OBJECT + CLAUSE",
    modelAnswers: [
      "We will monitor memory usage if requests spike after the launch.",
      "We will closely monitor memory usage if requests spike after the launch.",
    ],
    slots: [
      { role: "Subject", roleId: "Subjek", text: "We", noteId: "Subjek kalimat ini adalah \"We\"." },
      { role: "Auxiliary", roleId: "Kata bantu", text: "will", noteId: "Bentuk future memakai \"will\"." },
      { role: "Verb", roleId: "Predikat", text: "monitor", noteId: "Setelah will, kata kerja kembali ke bentuk dasar \"monitor\"." },
      { role: "Object", roleId: "Objek", text: "memory usage", noteId: "Objeknya adalah \"memory usage\"." },
      { role: "Adverbial", roleId: "Keterangan", text: "if requests spike after the launch", noteId: "Klausa syarat memakai \"if requests spike after the launch\"." },
    ],
    commonErrors: [
      { pattern: "We will monitors", correctionId: "Setelah modal \"will\", pakai bentuk dasar \"monitor\" tanpa -s." },
    ],
    assemble: {
      tokens: ["We", "will", "monitor", "memory", "usage", "if", "requests", "spike", "after", "the", "launch"],
      distractors: ["monitors", "spiked", "would", "are"],
      sentence: "We will monitor memory usage if requests spike after the launch.",
      sentenceId: "Kami akan memantau penggunaan memori jika permintaan melonjak setelah peluncuran.",
      why: "First conditional memakai will + verb dasar di klausa utama dan present simple di klausa if.",
      pattern: "SUBJECT + will + VERB + OBJECT + CLAUSE",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "We" },
        { role: "Auxiliary", roleId: "Kata bantu", text: "will" },
        { role: "Verb", roleId: "Kata kerja", text: "monitor" },
        { role: "Object", roleId: "Objek", text: "memory usage" },
        { role: "Adverbial", roleId: "Keterangan", text: "if requests spike after the launch" },
      ],
    },
    transform: {
      command: "QUESTION",
      commandId: "Ubah menjadi pertanyaan",
      tokens: ["Will", "we", "monitor", "memory", "usage", "if", "requests", "spike", "after", "the", "launch"],
      distractors: ["Do", "Are", "Would", "monitors"],
      sentence: "Will we monitor memory usage if requests spike after the launch?",
      sentenceId: "Apakah kita akan memantau penggunaan memori jika permintaan melonjak setelah peluncuran?",
      why: "Pada pertanyaan dengan will, pindahkan Will ke depan subjek.",
      pattern: "Will + SUBJECT + VERB + OBJECT + CLAUSE",
      slots: [
        { role: "Auxiliary", roleId: "Kata bantu", text: "Will" },
        { role: "Subject", roleId: "Subjek", text: "we" },
        { role: "Verb", roleId: "Kata kerja", text: "monitor" },
        { role: "Object", roleId: "Objek", text: "memory usage" },
        { role: "Adverbial", roleId: "Keterangan", text: "if requests spike after the launch" },
      ],
    },
  },
  // IT tobe INTERMEDIATE
  {
    id: "int-tobe-1",
    theme: "tobe",
    level: "intermediate",
    meaningId: "Layanan pembayaran sedang stabil sepanjang pagi ini.",
    pattern: "SUBJECT + BE + ADJECTIVE + ADVERBIAL",
    assemble: {
      tokens: ["The", "payment", "service", "is", "stable", "all", "morning"],
      distractors: ["are", "was", "be"],
      sentence: "The payment service is stable all morning.",
      sentenceId: "Layanan pembayaran sedang stabil sepanjang pagi ini.",
      why: "The payment service adalah subjek tunggal sehingga memakai is.",
      pattern: "SUBJECT + BE + ADJECTIVE + ADVERBIAL",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "The payment service" },
        { role: "Be", roleId: "Be", text: "is" },
        { role: "Adjective", roleId: "Kata sifat", text: "stable" },
        { role: "Adverbial", roleId: "Keterangan", text: "all morning" },
      ],
    },
    transform: {
      command: "NEGATIVE",
      commandId: "Ubah menjadi negatif",
      tokens: ["The", "payment", "service", "isn't", "stable", "all", "morning"],
      distractors: ["aren't", "doesn't", "wasn't"],
      sentence: "The payment service isn't stable all morning.",
      sentenceId: "Layanan pembayaran tidak stabil sepanjang pagi ini.",
      why: "Bentuk negatif dari is adalah isn't, bukan doesn't.",
      pattern: "SUBJECT + isn't + ADJECTIVE + ADVERBIAL",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "The payment service" },
        { role: "Be", roleId: "Be", text: "isn't" },
        { role: "Adjective", roleId: "Kata sifat", text: "stable" },
        { role: "Adverbial", roleId: "Keterangan", text: "all morning" },
      ],
    },
  },
  {
    id: "int-tobe-2",
    theme: "tobe",
    level: "intermediate",
    meaningId: "Para engineer siap untuk demo rilis sore ini.",
    pattern: "SUBJECT + BE + ADJECTIVE + ADVERBIAL",
    assemble: {
      tokens: ["The", "engineers", "are", "ready", "for", "the", "demo", "today"],
      distractors: ["is", "was", "were"],
      sentence: "The engineers are ready for the demo today.",
      sentenceId: "Para engineer siap untuk demo rilis sore ini.",
      why: "The engineers adalah subjek jamak sehingga memakai are.",
      pattern: "SUBJECT + BE + ADJECTIVE + ADVERBIAL",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "The engineers" },
        { role: "Be", roleId: "Be", text: "are" },
        { role: "Adjective", roleId: "Kata sifat", text: "ready" },
        { role: "Adverbial", roleId: "Keterangan", text: "for the demo today" },
      ],
    },
    transform: {
      command: "QUESTION",
      commandId: "Ubah menjadi pertanyaan",
      tokens: ["Are", "the", "engineers", "ready", "for", "the", "demo", "today"],
      distractors: ["Is", "Do", "Were"],
      sentence: "Are the engineers ready for the demo today?",
      sentenceId: "Apakah para engineer siap untuk demo rilis hari ini?",
      why: "Pada pertanyaan dengan to be, pindahkan Are ke awal kalimat.",
      pattern: "Are + SUBJECT + ADJECTIVE + ADVERBIAL",
      slots: [
        { role: "Be", roleId: "Be", text: "Are" },
        { role: "Subject", roleId: "Subjek", text: "the engineers" },
        { role: "Adjective", roleId: "Kata sifat", text: "ready" },
        { role: "Adverbial", roleId: "Keterangan", text: "for the demo today" },
      ],
    },
  },
  // IT tobe PRO
  {
    id: "pro-tobe-1",
    theme: "tobe",
    level: "pro",
    meaningId: "Lingkungan staging belum siap karena migrasi basis data masih berjalan.",
    pattern: "SUBJECT + BE + ADJECTIVE + CLAUSE",
    assemble: {
      tokens: ["The", "staging", "environment", "is", "not", "ready", "because", "the", "database", "migration", "is", "still", "running"],
      distractors: ["are", "doesn't", "was", "were"],
      sentence: "The staging environment is not ready because the database migration is still running.",
      sentenceId: "Lingkungan staging belum siap karena migrasi basis data masih berjalan.",
      why: "Kedua subjek tunggal memakai is; not menempel langsung setelah is.",
      pattern: "SUBJECT + is + not + ADJECTIVE + CLAUSE",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "The staging environment" },
        { role: "Be", roleId: "Be", text: "is" },
        { role: "Negative", roleId: "Negatif", text: "not" },
        { role: "Adjective", roleId: "Kata sifat", text: "ready" },
        { role: "Adverbial", roleId: "Keterangan", text: "because the database migration is still running" },
      ],
    },
    transform: {
      command: "PAST",
      commandId: "Ubah menjadi waktu lampau",
      tokens: ["The", "staging", "environment", "was", "not", "ready", "because", "the", "database", "migration", "was", "still", "running"],
      distractors: ["is", "were", "didn't", "are"],
      sentence: "The staging environment was not ready because the database migration was still running.",
      sentenceId: "Lingkungan staging belum siap karena migrasi basis data masih berjalan saat itu.",
      why: "Bentuk lampau to be untuk subjek tunggal adalah was.",
      pattern: "SUBJECT + was + not + ADJECTIVE + CLAUSE",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "The staging environment" },
        { role: "Be", roleId: "Be", text: "was" },
        { role: "Negative", roleId: "Negatif", text: "not" },
        { role: "Adjective", roleId: "Kata sifat", text: "ready" },
        { role: "Adverbial", roleId: "Keterangan", text: "because the database migration was still running" },
      ],
    },
  },
  {
    id: "pro-tobe-2",
    theme: "tobe",
    level: "pro",
    meaningId: "Semua node cadangan sedang aktif sehingga trafik bisa dialihkan tanpa downtime.",
    pattern: "SUBJECT + BE + ADJECTIVE + CLAUSE",
    assemble: {
      tokens: ["All", "backup", "nodes", "are", "active", "so", "that", "traffic", "can", "fail", "over", "without", "downtime"],
      distractors: ["is", "was", "were", "does"],
      sentence: "All backup nodes are active so that traffic can fail over without downtime.",
      sentenceId: "Semua node cadangan sedang aktif sehingga trafik bisa dialihkan tanpa downtime.",
      why: "All backup nodes adalah subjek jamak sehingga memakai are.",
      pattern: "SUBJECT + are + ADJECTIVE + CLAUSE",
      slots: [
        { role: "Subject", roleId: "Subjek", text: "All backup nodes" },
        { role: "Be", roleId: "Be", text: "are" },
        { role: "Adjective", roleId: "Kata sifat", text: "active" },
        { role: "Adverbial", roleId: "Keterangan", text: "so that traffic can fail over without downtime" },
      ],
    },
    transform: {
      command: "QUESTION",
      commandId: "Ubah menjadi pertanyaan",
      tokens: ["Are", "all", "backup", "nodes", "active", "so", "that", "traffic", "can", "fail", "over", "without", "downtime"],
      distractors: ["Is", "Do", "Were", "Was"],
      sentence: "Are all backup nodes active so that traffic can fail over without downtime?",
      sentenceId: "Apakah semua node cadangan sedang aktif sehingga trafik bisa dialihkan tanpa downtime?",
      why: "Pindahkan Are ke depan subjek jamak untuk membentuk pertanyaan.",
      pattern: "Are + SUBJECT + ADJECTIVE + CLAUSE",
      slots: [
        { role: "Be", roleId: "Be", text: "Are" },
        { role: "Subject", roleId: "Subjek", text: "all backup nodes" },
        { role: "Adjective", roleId: "Kata sifat", text: "active" },
        { role: "Adverbial", roleId: "Keterangan", text: "so that traffic can fail over without downtime" },
      ],
    },
  },
];

function processIT() {
  const filePath = path.join(ROOT, "content", "build", "drills.json");
  const raw = JSON.parse(readFileSync(filePath, "utf8"));
  // Filter out any previously generated prefixed drills if re-run
  const base = raw.filter(
    (d) =>
      !d.id.startsWith("beg-") &&
      !d.id.startsWith("int-") &&
      !d.id.startsWith("pro-"),
  );

  const byTheme = new Map();
  const updated = [];

  for (const drill of base) {
    let level;
    if (drill.theme === "dasar" || drill.theme === "tobe") {
      const len = drill.assemble.tokens.length;
      level = len <= 5 ? "beginner" : "intermediate";
    } else {
      level = "pro";
    }
    const targetDist = level === "beginner" ? 2 : level === "intermediate" ? 3 : 4;
    const item = {
      ...drill,
      level,
      assemble: {
        ...drill.assemble,
        distractors: ensureDistractors(drill.assemble, targetDist),
      },
      transform: {
        ...drill.transform,
        distractors: ensureDistractors(drill.transform, targetDist),
      },
    };
    updated.push(item);
    if (!byTheme.has(drill.theme)) byTheme.set(drill.theme, []);
    byTheme.get(drill.theme).push(item);
  }

  // Add hand-crafted extras for dasar and tobe
  updated.push(...IT_EXTRA_DRILLS);

  // For every non-dasar, non-tobe IT theme, derive Beginner & Intermediate drills
  for (const [theme, drills] of byTheme.entries()) {
    if (theme === "dasar" || theme === "tobe") continue;
    const begDrills = [];
    const seenSentences = new Set();
    for (const d of drills) {
      if (begDrills.length >= 4) break;
      const beg = makeBeginnerFromComplex(d, "beg");
      if (beg && !seenSentences.has(beg.assemble.sentence.toLowerCase())) {
        seenSentences.add(beg.assemble.sentence.toLowerCase());
        begDrills.push(beg);
      }
    }
    updated.push(...begDrills);

    const intDrills = [];
    for (let i = 0; i < begDrills.length && intDrills.length < 4; i++) {
      const tail = pickIntermediateTail(
        begDrills[i],
        i + theme.length,
        IT_INTERMEDIATE_TIME_TAILS,
        IT_INTERMEDIATE_CONTEXT_TAILS,
      );
      const inter = makeIntermediateFromBeginner(begDrills[i], "int", tail);
      if (inter) intDrills.push(inter);
    }
    updated.push(...intDrills);
  }

  writeFileSync(filePath, JSON.stringify(updated, null, 2) + "\n", "utf8");
  return updated;
}

function processHome() {
  const filePath = path.join(ROOT, "content", "home", "build", "drills.json");
  const raw = JSON.parse(readFileSync(filePath, "utf8"));
  const base = raw.filter(
    (d) =>
      !d.id.startsWith("beg-") &&
      !d.id.startsWith("int-") &&
      !d.id.startsWith("pro-"),
  );

  const byTheme = new Map();
  const updated = [];

  for (const drill of base) {
    const len = drill.assemble.tokens.length;
    const level = len <= 5 ? "beginner" : "intermediate";
    const targetDist = level === "beginner" ? 2 : 3;
    const item = {
      ...drill,
      level,
      assemble: {
        ...drill.assemble,
        distractors: ensureDistractors(drill.assemble, targetDist),
      },
      transform: {
        ...drill.transform,
        distractors: ensureDistractors(drill.transform, targetDist),
      },
    };
    updated.push(item);
    if (!byTheme.has(drill.theme)) byTheme.set(drill.theme, []);
    byTheme.get(drill.theme).push(item);
  }

  for (const [theme, drills] of byTheme.entries()) {
    const begList = drills.filter((d) => d.level === "beginner");
    const intList = drills.filter((d) => d.level === "intermediate");

    // Ensure at least 4 intermediate drills per theme
    if (intList.length < 4) {
      const needed = 4 - intList.length;
      for (let i = 0; i < begList.length && i < needed; i++) {
        const tail = pickIntermediateTail(
          begList[i],
          i + theme.length,
          HOME_INTERMEDIATE_TIME_TAILS,
          HOME_INTERMEDIATE_CONTEXT_TAILS,
        );
        const inter = makeIntermediateFromBeginner(begList[i], "int", tail);
        if (inter) updated.push(inter);
      }
    }

    // Add 4 Pro drills per theme
    const clauses = HOME_PRO_CLAUSES[theme] || HOME_PRO_CLAUSES.dasar;
    const sources = [...begList, ...intList];
    for (let i = 0; i < Math.min(4, sources.length, clauses.length); i++) {
      const pro = makeProFromSimple(sources[i], "pro", clauses[i]);
      updated.push(pro);
    }
  }

  writeFileSync(filePath, JSON.stringify(updated, null, 2) + "\n", "utf8");
  return updated;
}

function processParent() {
  const filePath = path.join(ROOT, "content", "parent", "build", "drills.json");
  const raw = JSON.parse(readFileSync(filePath, "utf8"));
  const base = raw.filter(
    (d) =>
      !d.id.startsWith("beg-") &&
      !d.id.startsWith("int-") &&
      !d.id.startsWith("pro-"),
  );

  const byTheme = new Map();
  const updated = [];

  for (const drill of base) {
    const item = {
      ...drill,
      level: "pro",
      assemble: {
        ...drill.assemble,
        distractors: ensureDistractors(drill.assemble, 4),
      },
      transform: {
        ...drill.transform,
        distractors: ensureDistractors(drill.transform, 4),
      },
    };
    updated.push(item);
    if (!byTheme.has(drill.theme)) byTheme.set(drill.theme, []);
    byTheme.get(drill.theme).push(item);
  }

  for (const [theme, drills] of byTheme.entries()) {
    const begDrills = [];
    const seen = new Set();
    for (const d of drills) {
      if (begDrills.length >= 4) break;
      const beg = makeBeginnerFromComplex(d, "beg");
      if (beg && !seen.has(beg.assemble.sentence.toLowerCase())) {
        seen.add(beg.assemble.sentence.toLowerCase());
        begDrills.push(beg);
      }
    }
    updated.push(...begDrills);

    const intDrills = [];
    for (let i = 0; i < begDrills.length && intDrills.length < 4; i++) {
      const tail = pickIntermediateTail(
        begDrills[i],
        i + theme.length,
        PARENT_INTERMEDIATE_TIME_TAILS,
        PARENT_INTERMEDIATE_CONTEXT_TAILS,
      );
      const inter = makeIntermediateFromBeginner(begDrills[i], "int", tail);
      if (inter) intDrills.push(inter);
    }
    updated.push(...intDrills);
  }

  writeFileSync(filePath, JSON.stringify(updated, null, 2) + "\n", "utf8");
  return updated;
}

const it = processIT();
const home = processHome();
const parent = processParent();

for (const [name, list] of [
  ["IT", it],
  ["HOME", home],
  ["PARENT", parent],
]) {
  const counts = { beginner: 0, intermediate: 0, pro: 0 };
  const themeCoverage = {};
  for (const d of list) {
    counts[d.level] = (counts[d.level] || 0) + 1;
    if (!themeCoverage[d.theme]) {
      themeCoverage[d.theme] = { beginner: 0, intermediate: 0, pro: 0 };
    }
    themeCoverage[d.theme][d.level]++;
  }
  const missingAny = Object.entries(themeCoverage).filter(
    ([, c]) => c.beginner === 0 || c.intermediate === 0 || c.pro === 0,
  );
  console.log(name, "total:", list.length, "byLevel:", counts, "themesMissingAnyLevel:", missingAny);
}
