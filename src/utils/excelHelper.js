import path from "node:path";
import ExcelJS from "exceljs";
import XLSX from "xlsx";

const MAX_QUESTIONS = 50;
const MAX_QUESTION_LEN = 500;
const MAX_ANSWER_LEN = 80;
const MAX_EXPLANATION_LEN = 500;

// Membuat buffer file Excel (.xlsx) template resmi dengan 2 baris contoh soal
export function generateTemplateWorkbookBuffer() {
  const rows = [
    ["no", "pertanyaan", "jawaban_benar", "pembahasan"],
    [
      1,
      "Tokoh yang mengetik teks proklamasi kemerdekaan Indonesia adalah...",
      "Sayuti Melik",
      "Sayuti Melik mengetik naskah proklamasi di rumah Laksamana Maeda pada 17 Agustus 1945.",
    ],
    [
      2,
      "Peristiwa penculikan Soekarno dan Hatta oleh golongan muda ke luar Jakarta pada 16 Agustus 1945 dikenal dengan peristiwa...",
      "Rengasdengklok",
      "Golongan muda membawa Soekarno dan Hatta ke Rengasdengklok agar segera memproklamasikan kemerdekaan tanpa pengaruh Jepang.",
    ],
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet["!cols"] = [
    { wch: 6 },
    { wch: 65 },
    { wch: 24 },
    { wch: 65 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Template_Soal");

  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}

// Membaca dan memvalidasi file unggahan .xlsx atau .csv menjadi daftar objek soal siap simpan
export function parseQuizFileBuffer(buffer, originalFilename) {
  const ext = path.extname(originalFilename || "").toLowerCase();
  let workbook;

  try {
    if (ext === ".csv") {
      // Hapus UTF-8 BOM jika file CSV dibuat dari Microsoft Excel
      const csvText = buffer.toString("utf-8").replace(/^\uFEFF/, "");
      workbook = XLSX.read(csvText, { type: "string", raw: false });
    } else {
      workbook = XLSX.read(buffer, { type: "buffer", raw: false });
    }
  } catch {
    throw new Error(
      "File tidak dapat dibaca. Pastikan file .xlsx atau .csv tidak rusak."
    );
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("File tidak memiliki sheet/lembar data.");
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
    blankrows: false,
  });

  if (!Array.isArray(rawRows) || rawRows.length < 2) {
    throw new Error(
      "File kosong atau belum memiliki baris soal. Gunakan template resmi CHRONICA."
    );
  }

  // Normalisasi nama kolom header pada baris pertama
  const headers = rawRows[0].map((cell) =>
    String(cell ?? "")
      .trim()
      .toLowerCase()
  );

  const questionColIdx = headers.indexOf("pertanyaan");
  const answerColIdx = headers.indexOf("jawaban_benar");
  const explanationColIdx = headers.findIndex(
    (h) => h === "pembahasan" || h.startsWith("pembahasan")
  );

  if (questionColIdx === -1 || answerColIdx === -1) {
    throw new Error(
      "Struktur kolom tidak sesuai template. Wajib memiliki kolom 'pertanyaan' dan 'jawaban_benar'."
    );
  }

  const questions = [];

  for (let i = 1; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    const rowNumber = i + 1;

    // Lewati baris yang seluruh selnya kosong
    const hasAnyContent =
      Array.isArray(row) &&
      row.some((cell) => String(cell ?? "").trim().length > 0);
    if (!hasAnyContent) {
      continue;
    }

    const questionText = String(row[questionColIdx] ?? "").trim();
    const correctAnswer = String(row[answerColIdx] ?? "").trim();
    const explanation =
      explanationColIdx !== -1
        ? String(row[explanationColIdx] ?? "").trim()
        : "";

    if (!questionText || !correctAnswer) {
      throw new Error(
        `Baris ${rowNumber}: kolom 'pertanyaan' dan 'jawaban_benar' wajib diisi.`
      );
    }

    if (questionText.length > MAX_QUESTION_LEN) {
      throw new Error(
        `Baris ${rowNumber}: panjang pertanyaan maksimal ${MAX_QUESTION_LEN} karakter.`
      );
    }

    if (correctAnswer.length > MAX_ANSWER_LEN) {
      throw new Error(
        `Baris ${rowNumber}: panjang jawaban_benar maksimal ${MAX_ANSWER_LEN} karakter agar muat di kartu voting.`
      );
    }

    if (explanation.length > MAX_EXPLANATION_LEN) {
      throw new Error(
        `Baris ${rowNumber}: panjang pembahasan maksimal ${MAX_EXPLANATION_LEN} karakter.`
      );
    }

    questions.push({
      orderIndex: questions.length + 1,
      questionText,
      correctAnswer,
      explanation: explanation || null,
    });
  }

  if (questions.length === 0) {
    throw new Error("Minimal harus ada 1 soal valid di dalam file.");
  }

  if (questions.length > MAX_QUESTIONS) {
    throw new Error(
      `Jumlah soal maksimal adalah ${MAX_QUESTIONS} butir per paket kuis.`
    );
  }

  return questions;
}

// Memformat tanggal sesi ke zona waktu Indonesia untuk laporan Excel
function formatDateId(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Konstanta gaya visual laporan Excel sesuai Design System CHRONICA
const EXCEL_STYLES = {
  navyFill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF2B2D42" } },
  coralFill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFE57373" } },
  creamFill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAF6F4" } },
  whiteFill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } },
  goldFill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } },
  greenFill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } },
  redFill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } },
  thinBorder: {
    top: { style: "thin", color: { argb: "FFD1D5DB" } },
    left: { style: "thin", color: { argb: "FFD1D5DB" } },
    bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
    right: { style: "thin", color: { argb: "FFD1D5DB" } },
  },
  fontFamily: "Calibri",
};

