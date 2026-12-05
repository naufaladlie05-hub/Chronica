import { aiApi, analyticsApi, authApi, quizApi } from "./shared/api.js";
import { createAvatarImg } from "./shared/avatarRenderer.js";
import {
  clearElement,
  el,
  hideBanner,
  setButtonLoading,
  showBanner,
} from "./shared/domUtils.js";
import { initThemeToggle } from "./shared/theme.js";

const MAX_UPLOAD_SIZE_BYTES = 2 * 1024 * 1024;
const MAX_QUESTIONS_DECEPTION = 25;
const MAX_QUESTIONS_EXPLORATION = 25;

// State sederhana halaman dashboard guru
const state = {
  teacher: null,
  quizzes: [],
  quizModeFilter: "ALL",
  selectedFile: null,
  sessions: [],
  sessionModeFilter: "ALL",
  sessionsLoaded: false,
  activeAnalytics: null,
};

// State khusus modal pratinjau dan editor soal (mendukung DECEPTION, EXPLORATION, & AI Create)
const modalState = {
  quiz: null,
  mode: "preview", // "preview" | "edit"
  isDuplicateFlow: false,
  isCreateFlow: false,
  draft: null,
};

function getMaxQuestionsForMode(mode) {
  return mode === "EXPLORATION"
    ? MAX_QUESTIONS_EXPLORATION
    : MAX_QUESTIONS_DECEPTION;
}

function getModeBadgeInfo(mode) {
  if (mode === "EXPLORATION") {
    return {
      label: "MODE EKSPLORASI (PG)",
      className:
        "inline-block rounded-full border border-chronica-navy bg-chronica-navy px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-chronica-yellow",
    };
  }
  return {
    label: "MODE TIPU-TIPU",
    className:
      "inline-block rounded-full border border-chronica-coral bg-chronica-coral/15 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-chronica-coralHover",
  };
}

// Memastikan hanya guru yang sudah login dapat mengakses dashboard
async function ensureAuthenticated() {
  try {
    const { teacher } = await authApi.me();
    if (!teacher) {
      window.location.replace("/login.html");
      return null;
    }
    return teacher;
  } catch {
    window.location.replace("/login.html");
    return null;
  }
}

// Mengatur perpindahan tab antara "Paket Soal" dan "Riwayat & Analitik"
function initTabs() {
  const quizzesTabBtn = document.getElementById("tab-btn-quizzes");
  const analyticsTabBtn = document.getElementById("tab-btn-analytics");
  const quizzesPanel = document.getElementById("tab-panel-quizzes");
  const analyticsPanel = document.getElementById("tab-panel-analytics");

  function activateTab(tabName) {
    const isQuizzes = tabName === "quizzes";

    quizzesPanel?.classList.toggle("hidden", !isQuizzes);
    analyticsPanel?.classList.toggle("hidden", isQuizzes);

    quizzesTabBtn?.setAttribute("aria-selected", String(isQuizzes));
    analyticsTabBtn?.setAttribute("aria-selected", String(!isQuizzes));

    if (quizzesTabBtn && analyticsTabBtn) {
      const activeClasses =
        "rounded-chronica-md border-2 border-chronica-navy bg-chronica-coral px-5 py-2.5 text-sm font-extrabold text-chronica-creamSoft shadow-soft-sm transition-colors";
      const inactiveClasses =
        "rounded-chronica-md border-2 border-chronica-borderSubtle bg-chronica-white px-5 py-2.5 text-sm font-bold text-chronica-textSecondary transition-colors hover:bg-chronica-cream";

      quizzesTabBtn.className = isQuizzes ? activeClasses : inactiveClasses;
      analyticsTabBtn.className = !isQuizzes ? activeClasses : inactiveClasses;
    }

    if (!isQuizzes && !state.sessionsLoaded) {
      loadSessions();
    }
  }

  quizzesTabBtn?.addEventListener("click", () => activateTab("quizzes"));
  analyticsTabBtn?.addEventListener("click", () => activateTab("analytics"));

  return { activateTab };
}

// Menutup modal pratinjau/edit soal dengan konfirmasi jika ada perubahan yang belum disimpan
function closePreviewModal(force = false) {
  const modal = document.getElementById("preview-modal");
  const modalBanner = document.getElementById("preview-modal-banner");
  if (!modal || modal.classList.contains("hidden")) return;

  if (!force && modalState.mode === "edit") {
    const confirmed = window.confirm(
      "Perubahan pada paket soal belum disimpan. Yakin ingin menutup modal?"
    );
    if (!confirmed) return;
  }

  hideBanner(modalBanner);
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  modalState.quiz = null;
  modalState.mode = "preview";
  modalState.isDuplicateFlow = false;
  modalState.isCreateFlow = false;
  modalState.draft = null;
}

// Merender daftar soal mode baca (pratinjau) sesuai mode DECEPTION atau EXPLORATION
function enterPreviewMode(quiz, bannerInfo = null) {
  const badgeEl = document.getElementById("preview-modal-badge");
  const titleEl = document.getElementById("preview-modal-title");
  const metaEl = document.getElementById("preview-modal-meta");
  const actionsEl = document.getElementById("preview-modal-actions");
  const bannerEl = document.getElementById("preview-modal-banner");
  const listEl = document.getElementById("preview-modal-list");
  const footerEl = document.getElementById("preview-modal-footer");

  if (!listEl || !actionsEl) return;

  const quizMode = quiz.mode || "DECEPTION";
  modalState.quiz = quiz;
  modalState.mode = "preview";
  modalState.isDuplicateFlow = false;
  modalState.isCreateFlow = false;
  modalState.draft = null;

  if (badgeEl) {
    const modeLabel =
      quizMode === "EXPLORATION" ? "MODE EKSPLORASI (PG)" : "MODE TIPU-TIPU";
    badgeEl.textContent = `${
      quiz.isTemplate ? "TEMPLATE BAWAAN" : "PAKET KUSTOM"
    } • ${modeLabel}`;
  }
  if (titleEl) titleEl.textContent = quiz.title;
  if (metaEl) {
    metaEl.textContent = `${quiz.questionCount} butir soal${
      quiz.description ? ` — ${quiz.description}` : ""
    }`;
  }

  if (bannerInfo?.message) {
    showBanner(bannerEl, bannerInfo.type || "success", bannerInfo.message);
  } else {
    hideBanner(bannerEl);
  }

  clearElement(actionsEl);

  const primaryEditBtn = el("button", {
    className: quiz.isTemplate
      ? "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-yellow px-3.5 py-1.5 text-sm font-bold text-chronica-navy transition-colors hover:bg-chronica-coral hover:text-chronica-creamSoft"
      : "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-coral px-3.5 py-1.5 text-sm font-bold text-chronica-creamSoft transition-colors hover:bg-chronica-coralHover",
    text: quiz.isTemplate ? "Duplikat & Edit" : "Edit Soal",
    attrs: { type: "button" },
    on: {
      click: () => enterEditMode({ isDuplicateFlow: Boolean(quiz.isTemplate) }),
    },
  });

  const closeBtn = el("button", {
    className:
      "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-cream px-3.5 py-1.5 text-sm font-bold text-chronica-navy transition-colors hover:bg-chronica-coral hover:text-chronica-creamSoft",
    text: "Tutup",
    attrs: { type: "button" },
    on: {
      click: () => closePreviewModal(),
    },
  });

  actionsEl.appendChild(primaryEditBtn);
  actionsEl.appendChild(closeBtn);

  if (footerEl) {
    footerEl.classList.add("hidden");
    footerEl.classList.remove("flex");
    clearElement(footerEl);
  }

  clearElement(listEl);

  for (const question of quiz.questions || []) {
    const children = [
      el(
        "div",
        { className: "flex items-start justify-between gap-3" },
        el("span", {
          className:
            "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-chronica-coral font-pixel text-sm font-bold text-chronica-creamSoft",
          text: String(question.orderIndex),
        }),
        el("p", {
          className: "flex-1 text-sm font-bold leading-relaxed text-chronica-navy",
          text: question.questionText,
        })
      ),
    ];

    if (quizMode === "EXPLORATION" && question.optionsJson) {
      const optsGrid = el("div", {
        className: "mt-3 grid gap-2 sm:grid-cols-2",
      });
      for (const letter of ["A", "B", "C", "D"]) {
        const isCorrect =
          String(question.correctAnswer).toUpperCase() === letter;
        optsGrid.appendChild(
          el(
            "div",
            {
              className: isCorrect
                ? "rounded-chronica-sm border-2 border-chronica-success bg-[#ECFDF0] px-3 py-1.5 text-xs font-bold text-chronica-success"
                : "rounded-chronica-sm border border-chronica-borderSubtle bg-chronica-surfaceMuted px-3 py-1.5 text-xs text-chronica-navy",
            },
            `${letter}. ${question.optionsJson[letter] || "-"}`
          )
        );
      }
      children.push(optsGrid);
    } else {
      children.push(
        el(
          "div",
          { className: "mt-3 flex flex-wrap items-center gap-2" },
          el("span", {
            className:
              "rounded-full border border-chronica-success/40 bg-[#ECFDF0] px-3 py-1 text-xs font-bold text-chronica-success",
            text: `Jawaban Benar: ${question.correctAnswer}`,
          })
        )
      );
    }

    if (question.explanation) {
      children.push(
        el("p", {
          className: "mt-2 text-xs leading-relaxed text-chronica-textSecondary",
          text: `Pembahasan: ${question.explanation}`,
        })
      );
    }

    listEl.appendChild(
      el(
        "article",
        {
          className:
            "rounded-chronica-lg border-2 border-chronica-navy/20 bg-chronica-white p-4 shadow-soft-sm",
        },
        ...children
      )
    );
  }
}

