import path from "node:path";
import ExcelJS from "exceljs";

const MAX_UPLOAD_BUFFER_BYTES = 2 * 1024 * 1024;

const MAX_QUESTIONS = 25;
const MAX_EXPLORE_QUESTIONS = 25;
const MAX_QUESTION_LEN = 500;
const MAX_ANSWER_LEN = 80;
const MAX_OPTION_LEN = 200;
const MAX_EXPLANATION_LEN = 500;
const MAX_UPLOAD_SCAN_ROWS = 40;

// Mencegah Excel Formula Injection (=, +, -, @, tab, CR) saat ekspor string input pengguna
export function sanitizeExcelCell(value) {
  if (typeof value !== "string") return value;
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function addRowsWithWidths(sheet, rows, widths) {
  widths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });
  rows.forEach((rowVals, rIdx) => {
    const row = sheet.getRow(rIdx + 1);
    rowVals.forEach((val, cIdx) => {
      row.getCell(cIdx + 1).value = val;
    });
  });
}

// Membuat buffer file Excel (.xlsx) template resmi Mode Tipu-Tipu dengan 2 baris contoh soal
export async function generateTemplateWorkbookBuffer() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CHRONICA";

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

  const worksheet = workbook.addWorksheet("Template_Soal");
  addRowsWithWidths(worksheet, rows, [6, 65, 24, 65]);

  const guideRows = [
    ["PANDUAN PENGISIAN TEMPLATE SOAL MODE TIPU-TIPU — CHRONICA"],
    ["Aturan Umum", "Isi soal pada sheet pertama (Template_Soal) mulai dari baris ke-2. Minimal 1 soal, maksimal 25 soal per paket. Ukuran file maks. 2MB."],
    [],
    ["Nama Kolom", "Status", "Aturan Panjang & Format", "Contoh Pengisian"],
    ["no", "Opsional", "Nomor urut soal (angka 1 s.d. 25).", "1"],
    ["pertanyaan", "Wajib", "Teks pertanyaan kuis (maksimal 500 karakter).", "Tokoh yang mengetik teks proklamasi kemerdekaan Indonesia adalah..."],
    ["jawaban_benar", "Wajib", "Jawaban asli singkat (1-4 kata, maksimal 80 karakter) agar pas di layar voting.", "Sayuti Melik"],
    ["pembahasan", "Opsional", "Penjelasan singkat saat jawaban benar ditampilkan (maksimal 500 karakter).", "Sayuti Melik mengetik naskah proklamasi pada 17 Agustus 1945."],
    [],
    ["Catatan Penting", "Jangan mengubah nama kolom pada baris ke-1 di sheet Template_Soal."],
  ];
  const guideSheet = workbook.addWorksheet("Panduan Pengisian");
  addRowsWithWidths(guideSheet, guideRows, [18, 14, 52, 46]);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

