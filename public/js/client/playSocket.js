// Pembungkus koneksi Socket.IO sisi Client (Layar Mobile Siswa)
export function createPlaySocket(handlers = {}) {
  const socket = window.io({
    autoConnect: true,
  });

  // Mengirim event ke server dan menunggu balasan acknowledgement
  function emitWithAck(eventName, payload = {}) {
    return new Promise((resolve, reject) => {
      socket.emit(eventName, payload, (response) => {
        if (!response) {
          reject(new Error("Tidak ada respons dari server."));
          return;
        }
        if (!response.ok) {
          const err = new Error(response.message || "Permintaan ditolak server.");
          err.code = response.code;
          reject(err);
          return;
        }
        resolve(response.data ?? response);
      });
    });
  }

  socket.on("connect", () => handlers.onConnect?.());
  socket.on("disconnect", (reason) => handlers.onDisconnect?.(reason));
  socket.on("connect_error", (err) => handlers.onConnectError?.(err));

  socket.on("room:players_updated", (data) => handlers.onPlayersUpdated?.(data));
  socket.on("room:player_color_updated", (data) =>
    handlers.onPlayerColorUpdated?.(data)
  );
  socket.on("room:reset_to_lobby", (data) => handlers.onResetToLobby?.(data));
  socket.on("room:host_closed", (data) => handlers.onHostClosed?.(data));
  socket.on("game:phase_writing", (data) => handlers.onPhaseWriting?.(data));
  socket.on("game:progress_updated", (data) =>
    handlers.onProgressUpdated?.(data)
  );
  socket.on("game:phase_voting", (data) => handlers.onPhaseVoting?.(data));
  socket.on("game:reveal_decoy", (data) => handlers.onRevealDecoy?.(data));
  socket.on("game:reveal_answer", (data) => handlers.onRevealAnswer?.(data));
  socket.on("game:round_recap", (data) => handlers.onRoundRecap?.(data));
  socket.on("game:final_podium", (data) => handlers.onFinalPodium?.(data));

  return {
    joinRoom: (payload) => emitWithAck("client:join_room", payload),
    reconnect: (payload) => emitWithAck("client:reconnect", payload),
    updateColor: (payload) => emitWithAck("client:update_color", payload),
    submitDecoy: (payload) => emitWithAck("client:submit_decoy", payload),
    submitVote: (payload) => emitWithAck("client:submit_vote", payload),
    disconnect: () => socket.disconnect(),
  };
}
