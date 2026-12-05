// Pembungkus koneksi Socket.IO sisi Host (Layar Proyektor Guru)
export function createHostSocket(handlers = {}) {
  const socket = window.io({
    withCredentials: true,
    autoConnect: true,
  });

  // Mengirim event ke server dengan balasan Promise acknowledgement
  function emitWithAck(eventName, payload = {}) {
    return new Promise((resolve, reject) => {
      socket.emit(eventName, payload, (response) => {
        if (!response) {
          reject(new Error("Tidak ada respons dari server."));
          return;
        }
        if (!response.ok) {
          reject(new Error(response.message || "Aksi ditolak server."));
          return;
        }
        resolve(response.data ?? response);
      });
    });
  }

  // Registrasi listener seluruh event real-time dari server ke Host
  socket.on("connect", () => handlers.onConnect?.());
  socket.on("disconnect", (reason) => handlers.onDisconnect?.(reason));
  socket.on("connect_error", (err) => handlers.onConnectError?.(err));

  socket.on("room:players_updated", (data) => handlers.onPlayersUpdated?.(data));
  socket.on("room:player_color_updated", (data) =>
    handlers.onPlayerColorUpdated?.(data)
  );
  socket.on("room:reset_to_lobby", (data) => handlers.onResetToLobby?.(data));
  socket.on("game:phase_writing", (data) => handlers.onPhaseWriting?.(data));
  socket.on("game:progress_updated", (data) =>
    handlers.onProgressUpdated?.(data)
  );
  socket.on("game:phase_voting", (data) => handlers.onPhaseVoting?.(data));
  socket.on("game:reveal_decoy", (data) => handlers.onRevealDecoy?.(data));
  socket.on("game:reveal_answer", (data) => handlers.onRevealAnswer?.(data));
  socket.on("game:reveal_timer_state", (data) =>
    handlers.onRevealTimerState?.(data)
  );
  socket.on("game:round_recap", (data) => handlers.onRoundRecap?.(data));
  socket.on("game:final_podium", (data) => handlers.onFinalPodium?.(data));
  socket.on("game:timer_waiting_min", (data) =>
    handlers.onTimerWaitingMin?.(data)
  );

  return {
    createRoom: (payload) => emitWithAck("host:create_room", payload),
    startGame: (pin) => emitWithAck("host:start_game", { pin }),
    nextStep: (pin) => emitWithAck("host:next_step", { pin }),
    skipReveal: (pin) => emitWithAck("host:skip_reveal", { pin }),
    toggleRevealPause: (pin) =>
      emitWithAck("host:toggle_reveal_pause", { pin }),
    nextAfterReveal: (pin) => emitWithAck("host:next_after_reveal", { pin }),
    playAgain: (pin) => emitWithAck("host:play_again", { pin }),
    disconnect: () => socket.disconnect(),
  };
}
