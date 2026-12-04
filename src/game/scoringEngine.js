// Konstanta perolehan poin sesuai PRD Bagian 5.6 dan TDD Bagian 5.3
export const BASE_CORRECT_POINTS = 600;
export const MAX_SPEED_BONUS = 400;
export const MIN_SPEED_BONUS_NO_TIMER = 100;
export const FOOL_PLAYER_POINTS = 500;

// Menghitung seluruh poin tebakan benar, bonus kecepatan, dan poin menipu dalam satu ronde
export function calculateRoundScores({
  displayOptions = [],
  votes = new Map(),
  timerEnabled = true,
  votingDurationSec = 30,
}) {
  const optionMap = new Map(displayOptions.map((opt) => [opt.optionId, opt]));
  const voteEntries = Array.from(votes.entries());

  // Kelompokkan pemilih berdasarkan optionId untuk memproses pemenang & korban tiap decoy
  const votersByOption = new Map();
  for (const [playerId, voteData] of voteEntries) {
    if (!votersByOption.has(voteData.optionId)) {
      votersByOption.set(voteData.optionId, []);
    }
    votersByOption.get(voteData.optionId).push({
      playerId,
      responseTimeMs: Math.max(0, Number(voteData.responseTimeMs) || 0),
    });
  }

  const voteResults = new Map();
  const correctVoters = [];

  for (const [playerId, voteData] of voteEntries) {
    const chosenOption = optionMap.get(voteData.optionId);
    if (!chosenOption) continue;

    if (chosenOption.isReal) {
      correctVoters.push({
        playerId,
        chosenText: chosenOption.text,
        responseTimeMs: Math.max(0, Number(voteData.responseTimeMs) || 0),
      });
    } else {
      voteResults.set(playerId, {
        optionId: chosenOption.optionId,
        chosenText: chosenOption.text,
        isCorrect: false,
        responseTimeMs: Math.max(0, Number(voteData.responseTimeMs) || 0),
        basePoints: 0,
        speedBonus: 0,
        pointsEarned: 0,
        fooledByAuthorIds: [...(chosenOption.authorIds || [])],
      });
    }
  }

  // Hitung skor untuk pemain yang berhasil menebak jawaban asli
  const totalVotingMs = Math.max(1, Number(votingDurationSec) || 30) * 1000;
  const sortedCorrect = [...correctVoters].sort(
    (a, b) => a.responseTimeMs - b.responseTimeMs
  );
  const k = sortedCorrect.length;

  sortedCorrect.forEach((entry, rank) => {
    let speedBonus = 0;

    if (timerEnabled) {
      const ratio = Math.max(0, Math.min(1, 1 - entry.responseTimeMs / totalVotingMs));
      speedBonus = Math.round(MAX_SPEED_BONUS * ratio);
    } else {
      // Mode Timer OFF: tercepat mendapat +400, menurun proporsional hingga minimal +100
      const span = MAX_SPEED_BONUS - MIN_SPEED_BONUS_NO_TIMER;
      speedBonus =
        k === 1
          ? MAX_SPEED_BONUS
          : Math.round(MAX_SPEED_BONUS - (rank / (k - 1)) * span);
    }

    voteResults.set(entry.playerId, {
      optionId: "real_answer",
      chosenText: entry.chosenText,
      isCorrect: true,
      responseTimeMs: entry.responseTimeMs,
      basePoints: BASE_CORRECT_POINTS,
      speedBonus,
      pointsEarned: BASE_CORRECT_POINTS + speedBonus,
      fooledByAuthorIds: [],
    });
  });

  // Hitung poin menipu (+500 x jumlah korban) bagi setiap pembuat decoy yang dipilih
  const decoyOutcomes = [];
  const decoyPointsByAuthor = new Map();

  for (const option of displayOptions) {
    if (option.isReal) continue;
    const voters = votersByOption.get(option.optionId) || [];
    const victimIds = voters.map((v) => v.playerId);
    const victimCount = victimIds.length;
    const pointsPerAuthor = victimCount * FOOL_PLAYER_POINTS;

    if (victimCount > 0) {
      for (const authorId of option.authorIds || []) {
        const prev = decoyPointsByAuthor.get(authorId) || {
          points: 0,
          victimsCount: 0,
        };
        decoyPointsByAuthor.set(authorId, {
          points: prev.points + pointsPerAuthor,
          victimsCount: prev.victimsCount + victimCount,
        });
      }
    }

    decoyOutcomes.push({
      optionId: option.optionId,
      label: option.label,
      text: option.text,
      authorIds: [...(option.authorIds || [])],
      victimIds,
      victimCount,
      pointsPerAuthor,
    });
  }

  // Urutkan antrean reveal decoy berpemilih dari korban paling sedikit ke paling banyak
  const revealQueue = decoyOutcomes
    .filter((d) => d.victimCount >= 1)
    .sort((a, b) => {
      if (a.victimCount !== b.victimCount) {
        return a.victimCount - b.victimCount;
      }
      return a.label.localeCompare(b.label);
    })
    .map((d) => d.optionId);

  return {
    voteResults,
    decoyOutcomes,
    decoyPointsByAuthor,
    correctWinnerIds: sortedCorrect.map((v) => v.playerId),
    revealQueue,
  };
}

