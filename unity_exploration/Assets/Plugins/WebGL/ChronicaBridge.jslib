mergeInto(LibraryManager.library, {
  Chronica_NotifyUnityReady: function () {
    if (window.ChronicaWebGLBridge && typeof window.ChronicaWebGLBridge.onUnityReady === "function") {
      window.ChronicaWebGLBridge.onUnityReady();
    }
  },

  Chronica_SendMove: function (x, y, dirPtr, animPtr) {
    if (!window.ChronicaWebGLBridge || typeof window.ChronicaWebGLBridge.sendMove !== "function") {
      return;
    }
    var readStr = typeof UTF8ToString === "function" ? UTF8ToString : Pointer_stringify;
    var dir = readStr(dirPtr);
    var animState = readStr(animPtr);
    window.ChronicaWebGLBridge.sendMove(x, y, dir, animState);
  },

  Chronica_SendChestOpen: function (chestIdPtr) {
    if (!window.ChronicaWebGLBridge || typeof window.ChronicaWebGLBridge.sendChestOpen !== "function") {
      return;
    }
    var readStr = typeof UTF8ToString === "function" ? UTF8ToString : Pointer_stringify;
    window.ChronicaWebGLBridge.sendChestOpen(readStr(chestIdPtr));
  },

  Chronica_SendChestClose: function (chestIdPtr) {
    if (!window.ChronicaWebGLBridge || typeof window.ChronicaWebGLBridge.sendChestClose !== "function") {
      return;
    }
    var readStr = typeof UTF8ToString === "function" ? UTF8ToString : Pointer_stringify;
    window.ChronicaWebGLBridge.sendChestClose(readStr(chestIdPtr));
  },

  Chronica_SendChestAnswer: function (chestIdPtr, optionPtr) {
    if (!window.ChronicaWebGLBridge || typeof window.ChronicaWebGLBridge.sendChestAnswer !== "function") {
      return;
    }
    var readStr = typeof UTF8ToString === "function" ? UTF8ToString : Pointer_stringify;
    window.ChronicaWebGLBridge.sendChestAnswer(readStr(chestIdPtr), readStr(optionPtr));
  },

  Chronica_SendExploreExit: function () {
    if (window.ChronicaWebGLBridge && typeof window.ChronicaWebGLBridge.sendExploreExit === "function") {
      window.ChronicaWebGLBridge.sendExploreExit();
    }
  },

  Chronica_NotifySpectateCleared: function () {
    if (window.ChronicaWebGLBridge && typeof window.ChronicaWebGLBridge.onSpectateCleared === "function") {
      window.ChronicaWebGLBridge.onSpectateCleared();
    }
  }
});