// Merender form editor judul, deskripsi, dan daftar butir soal (DECEPTION & EXPLORATION PG)
function renderEditForm(focusQuestionIndex = null) {
  const listEl = document.getElementById("preview-modal-list");
  const footerEl = document.getElementById("preview-modal-footer");
  const draft = modalState.draft;
  if (!listEl || !draft) return;

  const quizMode = draft.mode || "DECEPTION";
  const maxQuestions = getMaxQuestionsForMode(quizMode);

  clearElement(listEl);

  const titleInput = el("input", {
    className:
      "mt-1 w-full rounded-chronica-md border-[1.5px] border-chronica-borderSubtle bg-chronica-white px-3.5 py-2.5 text-sm font-semibold text-chronica-navy focus:border-chronica-coral focus:outline-none",
    attrs: {
      id: "edit-quiz-title",
      type: "text",
      maxlength: "120",
      required: true,
      placeholder: "Judul paket soal...",
    },
    on: {
      input: (e) => {
        draft.title = e.target.value;
      },
    },
  });
  titleInput.value = draft.title;

  const descTextarea = el("textarea", {
    className:
      "mt-1 w-full rounded-chronica-md border-[1.5px] border-chronica-borderSubtle bg-chronica-white px-3.5 py-2 text-sm text-chronica-navy focus:border-chronica-coral focus:outline-none",
    attrs: {
      id: "edit-quiz-desc",
      rows: "2",
      maxlength: "300",
      placeholder: "Deskripsi singkat (opsional)...",
    },
    on: {
      input: (e) => {
        draft.description = e.target.value;
      },
    },
  });
  descTextarea.value = draft.description;

  const metaCard = el(
    "section",
    {
      className:
        "rounded-chronica-xl border-2 border-chronica-navy bg-chronica-white p-4 shadow-soft-sm space-y-3",
    },
    el(
      "div",
      {},
      el("label", {
        className: "block text-xs font-bold uppercase tracking-wide text-chronica-navy",
        text: "Judul Paket Soal *",
        attrs: { for: "edit-quiz-title" },
      }),
      titleInput
    ),
    el(
      "div",
      {},
      el("label", {
        className: "block text-xs font-bold uppercase tracking-wide text-chronica-navy",
        text: "Deskripsi Singkat (Opsional)",
        attrs: { for: "edit-quiz-desc" },
      }),
      descTextarea
    )
  );
  listEl.appendChild(metaCard);

  let questionToFocus = null;
  const totalQuestions = draft.questions.length;

  draft.questions.forEach((question, index) => {
    const qInputId = `edit-question-text-${index}`;
    const eInputId = `edit-question-explanation-${index}`;

    const qTextarea = el("textarea", {
      className:
        "mt-1 w-full rounded-chronica-md border-[1.5px] border-chronica-borderSubtle bg-chronica-white px-3.5 py-2 text-sm font-medium text-chronica-navy focus:border-chronica-coral focus:outline-none",
      attrs: {
        id: qInputId,
        rows: "2",
        maxlength: "500",
        required: true,
        placeholder: "Tulis teks pertanyaan (maks. 500 karakter)...",
      },
      on: {
        input: (e) => {
          question.questionText = e.target.value;
        },
      },
    });
    qTextarea.value = question.questionText;

    if (focusQuestionIndex === index) {
      questionToFocus = qTextarea;
    }

    let answerSectionNode;

    if (quizMode === "EXPLORATION") {
      if (!question.optionsJson) {
        question.optionsJson = { A: "", B: "", C: "", D: "" };
      }
      if (!["A", "B", "C", "D"].includes(String(question.correctAnswer).toUpperCase())) {
        question.correctAnswer = "A";
      }

      const optionsWrapper = el("div", { className: "grid gap-2.5 sm:grid-cols-2" });
      for (const letter of ["A", "B", "C", "D"]) {
        const optInputId = `edit-q-${index}-opt-${letter}`;
        const radioName = `edit-q-${index}-correct`;

        const radio = el("input", {
          className: "h-4 w-4 cursor-pointer accent-chronica-success",
          attrs: {
            type: "radio",
            name: radioName,
            value: letter,
            ...(String(question.correctAnswer).toUpperCase() === letter
              ? { checked: true }
              : {}),
          },
          on: {
            change: () => {
              question.correctAnswer = letter;
            },
          },
        });

        const optInput = el("input", {
          className:
            "w-full rounded-chronica-sm border-[1.5px] border-chronica-borderSubtle bg-chronica-white px-3 py-1.5 text-xs font-medium text-chronica-navy focus:border-chronica-coral focus:outline-none",
          attrs: {
            id: optInputId,
            type: "text",
            maxlength: "200",
            required: true,
            placeholder: `Teks pilihan ${letter}...`,
          },
          on: {
            input: (e) => {
              question.optionsJson[letter] = e.target.value;
            },
          },
        });
        optInput.value = question.optionsJson[letter] || "";

        optionsWrapper.appendChild(
          el(
            "div",
            { className: "space-y-1 rounded-chronica-md border border-chronica-borderSubtle bg-chronica-creamSoft p-2.5" },
            el(
              "label",
              { className: "flex cursor-pointer items-center gap-2 text-xs font-bold text-chronica-navy" },
              radio,
              el("span", { text: `Opsi ${letter} (Kunci Jawaban)` })
            ),
            optInput
          )
        );
      }
      answerSectionNode = optionsWrapper;
    } else {
      const aInputId = `edit-question-answer-${index}`;
      const aInput = el("input", {
        className:
          "mt-1 w-full rounded-chronica-md border-[1.5px] border-chronica-borderSubtle bg-chronica-white px-3.5 py-2 text-sm font-semibold text-chronica-navy focus:border-chronica-coral focus:outline-none",
        attrs: {
          id: aInputId,
          type: "text",
          maxlength: "80",
          required: true,
          placeholder: "Jawaban benar (maks. 80 karakter)...",
        },
        on: {
          input: (e) => {
            question.correctAnswer = e.target.value;
          },
        },
      });
      aInput.value = question.correctAnswer;

      answerSectionNode = el(
        "div",
        {},
        el("label", {
          className: "block text-xs font-bold text-chronica-success",
          text: "Jawaban Benar * (maks. 80 karakter)",
          attrs: { for: aInputId },
        }),
        aInput
      );
    }

    const eTextarea = el("textarea", {
      className:
        "mt-1 w-full rounded-chronica-md border-[1.5px] border-chronica-borderSubtle bg-chronica-white px-3.5 py-2 text-xs text-chronica-navy focus:border-chronica-coral focus:outline-none",
      attrs: {
        id: eInputId,
        rows: "2",
        maxlength: "500",
        placeholder: "Pembahasan singkat saat reveal jawaban (opsional)...",
      },
      on: {
        input: (e) => {
          question.explanation = e.target.value;
        },
      },
    });
    eTextarea.value = question.explanation || "";

    const isLastQuestion = totalQuestions <= 1;
    const deleteQuestionBtn = el("button", {
      className: isLastQuestion
        ? "cursor-not-allowed rounded-chronica-sm border border-chronica-borderSubtle bg-chronica-surfaceMuted px-3 py-1 text-xs font-bold text-chronica-textSecondary opacity-60"
        : "rounded-chronica-sm border border-chronica-danger/60 bg-[#FFF5F5] px-3 py-1 text-xs font-bold text-chronica-danger transition-colors hover:bg-chronica-danger hover:text-white",
      text: isLastQuestion ? "Minimal 1 Soal" : "Hapus",
      attrs: {
        type: "button",
        disabled: isLastQuestion,
      },
      on: {
        click: () => {
          if (draft.questions.length <= 1) return;
          draft.questions.splice(index, 1);
          renderEditForm();
        },
      },
    });

    const card = el(
      "article",
      {
        className:
          "rounded-chronica-lg border-2 border-chronica-navy/25 bg-chronica-white p-4 shadow-soft-sm space-y-3",
      },
      el(
        "div",
        { className: "flex items-center justify-between gap-2" },
        el("span", {
          className:
            "inline-flex items-center gap-1.5 rounded-full bg-chronica-cream px-3 py-1 font-pixel text-sm font-bold text-chronica-navy",
          text: `Soal #${index + 1}`,
        }),
        deleteQuestionBtn
      ),
      el(
        "div",
        {},
        el("label", {
          className: "block text-xs font-bold text-chronica-navy",
          text: "Pertanyaan *",
          attrs: { for: qInputId },
        }),
        qTextarea
      ),
      answerSectionNode,
      el(
        "div",
        {},
        el("label", {
          className: "block text-xs font-semibold text-chronica-textSecondary",
          text: "Pembahasan (Opsional)",
          attrs: { for: eInputId },
        }),
        eTextarea
      )
    );

    listEl.appendChild(card);
  });

  if (footerEl) {
    clearElement(footerEl);
    footerEl.classList.remove("hidden");
    footerEl.classList.add("flex");

    const countInfo = el("span", {
      className: "font-pixel text-sm font-bold text-chronica-navy",
      text: `${totalQuestions} / ${maxQuestions} Soal`,
    });

    const isAtMax = totalQuestions >= maxQuestions;
    const addQuestionBtn = el("button", {
      className:
        "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-yellow px-4 py-2 text-xs font-extrabold text-chronica-navy shadow-soft-sm transition-colors hover:bg-chronica-cream disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm",
      text: "+ Tambah Soal",
      attrs: {
        type: "button",
        disabled: isAtMax,
      },
      on: {
        click: () => {
          if (draft.questions.length >= maxQuestions) return;
          draft.questions.push(
            quizMode === "EXPLORATION"
              ? {
                  questionText: "",
                  optionsJson: { A: "", B: "", C: "", D: "" },
                  correctAnswer: "A",
                  explanation: "",
                }
              : {
                  questionText: "",
                  correctAnswer: "",
                  explanation: "",
                }
          );
          renderEditForm(draft.questions.length - 1);
        },
      },
    });

    footerEl.appendChild(countInfo);
    footerEl.appendChild(addQuestionBtn);
  }

  if (questionToFocus) {
    questionToFocus.focus();
    questionToFocus.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

// Memvalidasi dan menyimpan hasil edit / buat baru dari draf AI ke backend
async function handleSaveQuizEdit(saveBtn) {
  const bannerEl = document.getElementById("preview-modal-banner");
  const dashboardBanner = document.getElementById("dashboard-banner");
  const draft = modalState.draft;
  if (!draft) return;

  hideBanner(bannerEl);

  const quizMode = draft.mode || "DECEPTION";
  const maxQuestions = getMaxQuestionsForMode(quizMode);
  const cleanTitle = (draft.title || "").trim();
  const cleanDesc = (draft.description || "").trim();

  if (cleanTitle.length < 3 || cleanTitle.length > 120) {
    showBanner(
      bannerEl,
      "error",
      "Judul paket soal wajib diisi antara 3 sampai 120 karakter."
    );
    return;
  }

  if (!draft.questions.length || draft.questions.length > maxQuestions) {
    showBanner(
      bannerEl,
      "error",
      `Jumlah soal harus antara 1 sampai ${maxQuestions} butir untuk mode ini.`
    );
    return;
  }

  const normalizedQuestions = [];
  for (let i = 0; i < draft.questions.length; i += 1) {
    const q = draft.questions[i];
    const questionText = (q.questionText || "").trim();
    const explanation = (q.explanation || "").trim();

    if (!questionText || questionText.length > 500) {
      showBanner(
        bannerEl,
        "error",
        `Soal #${i + 1}: teks pertanyaan wajib diisi (maks. 500 karakter).`
      );
      return;
    }
    if (explanation.length > 500) {
      showBanner(
        bannerEl,
        "error",
        `Soal #${i + 1}: pembahasan maksimal 500 karakter.`
      );
      return;
    }

    if (quizMode === "EXPLORATION") {
      const opts = {
        A: String(q.optionsJson?.A || "").trim(),
        B: String(q.optionsJson?.B || "").trim(),
        C: String(q.optionsJson?.C || "").trim(),
        D: String(q.optionsJson?.D || "").trim(),
      };
      if (!opts.A || !opts.B || !opts.C || !opts.D) {
        showBanner(
          bannerEl,
          "error",
          `Soal #${i + 1}: seluruh pilihan A, B, C, dan D wajib diisi.`
        );
        return;
      }
      const key = String(q.correctAnswer || "").trim().toUpperCase();
      if (!["A", "B", "C", "D"].includes(key)) {
        showBanner(
          bannerEl,
          "error",
          `Soal #${i + 1}: pilih kunci jawaban A, B, C, atau D.`
        );
        return;
      }
      normalizedQuestions.push({
        ...(q.id ? { id: q.id } : {}),
        questionText,
        optionsJson: opts,
        correctAnswer: key,
        explanation,
      });
    } else {
      const correctAnswer = (q.correctAnswer || "").trim();
      if (!correctAnswer || correctAnswer.length > 80) {
        showBanner(
          bannerEl,
          "error",
          `Soal #${i + 1}: jawaban benar wajib diisi (maks. 80 karakter).`
        );
        return;
      }
      normalizedQuestions.push({
        ...(q.id ? { id: q.id } : {}),
        questionText,
        correctAnswer,
        explanation,
      });
    }
  }

  try {
    setButtonLoading(saveBtn, true, "Menyimpan...");
    let savedQuiz;
    let successMsg;

    if (modalState.isCreateFlow) {
      const res = await quizApi.create({
        mode: quizMode,
        title: cleanTitle,
        description: cleanDesc,
        questions: normalizedQuestions,
      });
      savedQuiz = res.quiz;
      successMsg = `Paket soal "${savedQuiz.title}" berhasil dibuat & disimpan!`;
    } else {
      let targetQuizId = modalState.quiz.id;
      const payload = {
        title: cleanTitle,
        description: cleanDesc,
        questions: normalizedQuestions,
      };

      if (modalState.isDuplicateFlow) {
        const dupResult = await quizApi.duplicate(modalState.quiz.id);
        targetQuizId = dupResult.quiz.id;
        payload.questions = normalizedQuestions.map(
          ({ id: _omit, ...rest }) => rest
        );
      }

      const res = await quizApi.update(targetQuizId, payload);
      savedQuiz = res.quiz;
      successMsg = modalState.isDuplicateFlow
        ? `Template berhasil diduplikasi menjadi "${savedQuiz.title}"!`
        : `Perubahan pada "${savedQuiz.title}" berhasil disimpan.`;
    }

    await loadQuizzes();
    showBanner(dashboardBanner, "success", successMsg);
    enterPreviewMode(savedQuiz, { type: "success", message: successMsg });
  } catch (err) {
    showBanner(
      bannerEl,
      "error",
      err.message || "Gagal menyimpan perubahan paket soal."
    );
  } finally {
    setButtonLoading(saveBtn, false);
  }
}

// Mengaktifkan mode Edit di dalam modal (edit langsung, Duplikat & Edit, atau simpan draf AI baru)
function enterEditMode({
  isDuplicateFlow = false,
  isCreateFlow = false,
  aiDraft = null,
} = {}) {
  const quiz = aiDraft || modalState.quiz;
  if (!quiz) return;

  const modal = document.getElementById("preview-modal");
  const badgeEl = document.getElementById("preview-modal-badge");
  const titleEl = document.getElementById("preview-modal-title");
  const metaEl = document.getElementById("preview-modal-meta");
  const actionsEl = document.getElementById("preview-modal-actions");
  const bannerEl = document.getElementById("preview-modal-banner");

  if (!actionsEl) return;

  const quizMode = quiz.mode || "DECEPTION";
  const suffix = " (Salinan)";
  const copyTitle = `${quiz.title.slice(0, 120 - suffix.length)}${suffix}`;

  modalState.quiz = isCreateFlow ? null : quiz;
  modalState.mode = "edit";
  modalState.isDuplicateFlow = isDuplicateFlow;
  modalState.isCreateFlow = isCreateFlow;
  modalState.draft = {
    mode: quizMode,
    title: isDuplicateFlow ? copyTitle : quiz.title,
    description: quiz.description || "",
    questions: (quiz.questions || []).map((q) => ({
      ...(isDuplicateFlow || isCreateFlow ? {} : { id: q.id }),
      questionText: q.questionText || "",
      optionsJson: q.optionsJson ? { ...q.optionsJson } : undefined,
      correctAnswer: q.correctAnswer || (quizMode === "EXPLORATION" ? "A" : ""),
      explanation: q.explanation || "",
    })),
  };

  if (badgeEl) {
    const modeLabel =
      quizMode === "EXPLORATION" ? "EKSPLORASI PG" : "TIPU-TIPU";
    badgeEl.textContent = isCreateFlow
      ? `DRAF AI • ${modeLabel}`
      : isDuplicateFlow
      ? `DUPLIKAT & EDIT • ${modeLabel}`
      : `MODE EDIT • ${modeLabel}`;
  }
  if (titleEl) {
    titleEl.textContent = isCreateFlow
      ? `Tinjau & Edit Draf AI: ${quiz.title}`
      : isDuplicateFlow
      ? `Salin dari: ${quiz.title}`
      : `Edit: ${quiz.title}`;
  }
  if (metaEl) {
    metaEl.textContent = isCreateFlow
      ? "Periksa akurasi soal & kunci jawaban dari AI sebelum disimpan ke pustaka."
      : isDuplicateFlow
      ? "Template asli tetap aman; perubahan akan disimpan sebagai paket kustom baru."
      : "Ubah judul, deskripsi, atau butir soal lalu klik Simpan Perubahan.";
  }

  if (isCreateFlow) {
    showBanner(
      bannerEl,
      "info",
      "Draf soal berhasil dibuat oleh Gemini AI! Anda bebas menyunting soal sebelum menyimpannya."
    );
  } else if (isDuplicateFlow) {
    showBanner(
      bannerEl,
      "info",
      "Mode Duplikat & Edit aktif: template bawaan tidak berubah, hasil editan menjadi paket milik Anda."
    );
  } else {
    hideBanner(bannerEl);
  }

  clearElement(actionsEl);

  const saveBtn = el("button", {
    className:
      "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-coral px-3.5 py-1.5 text-sm font-bold text-chronica-creamSoft transition-colors hover:bg-chronica-coralHover",
    text: isCreateFlow ? "Simpan Paket Soal" : "Simpan Perubahan",
    attrs: { type: "button" },
    on: {
      click: () => handleSaveQuizEdit(saveBtn),
    },
  });

  const cancelBtn = el("button", {
    className:
      "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-cream px-3.5 py-1.5 text-sm font-bold text-chronica-navy transition-colors hover:bg-chronica-surfaceMuted",
    text: "Batal",
    attrs: { type: "button" },
    on: {
      click: () => {
        if (isCreateFlow) {
          closePreviewModal(true);
        } else {
          enterPreviewMode(modalState.quiz);
        }
      },
    },
  });

  actionsEl.appendChild(saveBtn);
  actionsEl.appendChild(cancelBtn);

  renderEditForm();
  if (modal) {
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }
}

function openPreviewModal(quiz) {
  const modal = document.getElementById("preview-modal");
  if (!modal) return;
  enterPreviewMode(quiz);
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function initPreviewModal() {
  const modal = document.getElementById("preview-modal");
  modal?.addEventListener("click", (event) => {
    if (event.target === modal) closePreviewModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal?.classList.contains("hidden")) {
      closePreviewModal();
    }
  });
}

// Merender daftar kartu paket kuis sesuai filter mode aktif
function renderQuizList() {
  const container = document.getElementById("quiz-list-container");
  const totalBadge = document.getElementById("quiz-total-badge");
  const dashboardBanner = document.getElementById("dashboard-banner");
  if (!container) return;

  const filtered =
    state.quizModeFilter === "ALL"
      ? state.quizzes
      : state.quizzes.filter((q) => (q.mode || "DECEPTION") === state.quizModeFilter);

  clearElement(container);

  if (totalBadge) {
    totalBadge.textContent = `${filtered.length} Paket Soal`;
  }

  if (filtered.length === 0) {
    container.appendChild(
      el(
        "div",
        {
          className:
            "col-span-full rounded-chronica-xl border-2 border-dashed border-chronica-slate bg-chronica-white p-8 text-center text-sm text-chronica-textSecondary",
        },
        "Belum ada paket soal untuk filter mode ini. Unggah Excel/CSV atau buat soal dengan AI di atas."
      )
    );
    return;
  }

  for (const quiz of filtered) {
    const quizMode = quiz.mode || "DECEPTION";
    const isExplore = quizMode === "EXPLORATION";
    const modeBadgeInfo = getModeBadgeInfo(quizMode);

    const badgesRow = el(
      "div",
      { className: "flex flex-wrap items-center gap-1.5" },
      el("span", {
        className: modeBadgeInfo.className,
        text: modeBadgeInfo.label,
      }),
      el("span", {
        className: quiz.isTemplate
          ? "inline-block rounded-full border border-chronica-slate bg-[#EEF6F8] px-2.5 py-0.5 text-[10px] font-extrabold text-chronica-navy"
          : "inline-block rounded-full border border-chronica-yellow bg-chronica-yellow/35 px-2.5 py-0.5 text-[10px] font-extrabold text-chronica-navy",
        text: quiz.isTemplate ? "TEMPLATE" : "KUSTOM",
      })
    );

    const title = el("h3", {
      className: "mt-3 font-sans text-[19px] font-bold text-chronica-navy",
      text: quiz.title,
    });

    const description = el("p", {
      className: "mt-1.5 line-clamp-2 min-h-[40px] text-sm text-chronica-textSecondary",
      text: quiz.description || "Paket soal siap dimainkan di kelas.",
    });

    const stats = el(
      "div",
      { className: "mt-4 flex flex-wrap items-center gap-2" },
      el("span", {
        className:
          "rounded-full bg-chronica-surfaceMuted px-3 py-1 font-pixel text-sm font-bold text-chronica-navy",
        text: `${quiz.questionCount} Soal`,
      }),
      el("span", {
        className:
          "rounded-full bg-chronica-surfaceMuted px-3 py-1 text-xs font-semibold text-chronica-textSecondary",
        text: `${quiz.sessionCount}x Dimainkan`,
      })
    );

    const previewBtn = el("button", {
      className:
        "rounded-chronica-sm border-2 border-chronica-slate bg-chronica-white px-3.5 py-2 text-xs font-bold text-chronica-navy transition-colors hover:bg-chronica-cream",
      text: "Lihat Soal",
      attrs: { type: "button" },
      on: {
        click: () => openPreviewModal(quiz),
      },
    });

    const hostBtn = el("button", {
      className: isExplore
        ? "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-navy px-3.5 py-2 text-xs font-bold text-chronica-yellow transition-colors hover:bg-chronica-slate hover:text-chronica-navy"
        : "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-coral px-3.5 py-2 text-xs font-bold text-chronica-creamSoft transition-colors hover:bg-chronica-coralHover",
      text: isExplore ? "Host Eksplorasi" : "Host Lobby",
      attrs: { type: "button" },
      on: {
        click: () => {
          const targetPage = isExplore ? "/host-explore.html" : "/host.html";
          window.location.href = `${targetPage}?quizId=${encodeURIComponent(quiz.id)}`;
        },
      },
    });

    const actionButtons = [previewBtn, hostBtn];

    if (!quiz.isTemplate) {
      const deleteBtn = el("button", {
        className:
          "rounded-chronica-sm border-2 border-chronica-danger/50 bg-[#FFF5F5] px-3 py-2 text-xs font-bold text-chronica-danger transition-colors hover:bg-chronica-danger hover:text-white",
        text: "Hapus",
        attrs: { type: "button" },
        on: {
          click: async () => {
            const confirmed = window.confirm(
              `Yakin ingin menghapus paket soal "${quiz.title}"?`
            );
            if (!confirmed) return;

            try {
              setButtonLoading(deleteBtn, true, "Menghapus...");
              await quizApi.remove(quiz.id);
              showBanner(
                dashboardBanner,
                "success",
                `Paket soal "${quiz.title}" berhasil dihapus.`
              );
              await loadQuizzes();
            } catch (err) {
              showBanner(
                dashboardBanner,
                "error",
                err.message || "Gagal menghapus paket soal."
              );
              setButtonLoading(deleteBtn, false);
            }
          },
        },
      });
      actionButtons.push(deleteBtn);
    }

    const actionsRow = el(
      "div",
      { className: "mt-5 flex flex-wrap items-center gap-2 border-t border-chronica-borderSubtle pt-4" },
      ...actionButtons
    );

    container.appendChild(
      el(
        "article",
        {
          className:
            "flex flex-col justify-between rounded-chronica-xl border-2 border-chronica-navy bg-chronica-white p-5 shadow-soft-sm transition-transform hover:-translate-y-0.5",
        },
        el("div", {}, badgesRow, title, description, stats),
        actionsRow
      )
    );
  }
}

function initQuizModeFilters() {
  const filterGroup = document.getElementById("quiz-mode-filters");
  if (!filterGroup) return;

  const buttons = Array.from(filterGroup.querySelectorAll("[data-mode-filter]"));
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.quizModeFilter = btn.dataset.modeFilter || "ALL";
      buttons.forEach((b) => {
        const active = b === btn;
        b.className = active
          ? "rounded-full border-2 border-chronica-navy bg-chronica-navy px-3.5 py-1 text-xs font-extrabold text-chronica-creamSoft"
          : "rounded-full border-2 border-chronica-borderSubtle bg-chronica-white px-3.5 py-1 text-xs font-bold text-chronica-textSecondary hover:bg-chronica-cream";
      });
      renderQuizList();
    });
  });
}

