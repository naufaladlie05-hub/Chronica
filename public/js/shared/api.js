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

  const response = await fetch(url, fetchOptions);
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
};

// Kumpulan endpoint manajemen paket soal Excel/CSV & Edit di modal
export const quizApi = {
  list: () => apiRequest("/api/quizzes", { method: "GET" }),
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
};

// Kumpulan endpoint riwayat sesi permainan, analitik, & export Excel guru
export const analyticsApi = {
  listSessions: () => apiRequest("/api/sessions", { method: "GET" }),
  getSessionAnalytics: (sessionId) =>
    apiRequest(`/api/sessions/${encodeURIComponent(sessionId)}/analytics`, {
      method: "GET",
    }),
  getExportUrl: (sessionId) =>
    `/api/sessions/${encodeURIComponent(sessionId)}/export`,
};