// Membuat buffer file Excel (.xlsx) template resmi Mode Eksplorasi PG (A-D, maks 25 soal)
export async function generateExplorationTemplateWorkbookBuffer() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CHRONICA";

  const rows = [
    [
      "no",
      "pertanyaan",
      "opsi_a",
      "opsi_b",
      "opsi_c",
      "opsi_d",
      "kunci_jawaban",
      "pembahasan",
    ],
    [
      1,
      "Prinsip desain yang mengatur perbedaan mencolok antara warna teks dan latar belakang agar mudah dibaca disebut...",
      "Repetisi",
      "Kontras",
      "Proksimitas",
      "Simetri",
      "B",
      "Kontras menciptakan perbedaan visual yang jelas sehingga informasi utama langsung terbaca.",
    ],
    [
      2,
      "Mode warna yang paling tepat digunakan sebagai standar materi cetak adalah...",
      "RGB",
      "HSL",
      "CMYK",
      "Grayscale",
      "C",
      "CMYK (Cyan, Magenta, Yellow, Key/Black) merupakan standar warna tinta percetakan.",
    ],
  ];

  const worksheet = workbook.addWorksheet("Template_Eksplorasi_PG");
  addRowsWithWidths(worksheet, rows, [6, 58, 24, 24, 24, 24, 16, 52]);

  const guideRows = [
    ["PANDUAN PENGISIAN TEMPLATE SOAL MODE EKSPLORASI 2D (PILIHAN GANDA A-D) — CHRONICA"],
    ["Aturan Umum", "Isi soal pada sheet pertama (Template_Eksplorasi_PG) mulai dari baris ke-2. Minimal 1 soal, maksimal 25 soal per paket. Ukuran file maks. 2MB."],
    [],
    ["Nama Kolom", "Status", "Aturan Panjang & Format", "Contoh Pengisian"],
    ["no", "Opsional", "Nomor urut soal (angka 1 s.d. 25).", "1"],
    ["pertanyaan", "Wajib", "Teks pertanyaan pilihan ganda (maksimal 500 karakter).", "Mode warna yang tepat untuk standar cetak adalah..."],
    ["opsi_a", "Wajib", "Teks pilihan jawaban A (maksimal 200 karakter).", "RGB"],
    ["opsi_b", "Wajib", "Teks pilihan jawaban B (maksimal 200 karakter).", "HSL"],
    ["opsi_c", "Wajib", "Teks pilihan jawaban C (maksimal 200 karakter).", "CMYK"],
    ["opsi_d", "Wajib", "Teks pilihan jawaban D (maksimal 200 karakter).", "Grayscale"],
    ["kunci_jawaban", "Wajib", "Huruf kunci jawaban yang benar: hanya A, B, C, atau D.", "C"],
    ["pembahasan", "Opsional", "Penjelasan singkat saat siswa menjawab peti soal (maksimal 500 karakter).", "CMYK merupakan standar tinta percetakan."],
    [],
    ["Catatan Penting", "Jangan mengubah nama kolom pada baris ke-1 di sheet Template_Eksplorasi_PG."],
  ];
  const guideSheet = workbook.addWorksheet("Panduan Pengisian");
  addRowsWithWidths(guideSheet, guideRows, [18, 14, 52, 46]);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

function extractExcelCellText(val) {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "object") {
    if (Array.isArray(val.richText)) {
      return val.richText.map((part) => part?.text || "").join("");
    }
    if (val.result !== undefined) {
      return extractExcelCellText(val.result);
    }
    if (val.text !== undefined) {
      return String(val.text);
    }
    if (val.error !== undefined) {
      return "";
    }
  }
  return String(val);
}

function detectCsvDelimiter(csvText) {
  let inQuotes = false;
  let commaCount = 0;
  let semicolonCount = 0;
  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && (ch === "\n" || ch === "\r")) {
      if (commaCount > 0 || semicolonCount > 0) break;
    } else if (!inQuotes) {
      if (ch === ",") commaCount += 1;
      else if (ch === ";") semicolonCount += 1;
    }
  }
  return semicolonCount > commaCount ? ";" : ",";
}

function parseCsvRowsLimited(csvText) {
  const delimiter = detectCsvDelimiter(csvText);
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  const pushRowIfValid = () => {
    row.push(field);
    field = "";
    const hasContent = row.some((c) => String(c || "").trim().length > 0);
    if (hasContent) {
      rows.push(row);
      if (rows.length > MAX_UPLOAD_SCAN_ROWS) {
        const limitErr = new Error(
          `Jumlah soal maksimal adalah ${MAX_QUESTIONS} butir per paket kuis.`
        );
        limitErr.isRowLimit = true;
        throw limitErr;
      }
    }
    row = [];
  };

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (csvText[i + 1] === "\n") i += 1;
      pushRowIfValid();
    } else if (ch === "\n") {
      pushRowIfValid();
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    pushRowIfValid();
  }

  return rows;
}