async function loadQuizzes() {
  const dashboardBanner = document.getElementById("dashboard-banner");
  try {
    const { quizzes } = await quizApi.list();
    state.quizzes = quizzes || [];
    renderQuizList();
  } catch (err) {
    showBanner(
      dashboardBanner,
      "error",
      err.message || "Gagal memuat daftar paket soal."
    );
  }
}

// Mengatur interaksi Drag & Drop dan upload file Excel/CSV Dual-Mode
function initUploadForm() {
  const form = document.getElementById("upload-quiz-form");
  const modeSelect = document.getElementById("quiz-mode-select");
  const titleInput = document.getElementById("quiz-title-input");
  const descInput = document.getElementById("quiz-desc-input");
  const fileInput = document.getElementById("quiz-file-input");
  const dropZone = document.getElementById("drop-zone");
  const selectedFileLabel = document.getElementById("selected-file-label");
  const uploadBanner = document.getElementById("upload-banner");
  const submitBtn = document.getElementById("upload-submit-btn");
  const resetBtn = document.getElementById("reset-upload-btn");

  function setSelectedFile(file) {
    hideBanner(uploadBanner);

    if (!file) {
      state.selectedFile = null;
      if (selectedFileLabel) {
        selectedFileLabel.textContent = "Belum ada file dipilih";
      }
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".xlsx") && !lowerName.endsWith(".csv")) {
      state.selectedFile = null;
      if (selectedFileLabel) {
        selectedFileLabel.textContent = "Belum ada file dipilih";
      }
      showBanner(
        uploadBanner,
        "error",
        "Format file tidak didukung. Pilih file .xlsx atau .csv."
      );
      return;
    }

    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      state.selectedFile = null;
      if (selectedFileLabel) {
        selectedFileLabel.textContent = "Belum ada file dipilih";
      }
      showBanner(
        uploadBanner,
        "error",
        "Ukuran file melebihi batas maksimal 2MB."
      );
      return;
    }

    state.selectedFile = file;
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    if (selectedFileLabel) {
      selectedFileLabel.textContent = `${file.name} (${sizeKb} KB)`;
    }

    if (titleInput && !titleInput.value.trim()) {
      const cleaned = file.name
        .replace(/\.(xlsx|csv)$/i, "")
        .replace(/[_-]+/g, " ")
        .trim();
      if (cleaned.length >= 3) {
        titleInput.value = cleaned.slice(0, 120);
      }
    }
  }

  dropZone?.addEventListener("click", () => fileInput?.click());
  dropZone?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      fileInput?.click();
    }
  });

  dropZone?.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropZone.classList.add("border-chronica-coralHover", "bg-chronica-cream");
  });

  dropZone?.addEventListener("dragleave", () => {
    dropZone.classList.remove("border-chronica-coralHover", "bg-chronica-cream");
  });

  dropZone?.addEventListener("drop", (event) => {
    event.preventDefault();
    dropZone.classList.remove("border-chronica-coralHover", "bg-chronica-cream");
    const file = event.dataTransfer?.files?.[0] || null;
    setSelectedFile(file);
  });

  fileInput?.addEventListener("change", () => {
    setSelectedFile(fileInput.files?.[0] || null);
  });

  resetBtn?.addEventListener("click", () => {
    form?.reset();
    setSelectedFile(null);
    hideBanner(uploadBanner);
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideBanner(uploadBanner);

    const mode = modeSelect?.value || "DECEPTION";
    const title = (titleInput?.value || "").trim();
    const description = (descInput?.value || "").trim();

    if (title.length < 3) {
      showBanner(uploadBanner, "error", "Judul paket soal minimal 3 karakter.");
      titleInput?.focus();
      return;
    }

    if (!state.selectedFile) {
      showBanner(
        uploadBanner,
        "error",
        "Silakan pilih atau seret file .xlsx / .csv terlebih dahulu."
      );
      return;
    }

    const formData = new FormData();
    formData.append("mode", mode);
    formData.append("title", title);
    formData.append("description", description);
    formData.append("file", state.selectedFile);

    try {
      setButtonLoading(submitBtn, true, "Mengunggah & Memvalidasi...");
      const { quiz } = await quizApi.upload(formData);

      form.reset();
      setSelectedFile(null);
      showBanner(
        uploadBanner,
        "success",
        `Berhasil mengunggah "${quiz.title}" (${quiz.questionCount} soal). Pratinjau soal ditampilkan.`
      );
      await loadQuizzes();
      openPreviewModal(quiz);
    } catch (err) {
      showBanner(
        uploadBanner,
        "error",
        err.message || "Gagal mengunggah paket soal."
      );
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });
}

