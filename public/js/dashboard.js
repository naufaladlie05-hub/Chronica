import { analyticsApi, authApi, quizApi } from "./shared/api.js";
import { createAvatarImg } from "./shared/avatarRenderer.js";
import {
  clearElement,
  el,
  hideBanner,
  setButtonLoading,
  showBanner,
} from "./shared/domUtils.js";

const MAX_UPLOAD_SIZE_BYTES = 2 * 1024 * 1024;
const MAX_QUESTIONS_PER_QUIZ = 50;

// State sederhana halaman dashboard guru
const state = {
  teacher: null,
  quizzes: [],
  selectedFile: null,
  sessions: [],
  sessionsLoaded: false,
  activeAnalytics: null,
};

// State khusus modal pratinjau dan editor soal
const modalState = {
  quiz: null,
  mode: "preview", // "preview" | "edit"
  isDuplicateFlow: false,
  draft: null,
};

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
  modalState.draft = null;
}

// Merender daftar soal mode baca (pratinjau) dan tombol aksi header sesuai tipe kuis
function enterPreviewMode(quiz, bannerInfo = null) {
  const badgeEl = document.getElementById("preview-modal-badge");
  const titleEl = document.getElementById("preview-modal-title");
  const metaEl = document.getElementById("preview-modal-meta");
  const actionsEl = document.getElementById("preview-modal-actions");
  const bannerEl = document.getElementById("preview-modal-banner");
  const listEl = document.getElementById("preview-modal-list");
  const footerEl = document.getElementById("preview-modal-footer");

  if (!listEl || !actionsEl) return;

  modalState.quiz = quiz;
  modalState.mode = "preview";
  modalState.isDuplicateFlow = false;
  modalState.draft = null;

  if (badgeEl) {
    badgeEl.textContent = quiz.isTemplate
      ? "TEMPLATE BAWAAN SISTEM"
      : "PAKET SOAL KUSTOM";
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

  // Template bawaan memakai tombol "Duplikat & Edit", paket kustom memakai "Edit Soal"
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
      el(
        "div",
        { className: "mt-3 flex flex-wrap items-center gap-2" },
        el("span", {
          className:
            "rounded-full border border-chronica-success/40 bg-[#ECFDF0] px-3 py-1 text-xs font-bold text-chronica-success",
          text: `Jawaban Benar: ${question.correctAnswer}`,
        })
      ),
    ];

    if (question.explanation) {
      children.push(
        el("p", {
          className: "mt-2 text-xs leading-relaxed text-chronica-textSecondary",
          text: `Pembahasan: ${question.explanation}`,
        })
      );
    }

    const card = el(
      "article",
      {
        className:
          "rounded-chronica-lg border-2 border-chronica-navy/20 bg-chronica-white p-4 shadow-soft-sm",
      },
      ...children
    );
    listEl.appendChild(card);
  }
}

// Merender form editor judul, deskripsi, dan daftar butir soal di dalam modal via DOM API
function renderEditForm(focusQuestionIndex = null) {
  const listEl = document.getElementById("preview-modal-list");
  const footerEl = document.getElementById("preview-modal-footer");
  const draft = modalState.draft;
  if (!listEl || !draft) return;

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
    const aInputId = `edit-question-answer-${index}`;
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
      el(
        "div",
        {},
        el("label", {
          className: "block text-xs font-bold text-chronica-success",
          text: "Jawaban Benar * (maks. 80 karakter)",
          attrs: { for: aInputId },
        }),
        aInput
      ),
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
      text: `${totalQuestions} / ${MAX_QUESTIONS_PER_QUIZ} Soal`,
    });

    const isAtMax = totalQuestions >= MAX_QUESTIONS_PER_QUIZ;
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
          if (draft.questions.length >= MAX_QUESTIONS_PER_QUIZ) return;
          draft.questions.push({
            questionText: "",
            correctAnswer: "",
            explanation: "",
          });
          const newIndex = draft.questions.length - 1;
          renderEditForm(newIndex);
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