// Menghitung estimasi tinggi baris dinamis agar teks panjang tidak terpotong
function estimateRowHeight(textsWithWidths, minHeight = 24) {
  let maxLines = 1;
  for (const [text, colWidth] of textsWithWidths) {
    const str = String(text ?? "");
    if (!str) continue;
    const effectiveWidth = Math.max(10, (colWidth || 20) - 3);
    const lines = str
      .split(/\r?\n/)
      .reduce((acc, part) => acc + Math.max(1, Math.ceil(part.length / effectiveWidth)), 0);
    if (lines > maxLines) maxLines = lines;
  }
  return Math.max(minHeight, maxLines * 16 + 8);
}

// Menulis banner judul dan blok ringkasan sesi yang rapi di bagian atas worksheet
function applyBannerAndSummary(sheet, { title, lastColLetter, summaryPairs }) {
  // Baris 1: Banner judul penuh selebar tabel
  sheet.mergeCells(`A1:${lastColLetter}1`);
  const bannerRow = sheet.getRow(1);
  bannerRow.height = 34;
  const bannerCell = sheet.getCell("A1");
  bannerCell.value = title;
  bannerCell.font = {
    name: EXCEL_STYLES.fontFamily,
    size: 14,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  bannerCell.fill = EXCEL_STYLES.navyFill;
  bannerCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  // Baris 2..N: Blok ringkasan sesi (label di A, nilai di-merge di B:C)
  let currentRowNum = 2;
  for (const [label, value] of summaryPairs) {
    const row = sheet.getRow(currentRowNum);
    sheet.mergeCells(`B${currentRowNum}:C${currentRowNum}`);

    const labelCell = row.getCell(1);
    labelCell.value = label;
    labelCell.font = {
      name: EXCEL_STYLES.fontFamily,
      size: 11,
      bold: true,
      color: { argb: "FF2B2D42" },
    };
    labelCell.fill = EXCEL_STYLES.creamFill;
    labelCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    const valueCell = row.getCell(2);
    valueCell.value = value ?? "-";
    valueCell.font = {
      name: EXCEL_STYLES.fontFamily,
      size: 11,
      color: { argb: "FF1F2937" },
    };
    valueCell.fill = EXCEL_STYLES.whiteFill;
    valueCell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };

    for (let col = 1; col <= 3; col += 1) {
      row.getCell(col).border = EXCEL_STYLES.thinBorder;
    }

    row.height = estimateRowHeight([[String(value ?? ""), 38]], 22);
    currentRowNum += 1;
  }

  // 1 baris pemisah sebelum header tabel utama
  const spacerRow = sheet.getRow(currentRowNum);
  spacerRow.height = 10;
  return currentRowNum + 1;
}