// Mengatur Modal Generator Soal AI Guru (Gemini) -> buka hasil di Modal Edit sebelum simpan
function initAiQuizGeneratorModal() {
  const openBtn = document.getElementById("open-ai-generator-btn");
  const modal = document.getElementById("ai-quiz-modal");
  const closeBtn = document.getElementById("close-ai-modal-btn");
  const cancelBtn = document.getElementById("cancel-ai-modal-btn");
  const form = document.getElementById("ai-quiz-form");
  const banner = document.getElementById("ai-modal-banner");
  const submitBtn = document.getElementById("submit-ai-quiz-btn");
  const topicInput = document.getElementById("ai-topic-input");

  function setOpen(isOpen) {
    if (!modal) return;
    modal.classList.toggle("hidden", !isOpen);
    modal.classList.toggle("flex", isOpen);
    if (isOpen) {
      hideBanner(banner);
      topicInput?.focus();
    }
  }

  openBtn?.addEventListener("click", () => setOpen(true));
  closeBtn?.addEventListener("click", () => setOpen(false));
  cancelBtn?.addEventListener("click", () => setOpen(false));
  modal?.addEventListener("click", (e) => {
    if (e.target === modal) setOpen(false);
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideBanner(banner);

    const mode = form.mode?.value || "EXPLORATION";
    const topic = (form.topic?.value || "").trim();
    const level = form.level?.value || "SMA";
    const count = Number(form.count?.value || 10);
    const difficulty = form.difficulty?.value || "Sedang";

    if (topic.length < 3) {
      showBanner(banner, "error", "Topik materi minimal 3 karakter.");
      topicInput?.focus();
      return;
    }

    try {
      setButtonLoading(submitBtn, true, "Gemini AI sedang menyusun soal...");
      const { draft } = await aiApi.generateQuiz({
        mode,
        topic,
        level,
        count,
        difficulty,
      });

      setOpen(false);
      form.reset();
      enterEditMode({ isCreateFlow: true, aiDraft: draft });
    } catch (err) {
      showBanner(
        banner,
        "error",
        err.message || "Gagal membuat soal dengan AI."
      );
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });
}

function formatSessionDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDurationMs(ms) {
  if (ms === null || ms === undefined) return "Belum tuntas";
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s}d` : `${s} dtk`;
}

// Merender daftar riwayat sesi permainan di Tab Riwayat & Analitik
function renderSessionsList() {
  const container = document.getElementById("analytics-sessions-container");
  const countBadge = document.getElementById("analytics-session-count");
  if (!container) return;

  const filtered =
    state.sessionModeFilter === "ALL"
      ? state.sessions
      : state.sessions.filter(
          (s) => (s.mode || "DECEPTION") === state.sessionModeFilter
        );

  clearElement(container);
  if (countBadge) {
    countBadge.textContent = `${filtered.length} Sesi`;
  }

  if (filtered.length === 0) {
    container.appendChild(
      el(
        "div",
        {
          className:
            "rounded-chronica-xl border-2 border-dashed border-chronica-slate bg-chronica-creamSoft p-8 text-center text-sm text-chronica-textSecondary",
        },
        "Belum ada riwayat sesi yang selesai untuk filter mode ini."
      )
    );
    return;
  }

  for (const session of filtered) {
    const modeInfo = getModeBadgeInfo(session.mode || "DECEPTION");
    const viewBtn = el("button", {
      className:
        "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-coral px-3.5 py-2 text-xs font-bold text-chronica-creamSoft transition-colors hover:bg-chronica-coralHover",
      text: "Lihat Analitik",
      attrs: { type: "button" },
      on: {
        click: () => openSessionAnalytics(session.id),
      },
    });

    const exportLink = el("a", {
      className:
        "rounded-chronica-sm border-2 border-chronica-slate bg-chronica-white px-3.5 py-2 text-xs font-bold text-chronica-navy transition-colors hover:bg-chronica-cream",
      text: "Export .xlsx",
      attrs: { href: analyticsApi.getExportUrl(session.id) },
    });

    const deleteBtn = el("button", {
      className:
        "rounded-chronica-sm border-2 border-chronica-danger bg-chronica-white px-3.5 py-2 text-xs font-bold text-chronica-danger transition-colors hover:bg-chronica-danger hover:text-chronica-creamSoft",
      text: "Hapus",
      attrs: { type: "button" },
      on: {
        click: () => openDeleteSessionModal(session),
      },
    });

    const card = el(
      "article",
      {
        className:
          "flex flex-col justify-between gap-4 rounded-chronica-xl border-2 border-chronica-navy/20 bg-chronica-creamSoft p-4 shadow-soft-sm md:flex-row md:items-center",
      },
      el(
        "div",
        { className: "space-y-1" },
        el(
          "div",
          { className: "flex flex-wrap items-center gap-2" },
          el("span", {
            className: modeInfo.className,
            text: modeInfo.label,
          }),
          el("span", {
            className:
              "rounded-full border border-chronica-navy bg-chronica-yellow px-2.5 py-0.5 font-monoPin text-xs font-extrabold tracking-wider text-chronica-navy",
            text: `PIN: ${session.pin}`,
          }),
          el("span", {
            className: "text-xs font-semibold text-chronica-textSecondary",
            text: formatSessionDate(session.startedAt),
          })
        ),
        el("h3", {
          className: "font-sans text-lg font-bold text-chronica-navy",
          text: session.quizTitle,
        }),
        el("p", {
          className: "text-xs font-medium text-chronica-textSecondary",
          text: `${session.playerCount} Pemain • ${session.roundCount} Soal • Rata-rata Akurasi ${session.avgAccuracyPercent}%`,
        })
      ),
      el("div", { className: "flex flex-wrap items-center gap-2" }, viewBtn, exportLink, deleteBtn)
    );

    container.appendChild(card);
  }
}

function initSessionModeFilters() {
  const filterGroup = document.getElementById("analytics-mode-filters");
  if (!filterGroup) return;

  const buttons = Array.from(
    filterGroup.querySelectorAll("[data-session-filter]")
  );
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.sessionModeFilter = btn.dataset.sessionFilter || "ALL";
      buttons.forEach((b) => {
        const active = b === btn;
        b.className = active
          ? "rounded-full border-2 border-chronica-navy bg-chronica-navy px-3 py-1 text-xs font-extrabold text-chronica-creamSoft"
          : "rounded-full border-2 border-chronica-borderSubtle bg-chronica-white px-3 py-1 text-xs font-bold text-chronica-textSecondary hover:bg-chronica-cream";
      });
      renderSessionsList();
    });
  });
}

async function loadSessions() {
  const banner = document.getElementById("dashboard-banner");
  const refreshBtn = document.getElementById("analytics-refresh-btn");
  try {
    setButtonLoading(refreshBtn, true, "Memuat...");
    const { sessions } = await analyticsApi.listSessions();
    state.sessions = sessions || [];
    state.sessionsLoaded = true;
    renderSessionsList();
  } catch (err) {
    showBanner(
      banner,
      "error",
      err.message || "Gagal memuat riwayat sesi permainan."
    );
  } finally {
    setButtonLoading(refreshBtn, false);
  }
}

// Menampilkan detail 3 blok analitik (Dual-Mode: Tipu-Tipu & Eksplorasi PG)
async function openSessionAnalytics(sessionId) {
  const banner = document.getElementById("dashboard-banner");
  const historyView = document.getElementById("analytics-history-view");
  const detailView = document.getElementById("analytics-detail-view");
  const titleEl = document.getElementById("analytics-detail-title");
  const metaEl = document.getElementById("analytics-detail-meta");
  const exportBtn = document.getElementById("analytics-export-btn");
  const summaryGrid = document.getElementById("analytics-summary-grid");
  const studentsSubEl = document.getElementById("analytics-students-subtitle");
  const studentsContainer = document.getElementById("analytics-students-container");
  const questionsSubEl = document.getElementById("analytics-questions-subtitle");
  const questionsContainer = document.getElementById("analytics-questions-container");

  try {
    hideBanner(banner);
    const analytics = await analyticsApi.getSessionAnalytics(sessionId);
    state.activeAnalytics = analytics;

    const { summary, studentRecap, questionAnalysis } = analytics;
    const isExplore = summary.mode === "EXPLORATION";

    if (titleEl) titleEl.textContent = `${summary.quizTitle} (PIN: ${summary.pin})`;
    if (metaEl) {
      metaEl.textContent = `${
        isExplore ? "Mode Eksplorasi 2D (PG)" : "Mode Tipu-Tipu"
      } • ${formatSessionDate(summary.startedAt)}`;
    }
    if (exportBtn) {
      exportBtn.setAttribute("href", analyticsApi.getExportUrl(summary.id));
    }

    if (summaryGrid) {
      clearElement(summaryGrid);
      const kpis = isExplore
        ? [
            { label: "Jumlah Pemain", value: `${summary.playerCount} Siswa`, accent: "bg-chronica-cream" },
            { label: "Jumlah Peti Soal", value: `${summary.roundCount} Peti`, accent: "bg-chronica-creamSoft" },
            { label: "Rata-rata Akurasi", value: `${summary.avgAccuracyPercent}%`, accent: "bg-[#ECFDF0]" },
            { label: "Total Jawaban Salah", value: `${summary.totalWrongVotes ?? summary.totalFooledVotes ?? 0}x`, accent: "bg-[#FFF0F0]" },
          ]
        : [
            { label: "Jumlah Pemain", value: `${summary.playerCount} Siswa`, accent: "bg-chronica-cream" },
            { label: "Jumlah Soal", value: `${summary.roundCount} Ronde`, accent: "bg-chronica-creamSoft" },
            { label: "Rata-rata Akurasi", value: `${summary.avgAccuracyPercent}%`, accent: "bg-[#ECFDF0]" },
            { label: "Total Tebakan Terkecoh", value: `${summary.totalFooledVotes}x`, accent: "bg-[#FFF0F0]" },
          ];
      for (const kpi of kpis) {
        summaryGrid.appendChild(
          el(
            "div",
            {
              className: `rounded-chronica-xl border-2 border-chronica-navy ${kpi.accent} p-4 shadow-soft-sm`,
            },
            el("p", {
              className: "text-xs font-bold uppercase tracking-wide text-chronica-textSecondary",
              text: kpi.label,
            }),
            el("p", {
              className: "mt-1 font-pixel text-[28px] font-bold text-chronica-navy",
              text: kpi.value,
            })
          )
        );
      }
    }

    if (studentsSubEl) {
      studentsSubEl.textContent = isExplore
        ? "Menampilkan peringkat, poin, jumlah benar/salah, waktu selesai, dan akurasi."
        : "Menampilkan peringkat akhir, akurasi menebak benar, jumlah menipu teman, dan jawaban palsu paling kreatif.";
    }

    if (studentsContainer) {
      clearElement(studentsContainer);
      const headers = isExplore
        ? ["Peringkat", "Siswa", "Total Poin", "Benar", "Salah", "Waktu Selesai", "Akurasi"]
        : ["Peringkat", "Siswa", "Total Poin", "Benar", "Salah", "Menipu", "Akurasi", "Jawaban Palsu Paling Kreatif"];

      const table = el(
        "table",
        { className: "w-full min-w-[720px] border-collapse text-left text-sm" },
        el(
          "thead",
          {},
          el(
            "tr",
            { className: "border-b-2 border-chronica-navy bg-chronica-surfaceMuted" },
            ...headers.map((h) =>
              el("th", {
                className: "px-3 py-2.5 text-xs font-extrabold uppercase text-chronica-navy",
                text: h,
              })
            )
          )
        ),
        el(
          "tbody",
          {},
          ...(studentRecap || []).map((s) =>
            el(
              "tr",
              { className: "border-b border-chronica-borderSubtle hover:bg-chronica-creamSoft/60" },
              el("td", {
                className: "px-3 py-3 font-pixel text-base font-bold text-chronica-navy",
                text: `#${s.rank}`,
              }),
              el(
                "td",
                { className: "px-3 py-3" },
                el(
                  "div",
                  { className: "flex items-center gap-2.5" },
                  createAvatarImg(s.colorPaletteId, {
                    alt: `Avatar ${s.nickname}`,
                    className: "h-8 w-8 shrink-0",
                  }),
                  el(
                    "div",
                    {},
                    el("p", { className: "font-bold text-chronica-navy", text: s.nickname }),
                    s.awardTitle
                      ? el("span", {
                          className: "text-[11px] font-bold text-chronica-coralHover",
                          text: s.awardTitle,
                        })
                      : null
                  )
                )
              ),
              el("td", {
                className: "px-3 py-3 font-pixel text-lg font-bold text-chronica-coralHover",
                text: String(s.finalScore),
              }),
              el("td", {
                className: "px-3 py-3 font-semibold text-chronica-success",
                text: String(s.correctCount),
              }),
              el("td", {
                className: "px-3 py-3 font-semibold text-chronica-danger",
                text: String(s.wrongCount),
              }),
              ...(isExplore
                ? [
                    el("td", {
                      className: "px-3 py-3 text-xs font-semibold text-chronica-textSecondary",
                      text: formatDurationMs(s.finishTimeMs),
                    }),
                    el("td", {
                      className: "px-3 py-3 font-bold text-chronica-navy",
                      text: `${s.accuracyPercent}%`,
                    }),
                  ]
                : [
                    el("td", {
                      className: "px-3 py-3 font-semibold text-chronica-navy",
                      text: `${s.fooledOthersCount}x`,
                    }),
                    el("td", {
                      className: "px-3 py-3 font-bold text-chronica-navy",
                      text: `${s.accuracyPercent}%`,
                    }),
                    el("td", {
                      className: "px-3 py-3 text-xs text-chronica-textSecondary",
                      text: s.mostCreativeDecoy
                        ? `"${s.mostCreativeDecoy.text}" (${s.mostCreativeDecoy.victimsCount} korban)`
                        : "-",
                    }),
                  ])
            )
          )
        )
      );

      studentsContainer.appendChild(table);
    }

    if (questionsSubEl) {
      questionsSubEl.textContent = isExplore
        ? "Distribusi pemilih opsi A, B, C, D dan persentase jawaban benar untuk setiap soal PG."
        : "Persentase siswa menjawab benar vs terkecoh, beserta jawaban palsu terbanyak sebagai indikator miskonsepsi.";
    }

    if (questionsContainer) {
      clearElement(questionsContainer);
      for (const q of questionAnalysis || []) {
        const correctBar = el("div", {
          className: "h-full bg-chronica-success transition-all",
        });
        correctBar.style.width = `${q.correctPercent}%`;

        let detailBlock;
        if (isExplore) {
          const dist = q.optionDistribution || { A: 0, B: 0, C: 0, D: 0 };
          detailBlock = el(
            "div",
            { className: "mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" },
            ...["A", "B", "C", "D"].map((letter) => {
              const isKey = String(q.correctAnswer).toUpperCase() === letter;
              return el(
                "div",
                {
                  className: isKey
                    ? "rounded-chronica-sm border-2 border-chronica-success bg-[#ECFDF0] px-3 py-1.5 text-xs font-bold text-chronica-success"
                    : "rounded-chronica-sm border border-chronica-borderSubtle bg-chronica-white px-3 py-1.5 text-xs font-semibold text-chronica-navy",
                },
                `Opsi ${letter}: ${dist[letter] || 0} siswa${isKey ? " (Kunci)" : ""}`
              );
            })
          );
        } else {
          detailBlock =
            q.topDecoys && q.topDecoys.length > 0
              ? el(
                  "div",
                  { className: "mt-3 flex flex-wrap gap-2" },
                  ...q.topDecoys.map((d) =>
                    el("span", {
                      className:
                        "rounded-full border border-chronica-danger/50 bg-[#FFF0F0] px-3 py-1 text-xs font-bold text-chronica-danger",
                      text: `"${d.text}" — mengecoh ${d.victimsCount} siswa (${d.authors.join(", ") || "-"})`,
                    })
                  )
                )
              : el("p", {
                  className: "mt-2 text-xs text-chronica-textSecondary",
                  text: "Tidak ada siswa yang terkecoh jawaban palsu pada soal ini.",
                });
        }

        questionsContainer.appendChild(
          el(
            "article",
            {
              className:
                "rounded-chronica-xl border-2 border-chronica-navy/20 bg-chronica-creamSoft p-4",
            },
            el(
              "div",
              { className: "flex flex-wrap items-start justify-between gap-2" },
              el("span", {
                className:
                  "rounded-full bg-chronica-coral px-3 py-0.5 font-pixel text-xs font-bold text-chronica-creamSoft",
                text: `Soal ${q.roundNumber}`,
              }),
              el("span", {
                className: "text-xs font-bold text-chronica-navy",
                text: `Benar: ${q.correctCount} (${q.correctPercent}%) • Salah: ${q.fooledCount} (${q.fooledPercent}%)`,
              })
            ),
            el("h4", {
              className: "mt-2 text-sm font-bold text-chronica-navy",
              text: q.questionText,
            }),
            el("p", {
              className: "mt-1 text-xs font-bold text-chronica-success",
              text: `Kunci Jawaban: ${q.correctAnswer}`,
            }),
            el(
              "div",
              {
                className:
                  "mt-3 h-2.5 w-full overflow-hidden rounded-full bg-chronica-danger/30",
              },
              correctBar
            ),
            detailBlock
          )
        );
      }
    }

    historyView?.classList.add("hidden");
    detailView?.classList.remove("hidden");
  } catch (err) {
    showBanner(
      banner,
      "error",
      err.message || "Gagal memuat detail analitik sesi."
    );
  }
}