// Menemukan jawaban palsu dengan korban terbanyak sepanjang permainan (Karangan Terbaik / Best Lie)
function findBestLie(completedRounds = [], playerMap = new Map()) {
  const grouped = new Map();

  for (const round of completedRounds || []) {
    for (const decoy of round.decoys || []) {
      if (!decoy.victimsCount || decoy.victimsCount <= 0) continue;
      const key = `${round.roundNumber}::${decoy.normalizedText}`;

      if (!grouped.has(key)) {
        grouped.set(key, {
          roundNumber: round.roundNumber,
          decoyText: decoy.rawText,
          victimsCount: decoy.victimsCount,
          authorIds: [decoy.playerId],
        });
      } else {
        const entry = grouped.get(key);
        if (!entry.authorIds.includes(decoy.playerId)) {
          entry.authorIds.push(decoy.playerId);
        }
        entry.victimsCount = Math.max(entry.victimsCount, decoy.victimsCount);
      }
    }
  }

  const best = Array.from(grouped.values()).sort(
    (a, b) => b.victimsCount - a.victimsCount || a.roundNumber - b.roundNumber
  )[0];

  if (!best) return null;

  const authors = best.authorIds.map((pid) => {
    const p = playerMap.get(pid);
    return {
      playerId: pid,
      nickname: p?.nickname || "Pemain",
      colorPaletteId: p?.colorPaletteId || "#AC3232|#F3F1D8",
    };
  });

  return {
    awardKey: "BEST_LIE",
    title: "Karangan Terbaik",
    subtitle: "Best Lie",
    decoyText: best.decoyText,
    roundNumber: best.roundNumber,
    victimsCount: best.victimsCount,
    authorIds: best.authorIds,
    playerId: authors[0]?.playerId || null,
    nickname: authors.map((a) => a.nickname).join(" & "),
    colorPaletteId: authors[0]?.colorPaletteId || "#AC3232|#F3F1D8",
    metricLabel: `Mengecoh ${best.victimsCount} pemain`,
  };
}