// Memvalidasi dan menyimpan hasil edit paket soal ke backend (atau duplikat dulu jika template)
async function handleSaveQuizEdit(saveBtn) {
  const bannerEl = document.getElementById("preview-modal-banner");
  const dashboardBanner = document.getElementById("dashboard-banner");
  const draft = modalState.draft;
  if (!draft || !modalState.quiz) return;

  hideBanner(bannerEl);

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

  if (!draft.questions.length) {
    showBanner(bannerEl, "error", "Minimal harus ada 1 butir soal.");
    return;
  }

  const normalizedQuestions = [];
  for (let i = 0; i < draft.questions.length; i += 1) {
    const q = draft.questions[i];
    const questionText = (q.questionText || "").trim();
    const correctAnswer = (q.correctAnswer || "").trim();
    const explanation = (q.explanation || "").trim();

    if (!questionText) {
      showBanner(bannerEl, "error", `Soal #${i + 1}: teks pertanyaan wajib diisi.`);
      return;
    }
    if (questionText.length > 500) {
      showBanner(
        bannerEl,
        "error",
        `Soal #${i + 1}: pertanyaan maksimal 500 karakter.`
      );
      return;
    }
    if (!correctAnswer) {
      showBanner(bannerEl, "error", `Soal #${i + 1}: jawaban benar wajib diisi.`);
      return;
    }
    if (correctAnswer.length > 80) {
      showBanner(
        bannerEl,
        "error",
        `Soal #${i + 1}: jawaban benar maksimal 80 karakter.`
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

    normalizedQuestions.push({
      ...(q.id ? { id: q.id } : {}),
      questionText,
      correctAnswer,
      explanation,
    });
  }

  const payload = {
    title: cleanTitle,
    description: cleanDesc,
    questions: normalizedQuestions,
  };

  try {
    setButtonLoading(saveBtn, true, "Menyimpan...");
    let targetQuizId = modalState.quiz.id;

    // Jika berasal dari template bawaan, duplikat menjadi milik guru terlebih dahulu
    if (modalState.isDuplicateFlow) {
      const dupResult = await quizApi.duplicate(modalState.quiz.id);
      targetQuizId = dupResult.quiz.id;
      // Soal pada salinan baru memiliki ID baru sehingga dikirim tanpa ID lama
      payload.questions = normalizedQuestions.map(({ id: _omit, ...rest }) => rest);
    }

    const { quiz: savedQuiz } = await quizApi.update(targetQuizId, payload);
    const successMsg = modalState.isDuplicateFlow
      ? `Template berhasil diduplikasi menjadi paket soal kustom "${savedQuiz.title}"!`
      : `Perubahan pada "${savedQuiz.title}" berhasil disimpan.`;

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

// Mengaktifkan mode Edit di dalam modal (baik edit langsung maupun Duplikat & Edit)
function enterEditMode({ isDuplicateFlow = false } = {}) {
  const quiz = modalState.quiz;
  if (!quiz) return;

  const badgeEl = document.getElementById("preview-modal-badge");
  const titleEl = document.getElementById("preview-modal-title");
  const metaEl = document.getElementById("preview-modal-meta");
  const actionsEl = document.getElementById("preview-modal-actions");
  const bannerEl = document.getElementById("preview-modal-banner");

  if (!actionsEl) return;

  const suffix = " (Salinan)";
  const copyTitle = `${quiz.title.slice(0, 120 - suffix.length)}${suffix}`;

  modalState.mode = "edit";
  modalState.isDuplicateFlow = isDuplicateFlow;
  modalState.draft = {
    title: isDuplicateFlow ? copyTitle : quiz.title,
    description: quiz.description || "",
    questions: (quiz.questions || []).map((q) => ({
      ...(isDuplicateFlow ? {} : { id: q.id }),
      questionText: q.questionText || "",
      correctAnswer: q.correctAnswer || "",
      explanation: q.explanation || "",
    })),
  };

  if (badgeEl) {
    badgeEl.textContent = isDuplicateFlow
      ? "DUPLIKAT & EDIT TEMPLATE"
      : "MODE EDIT PAKET SOAL";
  }
  if (titleEl) {
    titleEl.textContent = isDuplicateFlow
      ? `Salin dari: ${quiz.title}`
      : `Edit: ${quiz.title}`;
  }
  if (metaEl) {
    metaEl.textContent = isDuplicateFlow
      ? "Template asli tetap aman; perubahan akan disimpan sebagai paket soal kustom baru."
      : "Ubah judul, deskripsi, atau butir soal di bawah ini lalu klik Simpan Perubahan.";
  }

  if (isDuplicateFlow) {
    showBanner(
      bannerEl,
      "info",
      "Mode Duplikat & Edit aktif: template bawaan tidak akan berubah, hasil editan akan menjadi paket soal kustom milik Anda."
    );
  } else {
    hideBanner(bannerEl);
  }

  clearElement(actionsEl);

  const saveBtn = el("button", {
    className:
      "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-coral px-3.5 py-1.5 text-sm font-bold text-chronica-creamSoft transition-colors hover:bg-chronica-coralHover",
    text: "Simpan Perubahan",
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
      click: () => enterPreviewMode(modalState.quiz),
    },
  });

  actionsEl.appendChild(saveBtn);
  actionsEl.appendChild(cancelBtn);

  renderEditForm();
}

// Membuka modal pratinjau soal untuk paket kuis tertentu secara aman anti-XSS
function openPreviewModal(quiz) {
  const modal = document.getElementById("preview-modal");
  if (!modal) return;

  enterPreviewMode(quiz);
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

// Inisialisasi event penutupan modal (backdrop klik & tombol Escape)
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

// Merender daftar kartu paket kuis di Pustaka Paket Soal menggunakan DOM API murni
function renderQuizList() {
  const container = document.getElementById("quiz-list-container");
  const totalBadge = document.getElementById("quiz-total-badge");
  const dashboardBanner = document.getElementById("dashboard-banner");
  if (!container) return;

  clearElement(container);

  if (totalBadge) {
    totalBadge.textContent = `${state.quizzes.length} Paket Soal`;
  }

  if (state.quizzes.length === 0) {
    container.appendChild(
      el(
        "div",
        {
          className:
            "col-span-full rounded-chronica-xl border-2 border-dashed border-chronica-slate bg-chronica-white p-8 text-center text-sm text-chronica-textSecondary",
        },
        "Belum ada paket soal. Unduh template lalu unggah soal pertama Anda di atas."
      )
    );
    return;
  }

  for (const quiz of state.quizzes) {
    const badge = el("span", {
      className: quiz.isTemplate
        ? "inline-block rounded-full border border-chronica-slate bg-[#EEF6F8] px-3 py-0.5 text-[11px] font-extrabold text-chronica-navy"
        : "inline-block rounded-full border border-chronica-coral bg-chronica-cream px-3 py-0.5 text-[11px] font-extrabold text-chronica-coralHover",
      text: quiz.isTemplate ? "TEMPLATE BAWAAN" : "SOAL KUSTOM",
    });

    const title = el("h3", {
      className: "mt-3 font-sans text-[19px] font-bold text-chronica-navy",
      text: quiz.title,
    });

    const description = el("p", {
      className: "mt-1.5 line-clamp-2 min-h-[40px] text-sm text-chronica-textSecondary",
      text: quiz.description || "Paket soal teks siap dimainkan di kelas.",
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
      className:
        "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-coral px-3.5 py-2 text-xs font-bold text-chronica-creamSoft transition-colors hover:bg-chronica-coralHover",
      text: "Host Lobby",
      attrs: { type: "button" },
      on: {
        click: () => {
          window.location.href = `/host.html?quizId=${encodeURIComponent(quiz.id)}`;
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

    const card = el(
      "article",
      {
        className:
          "flex flex-col justify-between rounded-chronica-xl border-2 border-chronica-navy bg-chronica-white p-5 shadow-soft-sm transition-transform hover:-translate-y-0.5",
      },
      el("div", {}, badge, title, description, stats),
      actionsRow
    );

    container.appendChild(card);
  }
}

// Mengambil daftar paket soal dari server dan memperbarui tampilan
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

// Mengatur interaksi Drag & Drop dan upload file Excel/CSV
function initUploadForm() {
  const form = document.getElementById("upload-quiz-form");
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

    // Bantu isi judul otomatis dari nama file jika kolom judul masih kosong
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
    const file = fileInput.files?.[0] || null;
    setSelectedFile(file);
  });

  resetBtn?.addEventListener("click", () => {
    form?.reset();
    setSelectedFile(null);
    hideBanner(uploadBanner);
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideBanner(uploadBanner);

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

// Memformat tanggal sesi ke format lokal Indonesia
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

// Merender daftar riwayat sesi permainan di Tab Riwayat & Analitik
function renderSessionsList() {
  const container = document.getElementById("analytics-sessions-container");
  const countBadge = document.getElementById("analytics-session-count");
  if (!container) return;

  clearElement(container);
  if (countBadge) {
    countBadge.textContent = `${state.sessions.length} Sesi`;
  }

  if (state.sessions.length === 0) {
    container.appendChild(
      el(
        "div",
        {
          className:
            "rounded-chronica-xl border-2 border-dashed border-chronica-slate bg-chronica-creamSoft p-8 text-center text-sm text-chronica-textSecondary",
        },
        "Belum ada riwayat sesi yang selesai. Buka Host Lobby di tab Paket Soal dan mainkan 1 sesi hingga Podium Akhir agar laporan tersimpan otomatis."
      )
    );
    return;
  }

  for (const session of state.sessions) {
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
            className:
              "rounded-full border border-chronica-navy bg-chronica-yellow px-2.5 py-0.5 font-pixel text-xs font-bold text-chronica-navy",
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
      el("div", { className: "flex flex-wrap items-center gap-2" }, viewBtn, exportLink)
    );

    container.appendChild(card);
  }
}

// Mengambil daftar riwayat sesi milik guru dari backend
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

// Menampilkan detail 3 blok analitik (Ringkasan, Rekap Siswa, & Analisis Per Soal)
async function openSessionAnalytics(sessionId) {
  const banner = document.getElementById("dashboard-banner");
  const historyView = document.getElementById("analytics-history-view");
  const detailView = document.getElementById("analytics-detail-view");
  const titleEl = document.getElementById("analytics-detail-title");
  const metaEl = document.getElementById("analytics-detail-meta");
  const exportBtn = document.getElementById("analytics-export-btn");
  const summaryGrid = document.getElementById("analytics-summary-grid");
  const studentsContainer = document.getElementById("analytics-students-container");
  const questionsContainer = document.getElementById("analytics-questions-container");

  try {
    hideBanner(banner);
    const analytics = await analyticsApi.getSessionAnalytics(sessionId);
    state.activeAnalytics = analytics;

    const { summary, studentRecap, questionAnalysis } = analytics;

    if (titleEl) titleEl.textContent = `${summary.quizTitle} (PIN: ${summary.pin})`;
    if (metaEl) {
      metaEl.textContent = `${formatSessionDate(summary.startedAt)} • Timer ${
        summary.timerEnabled ? "Aktif" : "Nonaktif"
      }`;
    }
    if (exportBtn) {
      exportBtn.setAttribute("href", analyticsApi.getExportUrl(summary.id));
    }

    // 1. Render 4 Kartu KPI Ringkasan
    if (summaryGrid) {
      clearElement(summaryGrid);
      const kpis = [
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

    // 2. Render Tabel Rekap Nilai & Kreativitas Siswa
    if (studentsContainer) {
      clearElement(studentsContainer);
      const headers = [
        "Peringkat",
        "Siswa",
        "Total Poin",
        "Benar",
        "Salah",
        "Menipu",
        "Akurasi",
        "Jawaban Palsu Paling Kreatif",
      ];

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
              })
            )
          )
        )
      );

      studentsContainer.appendChild(table);
    }

    // 3. Render Analisis Per Soal & Indikator Miskonsepsi
    if (questionsContainer) {
      clearElement(questionsContainer);
      for (const q of questionAnalysis || []) {
        const decoysNode =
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

        const correctBar = el("div", {
          className: "h-full bg-chronica-success transition-all",
        });
        correctBar.style.width = `${q.correctPercent}%`;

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
                text: `Ronde ${q.roundNumber}`,
              }),
              el("span", {
                className: "text-xs font-bold text-chronica-navy",
                text: `Benar: ${q.correctCount} (${q.correctPercent}%) • Terkecoh: ${q.fooledCount} (${q.fooledPercent}%)`,
              })
            ),
            el("h4", {
              className: "mt-2 text-sm font-bold text-chronica-navy",
              text: q.questionText,
            }),
            el("p", {
              className: "mt-1 text-xs font-bold text-chronica-success",
              text: `Jawaban Benar: ${q.correctAnswer}`,
            }),
            el(
              "div",
              {
                className:
                  "mt-3 h-2.5 w-full overflow-hidden rounded-full bg-chronica-danger/30",
              },
              correctBar
            ),
            el("p", {
              className: "mt-3 text-xs font-bold text-chronica-navy",
              text: "Miskonsepsi / Jawaban Palsu Paling Banyak Mengecoh:",
            }),
            decoysNode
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

// Menginisialisasi tombol navigasi di Tab Riwayat & Analitik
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
}

// Inisialisasi halaman Dashboard Guru
async function initDashboard() {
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
  initAnalyticsTab();
  initPreviewModal();
  initUploadForm();
  await loadQuizzes();

  if (window.location.hash === "#analytics") {
    tabs.activateTab("analytics");
  } else if (window.location.hash === "#upload") {
    document.getElementById("upload")?.scrollIntoView({ behavior: "smooth" });
  }
}

initDashboard();