let pendingDeleteSession = null;

function openDeleteSessionModal(session) {
  pendingDeleteSession = session;
  const modal = document.getElementById("delete-session-modal");
  const titleEl = document.getElementById("delete-session-quiz-title");
  const pinEl = document.getElementById("delete-session-pin");
  if (!modal) return;

  if (titleEl) titleEl.textContent = session.quizTitle || "Paket Kuis";
  if (pinEl) pinEl.textContent = `PIN Sesi: ${session.pin || "-"}`;

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function closeDeleteSessionModal() {
  pendingDeleteSession = null;
  const modal = document.getElementById("delete-session-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function initDeleteSessionModal() {
  const modal = document.getElementById("delete-session-modal");
  const cancelBtn = document.getElementById("cancel-delete-session-btn");
  const confirmBtn = document.getElementById("confirm-delete-session-btn");
  const banner = document.getElementById("dashboard-banner");

  cancelBtn?.addEventListener("click", closeDeleteSessionModal);
  modal?.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeDeleteSessionModal();
    }
  });

  confirmBtn?.addEventListener("click", async () => {
    if (!pendingDeleteSession) return;
    const targetSession = pendingDeleteSession;
    try {
      setButtonLoading(confirmBtn, true, "Menghapus...");
      await analyticsApi.deleteSession(targetSession.id);
      state.sessions = state.sessions.filter((s) => s.id !== targetSession.id);
      renderSessionsList();
      closeDeleteSessionModal();
      showBanner(
        banner,
        "success",
        `Riwayat sesi "${targetSession.quizTitle}" (PIN ${targetSession.pin}) berhasil dihapus.`
      );
    } catch (err) {
      closeDeleteSessionModal();
      showBanner(
        banner,
        "error",
        err.message || "Gagal menghapus riwayat sesi."
      );
    } finally {
      setButtonLoading(confirmBtn, false);
    }
  });
}