async function readRawRowsFromBuffer(buffer, originalFilename) {
  if (!Buffer.isBuffer(buffer) || buffer.length > MAX_UPLOAD_BUFFER_BYTES) {
    throw new Error("Ukuran file melebihi batas maksimal 2MB.");
  }

  const ext = path.extname(originalFilename || "").toLowerCase();
  let rawRows = [];

  try {
    if (ext === ".csv") {
      const csvText = buffer.toString("utf-8").replace(/^\uFEFF/, "");
      rawRows = parseCsvRowsLimited(csvText);
    } else {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer);
      const sheet = workbook.worksheets[0];
      if (!sheet) {
        throw new Error("File tidak memiliki sheet/lembar data.");
      }

      if (sheet.actualRowCount > MAX_UPLOAD_SCAN_ROWS) {
        const limitErr = new Error(
          `Jumlah soal maksimal adalah ${MAX_QUESTIONS} butir per paket kuis.`
        );
        limitErr.isRowLimit = true;
        throw limitErr;
      }

      sheet.eachRow({ includeEmpty: false }, (row) => {
        const vals = Array.isArray(row.values) ? row.values : [];
        const normalizedRow = [];
        for (let col = 1; col < vals.length; col += 1) {
          normalizedRow.push(extractExcelCellText(vals[col]));
        }
        const hasContent = normalizedRow.some(
          (c) => String(c || "").trim().length > 0
        );
        if (!hasContent) return;

        rawRows.push(normalizedRow);
        if (rawRows.length > MAX_UPLOAD_SCAN_ROWS) {
          const limitErr = new Error(
            `Jumlah soal maksimal adalah ${MAX_QUESTIONS} butir per paket kuis.`
          );
          limitErr.isRowLimit = true;
          throw limitErr;
        }
      });
    }
  } catch (err) {
    if (err?.isRowLimit || err?.message?.includes("sheet/lembar")) {
      throw err;
    }
    throw new Error(
      "File tidak dapat dibaca. Pastikan file .xlsx atau .csv tidak rusak."
    );
  }

  if (!Array.isArray(rawRows) || rawRows.length < 2) {
    throw new Error(
      "File kosong atau belum memiliki baris soal. Gunakan template resmi CHRONICA."
    );
  }

  return rawRows;
}

