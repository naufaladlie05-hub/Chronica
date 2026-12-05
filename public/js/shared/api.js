// Helper terpusat untuk memanggil REST API menggunakan Fetch API dan cookie HTTP-only
export async function apiRequest(url, options = {}) {
  const fetchOptions = {
    credentials: "include",
    ...options,
    headers: {
      ...(options.headers || {}),
    },
  };

  // Serialisasi body object menjadi JSON otomatis kecuali jika berupa FormData
  if (
    fetchOptions.body &&
    !(fetchOptions.body instanceof FormData) &&
    typeof fetchOptions.body === "object"
  ) {
    fetchOptions.headers["Content-Type"] = "application/json";
    fetchOptions.body = JSON.stringify(fetchOptions.body);
  }

  let response;
  try {
    response = await fetch(url, fetchOptions);
  } catch {
    const netError = new Error(
      "Koneksi ke server lokal terputus atau waktu tunggu habis. Pastikan server berjalan lalu coba lagi."
    );
    netError.status = 0;
    throw netError;
  }

  let payload = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success) {
    const error = new Error(
      payload?.error || `Permintaan gagal dengan status ${response.status}.`
    );
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload.data;
}

// Kumpulan endpoint autentikasi akun guru
export const authApi = {
  register: (data) =>
    apiRequest("/api/auth/register", { method: "POST", body: data }),
  login: (data) =>
    apiRequest("/api/auth/login", { method: "POST", body: data }),
  logout: () => apiRequest("/api/auth/logout", { method: "POST" }),
  me: () => apiRequest("/api/auth/me", { method: "GET" }),
  updateProfile: (data) =>
    apiRequest("/api/auth/profile", { method: "PATCH", body: data }),
};

// Kumpulan endpoint manajemen paket soal Excel/CSV, Generator AI, & Edit di modal
export const quizApi = {
  list: (mode) =>
    apiRequest(
      mode ? `/api/quizzes?mode=${encodeURIComponent(mode)}` : "/api/quizzes",
      { method: "GET" }
    ),
  create: (data) =>
    apiRequest("/api/quizzes", { method: "POST", body: data }),
  upload: (formData) =>
    apiRequest("/api/quizzes/upload", { method: "POST", body: formData }),
  update: (quizId, data) =>
    apiRequest(`/api/quizzes/${encodeURIComponent(quizId)}`, {
      method: "PUT",
      body: data,
    }),
  duplicate: (quizId) =>
    apiRequest(`/api/quizzes/${encodeURIComponent(quizId)}/duplicate`, {
      method: "POST",
    }),
  remove: (quizId) =>
    apiRequest(`/api/quizzes/${encodeURIComponent(quizId)}`, {
      method: "DELETE",
    }),
  templateDownloadUrl: "/api/quizzes/template-download",
  explorationTemplateDownloadUrl: "/api/quizzes/template/exploration",
};

// Kumpulan endpoint riwayat sesi permainan, analitik, & export Excel guru
export const analyticsApi = {
  listSessions: (mode) =>
    apiRequest(
      mode ? `/api/sessions?mode=${encodeURIComponent(mode)}` : "/api/sessions",
      { method: "GET" }
    ),
  getSessionAnalytics: (sessionId) =>
    apiRequest(`/api/sessions/${encodeURIComponent(sessionId)}/analytics`, {
      method: "GET",
    }),
  getExportUrl: (sessionId) =>
    `/api/sessions/${encodeURIComponent(sessionId)}/export`,
  deleteSession: (sessionId) =>
    apiRequest(`/api/sessions/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    }),
};

// Kumpulan endpoint Gemini AI Terkendali (Evaluasi Siswa & Generator Soal Guru)
export const aiApi = {
  evaluateSession: (data) =>
    apiRequest("/api/ai/evaluate-session", { method: "POST", body: data }),
  generateQuiz: (data) =>
    apiRequest("/api/ai/generate-quiz", { method: "POST", body: data }),
};

// Deteksi mode room berdasarkan PIN 4 huruf
export const roomApi = {
  getInfo: (pin) =>
    apiRequest(`/api/rooms/${encodeURIComponent(String(pin || "").trim().toUpperCase())}/info`, {
      method: "GET",
    }),
};