// Menghitung peringkat akhir, Top 3 Podium, Karangan Terbaik, serta Penghargaan Spesial permainan
export function computeAwardsAndLeaderboard(
  playersList = [],
  completedRounds = []
) {
  const normalizedPlayers = playersList.map((p) => {
    const stats = p.stats || {};
    const correctCount = stats.correctCount || 0;
    const wrongCount = stats.wrongCount || 0;
    const fooledOthersCount = stats.fooledOthersCount || 0;
    const fooledByCount = stats.fooledByCount || 0;
    const totalCorrectResponseMs = stats.totalCorrectResponseMs || 0;
    const avgAnswerMs =
      correctCount > 0 ? Math.round(totalCorrectResponseMs / correctCount) : 0;

    return {
      playerId: p.playerId,
      nickname: p.nickname,
      colorPaletteId: p.colorPaletteId,
      score: p.score || 0,
      correctCount,
      wrongCount,
      fooledOthersCount,
      fooledByCount,
      avgAnswerMs,
      isConnected: Boolean(p.isConnected),
    };
  });

  // Urutkan papan peringkat: skor desc -> benar desc -> nipu desc -> respon tercepat -> nama
  const sorted = [...normalizedPlayers].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    if (b.fooledOthersCount !== a.fooledOthersCount) {
      return b.fooledOthersCount - a.fooledOthersCount;
    }
    if (a.avgAnswerMs !== b.avgAnswerMs) {
      if (a.avgAnswerMs === 0) return 1;
      if (b.avgAnswerMs === 0) return -1;
      return a.avgAnswerMs - b.avgAnswerMs;
    }
    return a.nickname.localeCompare(b.nickname);
  });

  const playerMap = new Map(sorted.map((p) => [p.playerId, p]));
  const specialAwards = [];
  const primaryTitleByPlayer = new Map();

  // 1. Raja Tipu: pemain dengan jumlah korban menipu terbanyak (> 0)
  const rajaTipu = [...sorted]
    .filter((p) => p.fooledOthersCount > 0)
    .sort((a, b) => {
      if (b.fooledOthersCount !== a.fooledOthersCount) {
        return b.fooledOthersCount - a.fooledOthersCount;
      }
      return b.score - a.score;
    })[0];

  if (rajaTipu) {
    specialAwards.push({
      awardKey: "RAJA_TIPU",
      title: "Raja Tipu",
      subtitle: "Paling Banyak Nipu",
      playerId: rajaTipu.playerId,
      nickname: rajaTipu.nickname,
      colorPaletteId: rajaTipu.colorPaletteId,
      metricLabel: `${rajaTipu.fooledOthersCount}x Menipu`,
    });
    primaryTitleByPlayer.set(rajaTipu.playerId, "Raja Tipu");
  }

  // 2. Korban Hoaks: pemain yang paling sering tertipu jawaban palsu (> 0)
  const korbanHoaks = [...sorted]
    .filter((p) => p.fooledByCount > 0)
    .sort((a, b) => {
      if (b.fooledByCount !== a.fooledByCount) {
        return b.fooledByCount - a.fooledByCount;
      }
      return a.score - b.score;
    })[0];

  if (korbanHoaks) {
    specialAwards.push({
      awardKey: "KORBAN_HOAKS",
      title: "Korban Hoaks",
      subtitle: "Paling Banyak Tertipu",
      playerId: korbanHoaks.playerId,
      nickname: korbanHoaks.nickname,
      colorPaletteId: korbanHoaks.colorPaletteId,
      metricLabel: `${korbanHoaks.fooledByCount}x Tertipu`,
    });
    if (!primaryTitleByPlayer.has(korbanHoaks.playerId)) {
      primaryTitleByPlayer.set(korbanHoaks.playerId, "Korban Hoaks");
    }
  }

  // 3. Detektif Sejati: tebakan benar terbanyak (tie-breaker: avgAnswerMs tercepat)
  const detektifSejati = [...sorted]
    .filter((p) => p.correctCount > 0)
    .sort((a, b) => {
      if (b.correctCount !== a.correctCount) {
        return b.correctCount - a.correctCount;
      }
      return a.avgAnswerMs - b.avgAnswerMs;
    })[0];

  if (detektifSejati) {
    specialAwards.push({
      awardKey: "DETEKTIF_SEJATI",
      title: "Detektif Sejati",
      subtitle: "Akurasi Tertinggi",
      playerId: detektifSejati.playerId,
      nickname: detektifSejati.nickname,
      colorPaletteId: detektifSejati.colorPaletteId,
      metricLabel: `${detektifSejati.correctCount} Tebakan Benar`,
    });
    if (!primaryTitleByPlayer.has(detektifSejati.playerId)) {
      primaryTitleByPlayer.set(detektifSejati.playerId, "Detektif Sejati");
    }
  }

  // 4. Si Kilat: rata-rata waktu jawab benar tercepat (minimal 1 tebakan benar)
  const siKilat = [...sorted]
    .filter((p) => p.correctCount > 0 && p.avgAnswerMs > 0)
    .sort((a, b) => {
      if (a.avgAnswerMs !== b.avgAnswerMs) {
        return a.avgAnswerMs - b.avgAnswerMs;
      }
      return b.correctCount - a.correctCount;
    })[0];

  if (siKilat) {
    specialAwards.push({
      awardKey: "SI_KILAT",
      title: "Si Kilat",
      subtitle: "Respon Tercepat",
      playerId: siKilat.playerId,
      nickname: siKilat.nickname,
      colorPaletteId: siKilat.colorPaletteId,
      metricLabel: `${(siKilat.avgAnswerMs / 1000).toFixed(1)} dtk`,
    });
    if (!primaryTitleByPlayer.has(siKilat.playerId)) {
      primaryTitleByPlayer.set(siKilat.playerId, "Si Kilat");
    }
  }

  // 5. Karangan Terbaik (Best Lie): jawaban palsu paling banyak menipu korban
  const bestLie = findBestLie(completedRounds, playerMap);
  if (bestLie) {
    specialAwards.push(bestLie);
  }

  const fallbackTitles = [
    "Strategis Andal",
    "Pemburu Poin",
    "Penantang Tangguh",
  ];

  const fullLeaderboard = sorted.map((player, idx) => {
    const rank = idx + 1;
    const assignedTitle =
      primaryTitleByPlayer.get(player.playerId) ||
      (rank <= 3 ? fallbackTitles[rank - 1] : null);

    return {
      ...player,
      rank,
      title: assignedTitle,
      awardTitle: assignedTitle,
    };
  });

  const top3 = fullLeaderboard.slice(0, 3);

  return {
    fullLeaderboard,
    top3,
    specialAwards,
    bestLie,
  };
}