// Membaca dan memvalidasi file unggahan .xlsx atau .csv untuk Mode Tipu-Tipu (Fase 1)
export async function parseQuizFileBuffer(buffer, originalFilename) {
  const rawRows = await readRawRowsFromBuffer(buffer, originalFilename);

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

// Membaca dan memvalidasi file unggahan .xlsx atau .csv untuk Mode Eksplorasi PG (A-D, maks 25 soal)
export async function parseExplorationQuizFileBuffer(buffer, originalFilename) {
  const rawRows = await readRawRowsFromBuffer(buffer, originalFilename);

  const headers = rawRows[0].map((cell) =>
    String(cell ?? "")
      .trim()
      .toLowerCase()
  );

  const questionColIdx = headers.indexOf("pertanyaan");
  const optAIdx = headers.indexOf("opsi_a");
  const optBIdx = headers.indexOf("opsi_b");
  const optCIdx = headers.indexOf("opsi_c");
  const optDIdx = headers.indexOf("opsi_d");
  const keyColIdx = headers.findIndex(
    (h) => h === "kunci_jawaban" || h === "kunci"
  );
  const explanationColIdx = headers.findIndex(
    (h) => h === "pembahasan" || h.startsWith("pembahasan")
  );

  if (
    questionColIdx === -1 ||
    optAIdx === -1 ||
    optBIdx === -1 ||
    optCIdx === -1 ||
    optDIdx === -1 ||
    keyColIdx === -1
  ) {
    throw new Error(
      "Struktur kolom tidak sesuai template Eksplorasi PG. Wajib memiliki kolom 'pertanyaan', 'opsi_a', 'opsi_b', 'opsi_c', 'opsi_d', dan 'kunci_jawaban'."
    );
  }

  const questions = [];

  for (let i = 1; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    const rowNumber = i + 1;

    const hasAnyContent =
      Array.isArray(row) &&
      row.some((cell) => String(cell ?? "").trim().length > 0);
    if (!hasAnyContent) {
      continue;
    }

    const questionText = String(row[questionColIdx] ?? "").trim();
    const optA = String(row[optAIdx] ?? "").trim();
    const optB = String(row[optBIdx] ?? "").trim();
    const optC = String(row[optCIdx] ?? "").trim();
    const optD = String(row[optDIdx] ?? "").trim();
    const key = String(row[keyColIdx] ?? "").trim().toUpperCase();
    const explanation =
      explanationColIdx !== -1
        ? String(row[explanationColIdx] ?? "").trim()
        : "";

    if (!questionText || !optA || !optB || !optC || !optD || !key) {
      throw new Error(
        `Baris ${rowNumber}: pertanyaan, opsi A-D, dan kunci_jawaban wajib diisi.`
      );
    }

    if (!["A", "B", "C", "D"].includes(key)) {
      throw new Error(
        `Baris ${rowNumber}: kunci_jawaban harus berupa huruf A, B, C, atau D.`
      );
    }

    if (questionText.length > MAX_QUESTION_LEN) {
      throw new Error(
        `Baris ${rowNumber}: panjang pertanyaan maksimal ${MAX_QUESTION_LEN} karakter.`
      );
    }

    for (const [label, val] of [
      ["opsi_a", optA],
      ["opsi_b", optB],
      ["opsi_c", optC],
      ["opsi_d", optD],
    ]) {
      if (val.length > MAX_OPTION_LEN) {
        throw new Error(
          `Baris ${rowNumber}: panjang ${label} maksimal ${MAX_OPTION_LEN} karakter.`
        );
      }
    }

    if (explanation.length > MAX_EXPLANATION_LEN) {
      throw new Error(
        `Baris ${rowNumber}: panjang pembahasan maksimal ${MAX_EXPLANATION_LEN} karakter.`
      );
    }

    questions.push({
      orderIndex: questions.length + 1,
      questionText,
      optionsJson: { A: optA, B: optB, C: optC, D: optD },
      correctAnswer: key,
      explanation: explanation || null,
    });
  }

  if (questions.length === 0) {
    throw new Error("Minimal harus ada 1 soal valid di dalam file.");
  }

  if (questions.length > MAX_EXPLORE_QUESTIONS) {
    throw new Error(
      `Mode Eksplorasi mendukung maksimal ${MAX_EXPLORE_QUESTIONS} soal per paket.`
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
  sheet.mergeCells(`A1:${lastColLetter}1`);
  const bannerRow = sheet.getRow(1);
  bannerRow.height = 34;
  const bannerCell = sheet.getCell("A1");
  bannerCell.value = sanitizeExcelCell(title);
  bannerCell.font = {
    name: EXCEL_STYLES.fontFamily,
    size: 14,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  bannerCell.fill = EXCEL_STYLES.navyFill;
  bannerCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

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
    valueCell.value = sanitizeExcelCell(value ?? "-");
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

  const spacerRow = sheet.getRow(currentRowNum);
  spacerRow.height = 10;
  return currentRowNum + 1;
}

// Format laporan Excel khusus Mode Eksplorasi 2D (PG A-D)
async function generateExplorationReportWorkbookBuffer(analyticsData) {
  const { summary, studentRecap = [], questionAnalysis = [] } = analyticsData;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CHRONICA";
  workbook.created = new Date();

  // ================= SHEET 1: REKAP_SISWA (EKSPLORASI) =================
  const rekapSheet = workbook.addWorksheet("Rekap_Siswa");
  const rekapWidths = [12, 26, 14, 10, 10, 18, 14, 28];
  rekapWidths.forEach((width, idx) => {
    rekapSheet.getColumn(idx + 1).width = width;
  });

  const rekapHeaderRowNum = applyBannerAndSummary(rekapSheet, {
    title: "LAPORAN HASIL MODE EKSPLORASI 2D CHRONICA",
    lastColLetter: "H",
    summaryPairs: [
      ["Judul Kuis", summary.quizTitle || "-"],
      ["Mode Permainan", "Mode Eksplorasi 2D (PG A-D)"],
      ["Kode Lobby (PIN)", summary.pin || "-"],
      ["Tanggal Sesi", formatDateId(summary.startedAt)],
      ["Jumlah Pemain", Number(summary.playerCount || 0)],
      ["Jumlah Peti Soal", Number(summary.roundCount || 0)],
      ["Rata-rata Akurasi Kelas", `${Number(summary.avgAccuracyPercent || 0)}%`],
    ],
  });

  const rekapHeaders = [
    "Peringkat",
    "Nama Siswa",
    "Total Poin",
    "Benar",
    "Salah",
    "Waktu Selesai",
    "Akurasi (%)",
    "Gelar / Lencana",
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
  rekapSheet.autoFilter = `A${rekapHeaderRowNum}:H${rekapHeaderRowNum}`;

  if (studentRecap.length === 0) {
    const emptyRow = rekapSheet.getRow(rekapHeaderRowNum + 1);
    rekapSheet.mergeCells(`A${rekapHeaderRowNum + 1}:H${rekapHeaderRowNum + 1}`);
    const cell = emptyRow.getCell(1);
    cell.value = "Belum ada data siswa yang tercatat pada sesi eksplorasi ini.";
    cell.font = { name: EXCEL_STYLES.fontFamily, size: 11, italic: true, color: { argb: "FF6B7280" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    emptyRow.height = 24;
  } else {
    studentRecap.forEach((s, idx) => {
      const rowNum = rekapHeaderRowNum + 1 + idx;
      const row = rekapSheet.getRow(rowNum);
      const isStripe = idx % 2 === 1;
      const baseFill = isStripe ? EXCEL_STYLES.creamFill : EXCEL_STYLES.whiteFill;
      const accuracyVal = Number(s.accuracyPercent || 0);
      const finishSecLabel =
        s.finishTimeMs !== null && s.finishTimeMs !== undefined
          ? `${(s.finishTimeMs / 1000).toFixed(1)} dtk`
          : "Belum tuntas";

      const values = [
        Number(s.rank || idx + 1),
        sanitizeExcelCell(s.nickname || "-"),
        Number(s.finalScore || 0),
        Number(s.correctCount || 0),
        Number(s.wrongCount || 0),
        finishSecLabel,
        accuracyVal,
        sanitizeExcelCell(s.awardTitle || "-"),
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

        const isTextCol = colNumber === 2 || colNumber === 6 || colNumber === 8;
        cell.alignment = {
          vertical: "middle",
          horizontal: isTextCol ? "left" : "center",
          wrapText: isTextCol,
        };

        if (colNumber >= 3 && colNumber <= 5) {
          cell.numFmt = "#,##0";
        } else if (colNumber === 7) {
          cell.numFmt = '0"%"';
        }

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
          [s.awardTitle, rekapWidths[7]],
        ],
        24
      );
    });
  }

  // ================= SHEET 2: ANALISIS_SOAL (DISTRIBUSI A/B/C/D) =================
  const soalSheet = workbook.addWorksheet("Analisis_Soal");
  const soalWidths = [8, 50, 12, 12, 12, 12, 12, 14, 14, 18];
  soalWidths.forEach((width, idx) => {
    soalSheet.getColumn(idx + 1).width = width;
  });

  const soalHeaderRowNum = applyBannerAndSummary(soalSheet, {
    title: "ANALISIS DISTRIBUSI PILIHAN GANDA (A/B/C/D) & KESULITAN SOAL",
    lastColLetter: "J",
    summaryPairs: [
      ["Judul Kuis", summary.quizTitle || "-"],
      ["Kode Lobby (PIN)", summary.pin || "-"],
      ["Jumlah Soal", Number(summary.roundCount || questionAnalysis.length || 0)],
    ],
  });

  const soalHeaders = [
    "No",
    "Pertanyaan",
    "Kunci",
    "Pilih A",
    "Pilih B",
    "Pilih C",
    "Pilih D",
    "Benar (Orang)",
    "Akurasi (%)",
    "Tingkat Kesulitan",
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
  soalSheet.autoFilter = `A${soalHeaderRowNum}:J${soalHeaderRowNum}`;

  if (questionAnalysis.length === 0) {
    const emptyRow = soalSheet.getRow(soalHeaderRowNum + 1);
    soalSheet.mergeCells(`A${soalHeaderRowNum + 1}:J${soalHeaderRowNum + 1}`);
    const cell = emptyRow.getCell(1);
    cell.value = "Belum ada data analisis soal pada sesi eksplorasi ini.";
    cell.font = { name: EXCEL_STYLES.fontFamily, size: 11, italic: true, color: { argb: "FF6B7280" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    emptyRow.height = 24;
  } else {
    questionAnalysis.forEach((q, idx) => {
      const rowNum = soalHeaderRowNum + 1 + idx;
      const row = soalSheet.getRow(rowNum);
      const isStripe = idx % 2 === 1;
      const baseFill = isStripe ? EXCEL_STYLES.creamFill : EXCEL_STYLES.whiteFill;
      const dist = q.optionDistribution || { A: 0, B: 0, C: 0, D: 0 };
      const accuracyVal = Number(q.correctPercent || 0);
      const difficultyLabel =
        accuracyVal >= 75 ? "Mudah" : accuracyVal >= 45 ? "Sedang" : "Sulit";

      const values = [
        Number(q.roundNumber || idx + 1),
        sanitizeExcelCell(q.questionText || "-"),
        sanitizeExcelCell(q.correctAnswer || "-"),
        Number(dist.A || 0),
        Number(dist.B || 0),
        Number(dist.C || 0),
        Number(dist.D || 0),
        Number(q.correctCount || 0),
        accuracyVal,
        difficultyLabel,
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

        cell.alignment = {
          vertical: "middle",
          horizontal: colNumber === 2 ? "left" : "center",
          wrapText: colNumber === 2,
        };

        if (colNumber === 1 || (colNumber >= 4 && colNumber <= 8)) {
          cell.numFmt = "#,##0";
        } else if (colNumber === 9) {
          cell.numFmt = '0"%"';
          if (accuracyVal >= 75) {
            cell.fill = EXCEL_STYLES.greenFill;
            cell.font = { name: EXCEL_STYLES.fontFamily, size: 11, bold: true, color: { argb: "FF166534" } };
          } else if (accuracyVal < 40) {
            cell.fill = EXCEL_STYLES.redFill;
            cell.font = { name: EXCEL_STYLES.fontFamily, size: 11, bold: true, color: { argb: "FF991B1B" } };
          }
        }
      });

      row.height = estimateRowHeight([[q.questionText, soalWidths[1]]], 24);
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

// Membuat buffer file Excel (.xlsx) 2 sheet (Rekap_Siswa dan Analisis_Soal) berdesain rapi untuk guru
export async function generateSessionReportWorkbookBuffer(analyticsData) {
  if (analyticsData?.summary?.mode === "EXPLORATION") {
    return generateExplorationReportWorkbookBuffer(analyticsData);
  }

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
        sanitizeExcelCell(s.nickname || "-"),
        Number(s.finalScore || 0),
        Number(s.correctCount || 0),
        Number(s.wrongCount || 0),
        Number(s.fooledOthersCount || 0),
        accuracyVal,
        avgSec,
        sanitizeExcelCell(s.awardTitle || "-"),
        sanitizeExcelCell(creativeLabel),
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

        if (colNumber === 3 || colNumber === 4 || colNumber === 5 || colNumber === 6) {
          cell.numFmt = "#,##0";
        } else if (colNumber === 7) {
          cell.numFmt = '0"%"';
        } else if (colNumber === 8) {
          cell.numFmt = "0.00";
        }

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
        sanitizeExcelCell(q.questionText || "-"),
        sanitizeExcelCell(q.correctAnswer || "-"),
        Number(q.correctCount || 0),
        Number(q.fooledCount || 0),
        accuracyVal,
        sanitizeExcelCell(topDecoysText),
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
