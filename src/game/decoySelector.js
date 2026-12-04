// Algoritma pengacakan Fisher-Yates murni (tidak mengubah array asli)
export function fisherYatesShuffle(items, rng = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Menormalkan teks jawaban (trim spasi tepi, rapikan spasi ganda, lowercase)
export function normalizeAnswer(text) {
  return String(text || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

// Mengecek apakah ketikan jawaban palsu siswa identik dengan jawaban asli soal
export function matchesRealAnswer(inputText, correctAnswer) {
  const normalizedInput = normalizeAnswer(inputText);
  const normalizedReal = normalizeAnswer(correctAnswer);
  return normalizedInput.length > 0 && normalizedInput === normalizedReal;
}

// Menggabungkan decoy identik, memilih maksimal 5 decoy (Top-3 + 2 Random), lalu mengacak bersama jawaban asli
export function buildDisplayOptions(decoyEntries, correctAnswer, rng = Math.random) {
  // 1. Gabungkan jawaban palsu yang identik setelah normalisasi
  const groupMap = new Map();
  for (const entry of decoyEntries) {
    const normalized = entry.normalizedText || normalizeAnswer(entry.rawText);
    if (!normalized) continue;

    if (!groupMap.has(normalized)) {
      groupMap.set(normalized, {
        text: String(entry.rawText || "").trim().replace(/\s+/g, " "),
        normalizedText: normalized,
        authorIds: [entry.playerId],
        count: 1,
      });
    } else {
      const group = groupMap.get(normalized);
      if (!group.authorIds.includes(entry.playerId)) {
        group.authorIds.push(entry.playerId);
      }
      group.count += 1;
    }
  }

  const groups = Array.from(groupMap.values());
  let selectedDecoys = [];

  if (groups.length <= 5) {
    selectedDecoys = groups;
  } else {
    // 2. Acak dulu sebelum sort agar tie-breaking pada frekuensi sama tetap adil
    const shuffled = fisherYatesShuffle(groups, rng);
    shuffled.sort((a, b) => b.count - a.count);

    // Ambil 3 kelompok terpopuler + 2 kelompok acak murni dari sisanya
    const top3 = shuffled.slice(0, 3);
    const remaining = fisherYatesShuffle(shuffled.slice(3), rng);
    const random2 = remaining.slice(0, 2);

    selectedDecoys = [...top3, ...random2];
  }

  // 3. Gabungkan maksimal 5 decoy dengan 1 jawaban asli lalu acak posisi A-F
  const combined = [
    ...selectedDecoys.map((decoy, idx) => ({
      optionId: `decoy_${idx}`,
      text: decoy.text,
      normalizedText: decoy.normalizedText,
      isReal: false,
      authorIds: [...decoy.authorIds],
    })),
    {
      optionId: "real_answer",
      text: String(correctAnswer || "").trim(),
      normalizedText: normalizeAnswer(correctAnswer),
      isReal: true,
      authorIds: [],
    },
  ];

  const finalOptions = fisherYatesShuffle(combined, rng);
  const labels = ["A", "B", "C", "D", "E", "F"];

  return finalOptions.map((opt, idx) => ({
    ...opt,
    label: labels[idx],
  }));
}

// Menyaring opsi jawaban untuk dikirim ke client saat VOTING (Anti-Cheat: tanpa isReal & correctAnswer)
export function sanitizeOptionsForClient(displayOptions, playerId = null) {
  return (displayOptions || []).map((opt) => ({
    optionId: opt.optionId,
    label: opt.label,
    text: opt.text,
    isOwnDecoy: Boolean(
      playerId && Array.isArray(opt.authorIds) && opt.authorIds.includes(playerId)
    ),
  }));
}