function initAnalyticsTab() {
  const refreshBtn = document.getElementById("analytics-refresh-btn");
  const backBtn = document.getElementById("analytics-back-btn");
  const historyView = document.getElementById("analytics-history-view");
  const detailView = document.getElementById("analytics-detail-view");

  refreshBtn?.addEventListener("click", () => loadSessions());
  backBtn?.addEventListener("click", () => {
    detailView?.classList.add("hidden");
    historyView?.classList.remove("hidden");
  });
  initDeleteSessionModal();
}

function initProfileModal() {
  const openBtn = document.getElementById("open-profile-modal-btn");
  const modal = document.getElementById("edit-profile-modal");
  const closeBtn = document.getElementById("close-profile-modal-btn");
  const cancelBtn = document.getElementById("cancel-profile-modal-btn");
  const form = document.getElementById("edit-profile-form");
  const banner = document.getElementById("profile-modal-banner");
  const fullNameInput = document.getElementById("profile-fullname-input");
  const emailInput = document.getElementById("profile-email-input");
  const currentPassInput = document.getElementById("profile-current-password");
  const newPassInput = document.getElementById("profile-new-password");
  const confirmPassInput = document.getElementById("profile-confirm-password");
  const submitBtn = document.getElementById("submit-profile-modal-btn");
  const dashboardBanner = document.getElementById("dashboard-banner");

  function setOpen(isOpen) {
    if (!modal) return;
    modal.classList.toggle("hidden", !isOpen);
    modal.classList.toggle("flex", isOpen);
    if (isOpen) {
      hideBanner(banner);
      if (fullNameInput) fullNameInput.value = state.teacher?.fullName || "";
      if (emailInput) emailInput.value = state.teacher?.email || "";
      if (currentPassInput) currentPassInput.value = "";
      if (newPassInput) newPassInput.value = "";
      if (confirmPassInput) confirmPassInput.value = "";
    }
  }

  openBtn?.addEventListener("click", () => setOpen(true));
  closeBtn?.addEventListener("click", () => setOpen(false));
  cancelBtn?.addEventListener("click", () => setOpen(false));
  modal?.addEventListener("click", (event) => {
    if (event.target === modal) setOpen(false);
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideBanner(banner);

    const fullName = (fullNameInput?.value || "").trim();
    const email = (emailInput?.value || "").trim();
    const currentPassword = currentPassInput?.value || "";
    const newPassword = newPassInput?.value || "";
    const confirmPassword = confirmPassInput?.value || "";

    if (fullName.length < 2) {
      showBanner(banner, "error", "Nama lengkap minimal 2 karakter.");
      return;
    }
    if (!email || !email.includes("@")) {
      showBanner(banner, "error", "Masukkan format email yang valid.");
      return;
    }
    if (newPassword.length > 0) {
      if (!currentPassword) {
        showBanner(
          banner,
          "error",
          "Masukkan kata sandi saat ini untuk mengganti kata sandi."
        );
        return;
      }
      if (newPassword.length < 6) {
        showBanner(banner, "error", "Kata sandi baru minimal 6 karakter.");
        return;
      }
      if (newPassword !== confirmPassword) {
        showBanner(banner, "error", "Konfirmasi kata sandi baru tidak cocok.");
        return;
      }
    }

    try {
      setButtonLoading(submitBtn, true, "Menyimpan...");
      const payload = {
        fullName,
        email,
        ...(newPassword.length > 0 ? { currentPassword, newPassword } : {}),
      };
      const data = await authApi.updateProfile(payload);
      if (data?.teacher) {
        state.teacher = data.teacher;
        const nameEl = document.getElementById("teacher-name");
        const emailEl = document.getElementById("teacher-email");
        if (nameEl) nameEl.textContent = data.teacher.fullName;
        if (emailEl) emailEl.textContent = data.teacher.email;
      }
      setOpen(false);
      showBanner(
        dashboardBanner,
        "success",
        "Profil akun guru berhasil diperbarui."
      );
    } catch (err) {
      showBanner(banner, "error", err.message || "Gagal memperbarui profil.");
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });
}

async function initDashboard() {
  initThemeToggle();
  const teacher = await ensureAuthenticated();
  if (!teacher) return;

  state.teacher = teacher;

  const teacherNameEl = document.getElementById("teacher-name");
  const teacherEmailEl = document.getElementById("teacher-email");
  const logoutBtn = document.getElementById("dashboard-logout-btn");

  if (teacherNameEl) teacherNameEl.textContent = teacher.fullName;
  if (teacherEmailEl) teacherEmailEl.textContent = teacher.email;

  logoutBtn?.addEventListener("click", async () => {
    try {
      setButtonLoading(logoutBtn, true, "Keluar...");
      await authApi.logout();
    } finally {
      window.location.replace("/login.html");
    }
  });

  const tabs = initTabs();
  initProfileModal();
  initQuizModeFilters();
  initSessionModeFilters();
  initAnalyticsTab();
  initPreviewModal();
  initAiQuizGeneratorModal();
  initUploadForm();
  await loadQuizzes();

  if (window.location.hash === "#analytics") {
    tabs.activateTab("analytics");
  } else if (window.location.hash === "#upload") {
    document.getElementById("upload")?.scrollIntoView({ behavior: "smooth" });
  }
}

initDashboard();