// Membuat buffer file Excel (.xlsx) 2 sheet (Rekap_Siswa dan Analisis_Soal) berdesain rapi untuk guru
export async function generateSessionReportWorkbookBuffer(analyticsData) {
  const { summary, studentRecap = [], questionAnalysis = [] } = analyticsData;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CHRONICA";
  workbook.created = new Date();

  // ================= SHEET 1: REKAP_SISWA =================
  const rekapSheet = workbook.addWorksheet("Rekap_Siswa");
  const rekapWidths = [12, 26, 14, 10, 14, 15, 14, 22, 24, 38];
  rekapWidths.forEach((width, idx) => {
    rekapSheet.getColumn(idx + 1).width = width;
  });

  const rekapHeaderRowNum = applyBannerAndSummary(rekapSheet, {
    title: "LAPORAN HASIL SESI PEMBELAJARAN CHRONICA",
    lastColLetter: "J",
    summaryPairs: [
      ["Judul Kuis", summary.quizTitle || "-"],
      ["Kode Lobby (PIN)", summary.pin || "-"],
      ["Tanggal Sesi", formatDateId(summary.startedAt)],
      ["Mode Timer", summary.timerEnabled ? "Aktif" : "Nonaktif"],
      ["Jumlah Pemain", Number(summary.playerCount || 0)],
      ["Jumlah Soal", Number(summary.roundCount || 0)],
      ["Rata-rata Akurasi Kelas", `${Number(summary.avgAccuracyPercent || 0)}%`],
    ],
  });

  const rekapHeaders = [
    "Peringkat",
    "Nama Siswa",
    "Total Poin",
    "Benar",
    "Salah/Ketipu",
    "Jumlah Menipu",
    "Akurasi (%)",
    "Rata-rata Respon (dtk)",
    "Gelar / Penghargaan",
    "Jawaban Palsu Paling Kreatif",
  ];

  const rekapHeaderRow = rekapSheet.getRow(rekapHeaderRowNum);
  rekapHeaderRow.height = 28;
  rekapHeaders.forEach((headerText, idx) => {
    const cell = rekapHeaderRow.getCell(idx + 1);
    cell.value = headerText;
    cell.font = {
      name: EXCEL_STYLES.fontFamily,
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = EXCEL_STYLES.coralFill;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = EXCEL_STYLES.thinBorder;
  });

  rekapSheet.views = [{ state: "frozen", ySplit: rekapHeaderRowNum }];
  rekapSheet.autoFilter = `A${rekapHeaderRowNum}:J${rekapHeaderRowNum}`;

  if (studentRecap.length === 0) {
    const emptyRow = rekapSheet.getRow(rekapHeaderRowNum + 1);
    rekapSheet.mergeCells(`A${rekapHeaderRowNum + 1}:J${rekapHeaderRowNum + 1}`);
    const cell = emptyRow.getCell(1);
    cell.value = "Belum ada data siswa yang tercatat pada sesi ini.";
    cell.font = { name: EXCEL_STYLES.fontFamily, size: 11, italic: true, color: { argb: "FF6B7280" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    emptyRow.height = 24;
  } else {
    studentRecap.forEach((s, idx) => {
      const rowNum = rekapHeaderRowNum + 1 + idx;
      const row = rekapSheet.getRow(rowNum);
      const isStripe = idx % 2 === 1;
      const baseFill = isStripe ? EXCEL_STYLES.creamFill : EXCEL_STYLES.whiteFill;
      const avgSec = s.avgAnswerMs > 0 ? Number((s.avgAnswerMs / 1000).toFixed(2)) : 0;
      const creativeLabel = s.mostCreativeDecoy
        ? `"${s.mostCreativeDecoy.text}" (${s.mostCreativeDecoy.victimsCount} korban)`
        : "-";
      const accuracyVal = Number(s.accuracyPercent || 0);

      const values = [
        Number(s.rank || idx + 1),
        s.nickname || "-",
        Number(s.finalScore || 0),
        Number(s.correctCount || 0),
        Number(s.wrongCount || 0),
        Number(s.fooledOthersCount || 0),
        accuracyVal,
        avgSec,
        s.awardTitle || "-",
        creativeLabel,
      ];

      values.forEach((val, colIdx) => {
        const colNumber = colIdx + 1;
        const cell = row.getCell(colNumber);
        cell.value = val;
        cell.fill = baseFill;
        cell.border = EXCEL_STYLES.thinBorder;
        cell.font = {
          name: EXCEL_STYLES.fontFamily,
          size: 11,
          color: { argb: "FF1F2937" },
        };

        const isTextCol = colNumber === 2 || colNumber === 9 || colNumber === 10;
        cell.alignment = {
          vertical: "middle",
          horizontal: isTextCol ? "left" : "center",
          wrapText: isTextCol,
        };

        // Format angka rapi
        if (colNumber === 3 || colNumber === 4 || colNumber === 5 || colNumber === 6) {
          cell.numFmt = "#,##0";
        } else if (colNumber === 7) {
          cell.numFmt = '0"%"';
        } else if (colNumber === 8) {
          cell.numFmt = "0.00";
        }

        // Highlight Juara #1 (emas lembut) & Akurasi Tinggi >= 75% (hijau lembut)
        if (colNumber === 1 && Number(s.rank) === 1) {
          cell.fill = EXCEL_STYLES.goldFill;
          cell.font = {
            name: EXCEL_STYLES.fontFamily,
            size: 11,
            bold: true,
            color: { argb: "FF92400E" },
          };
        } else if (colNumber === 7 && accuracyVal >= 75) {
          cell.fill = EXCEL_STYLES.greenFill;
          cell.font = {
            name: EXCEL_STYLES.fontFamily,
            size: 11,
            bold: true,
            color: { argb: "FF166534" },
          };
        }
      });

      row.height = estimateRowHeight(
        [
          [s.nickname, rekapWidths[1]],
          [s.awardTitle, rekapWidths[8]],
          [creativeLabel, rekapWidths[9]],
        ],
        24
      );
    });
  }

  // ================= SHEET 2: ANALISIS_SOAL =================
  const soalSheet = workbook.addWorksheet("Analisis_Soal");
  const soalWidths = [10, 52, 26, 15, 16, 15, 48];
  soalWidths.forEach((width, idx) => {
    soalSheet.getColumn(idx + 1).width = width;
  });

  const soalHeaderRowNum = applyBannerAndSummary(soalSheet, {
    title: "ANALISIS BUTIR SOAL & MISKONSEPSI SISWA",
    lastColLetter: "G",
    summaryPairs: [
      ["Judul Kuis", summary.quizTitle || "-"],
      ["Kode Lobby (PIN)", summary.pin || "-"],
      ["Jumlah Soal", Number(summary.roundCount || questionAnalysis.length || 0)],
    ],
  });

  const soalHeaders = [
    "Ronde",
    "Pertanyaan",
    "Jawaban Benar",
    "Benar (Orang)",
    "Terkecoh (Orang)",
    "Akurasi (%)",
    "Jawaban Palsu Terbanyak Mengecoh (Miskonsepsi)",
  ];

  const soalHeaderRow = soalSheet.getRow(soalHeaderRowNum);
  soalHeaderRow.height = 28;
  soalHeaders.forEach((headerText, idx) => {
    const cell = soalHeaderRow.getCell(idx + 1);
    cell.value = headerText;
    cell.font = {
      name: EXCEL_STYLES.fontFamily,
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = EXCEL_STYLES.coralFill;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = EXCEL_STYLES.thinBorder;
  });

  soalSheet.views = [{ state: "frozen", ySplit: soalHeaderRowNum }];
  soalSheet.autoFilter = `A${soalHeaderRowNum}:G${soalHeaderRowNum}`;

  if (questionAnalysis.length === 0) {
    const emptyRow = soalSheet.getRow(soalHeaderRowNum + 1);
    soalSheet.mergeCells(`A${soalHeaderRowNum + 1}:G${soalHeaderRowNum + 1}`);
    const cell = emptyRow.getCell(1);
    cell.value = "Belum ada data analisis soal yang tercatat pada sesi ini.";
    cell.font = { name: EXCEL_STYLES.fontFamily, size: 11, italic: true, color: { argb: "FF6B7280" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    emptyRow.height = 24;
  } else {
    questionAnalysis.forEach((q, idx) => {
      const rowNum = soalHeaderRowNum + 1 + idx;
      const row = soalSheet.getRow(rowNum);
      const isStripe = idx % 2 === 1;
      const baseFill = isStripe ? EXCEL_STYLES.creamFill : EXCEL_STYLES.whiteFill;
      const topDecoysText =
        q.topDecoys && q.topDecoys.length > 0
          ? q.topDecoys
              .map((d) => `${d.text} (${d.victimsCount} korban)`)
              .join("; ")
          : "-";
      const accuracyVal = Number(q.correctPercent || 0);

      const values = [
        Number(q.roundNumber || idx + 1),
        q.questionText || "-",
        q.correctAnswer || "-",
        Number(q.correctCount || 0),
        Number(q.fooledCount || 0),
        accuracyVal,
        topDecoysText,
      ];

      values.forEach((val, colIdx) => {
        const colNumber = colIdx + 1;
        const cell = row.getCell(colNumber);
        cell.value = val;
        cell.fill = baseFill;
        cell.border = EXCEL_STYLES.thinBorder;
        cell.font = {
          name: EXCEL_STYLES.fontFamily,
          size: 11,
          color: { argb: "FF1F2937" },
        };

        const isTextCol = colNumber === 2 || colNumber === 3 || colNumber === 7;
        cell.alignment = {
          vertical: "middle",
          horizontal: isTextCol ? "left" : "center",
          wrapText: isTextCol,
        };

        if (colNumber === 1 || colNumber === 4 || colNumber === 5) {
          cell.numFmt = "#,##0";
        } else if (colNumber === 6) {
          cell.numFmt = '0"%"';
          if (accuracyVal >= 75) {
            cell.fill = EXCEL_STYLES.greenFill;
            cell.font = {
              name: EXCEL_STYLES.fontFamily,
              size: 11,
              bold: true,
              color: { argb: "FF166534" },
            };
          } else if (accuracyVal < 40) {
            cell.fill = EXCEL_STYLES.redFill;
            cell.font = {
              name: EXCEL_STYLES.fontFamily,
              size: 11,
              bold: true,
              color: { argb: "FF991B1B" },
            };
          }
        }
      });

      row.height = estimateRowHeight(
        [
          [q.questionText, soalWidths[1]],
          [q.correctAnswer, soalWidths[2]],
          [topDecoysText, soalWidths[6]],
        ],
        24
      );
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
