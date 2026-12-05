using System.Runtime.InteropServices;
using UnityEngine;

namespace Chronica.Exploration
{
    public class ExplorationBridge : MonoBehaviour
    {
        public static ExplorationBridge Instance { get; private set; }

        [Header("Komponen Sesi")]
        public PlayerController localPlayer;
        public RemotePlayerManager remotePlayerManager;
        public HostCameraController hostCameraController;
        public ChestManager chestManager;
        public GameObject playerHudGroup;
        public GameObject hostHudGroup;

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")]
        private static extern void Chronica_NotifyUnityReady();

        [DllImport("__Internal")]
        private static extern void Chronica_SendMove(float x, float y, string dir, string animState);

        [DllImport("__Internal")]
        private static extern void Chronica_SendChestOpen(string chestId);

        [DllImport("__Internal")]
        private static extern void Chronica_SendChestClose(string chestId);

        [DllImport("__Internal")]
        private static extern void Chronica_SendChestAnswer(string chestId, string selectedOption);

        [DllImport("__Internal")]
        private static extern void Chronica_SendExploreExit();

        [DllImport("__Internal")]
        private static extern void Chronica_NotifySpectateCleared();
#endif

        private string activeRole = "PLAYER";
        private string localPlayerId = "";
        private bool sessionInitialized;
        private bool isSoloLocal;

        // State demo lokal khusus Unity Editor Play Mode (jika tidak terhubung browser)
        private int editorDemoScore;
        private int editorDemoSolved;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            Application.runInBackground = true;
        }

        private void Start()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            Chronica_NotifyUnityReady();
#else
            Invoke(nameof(StartEditorDemoIfUnitialized), 0.35f);
#endif
        }

        // Dipanggil dari JS Bridge (WebGL) saat sesi dimulai atau Host masuk
        public void InitSession(string json)
        {
            if (string.IsNullOrEmpty(json)) return;
            InitSessionPayload payload = JsonUtility.FromJson<InitSessionPayload>(json);
            if (payload == null) return;

            sessionInitialized = true;
            activeRole = string.IsNullOrEmpty(payload.role) ? "PLAYER" : payload.role.ToUpperInvariant();
            localPlayerId = payload.playerId ?? "";

            bool isHost = activeRole == "HOST";
            isSoloLocal = !isHost && payload.isSolo;
            bool isWaitingLobby = !isHost && payload.waitingLobby;

            if (playerHudGroup != null)
            {
                playerHudGroup.SetActive(!isHost && !isWaitingLobby);
            }
            if (hostHudGroup != null)
            {
                hostHudGroup.SetActive(isHost);
            }

            if (localPlayer != null)
            {
                localPlayer.SetPlayerActive(!isHost, payload.primaryColor, payload.secondaryColor, !isWaitingLobby);
            }

            if (hostCameraController != null)
            {
                hostCameraController.ConfigureMode(isHost);
            }

            if (chestManager != null)
            {
                chestManager.InitializeChests(payload);
            }

            if (remotePlayerManager != null && payload.initialPlayers != null && payload.initialPlayers.Length > 0)
            {
                remotePlayerManager.ApplyWorldTick(new WorldTickPayload
                {
                    pin = payload.pin,
                    endsAt = payload.endsAt,
                    players = payload.initialPlayers
                }, localPlayerId);
            }
        }

        public void OnHostChestUpdate(string json)
        {
            if (string.IsNullOrEmpty(json) || chestManager == null) return;
            HostChestUpdatePayload payload = JsonUtility.FromJson<HostChestUpdatePayload>(json);
            chestManager.HandleHostChestUpdate(payload);
        }

        public void NotifySpectateCleared()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            Chronica_NotifySpectateCleared();
#endif
        }

        public void OnWorldTick(string json)
        {
            if (string.IsNullOrEmpty(json)) return;
            WorldTickPayload tick = JsonUtility.FromJson<WorldTickPayload>(json);
            if (tick == null) return;

            if (chestManager != null && tick.endsAt > 0)
            {
                chestManager.SyncServerEndTime(tick.endsAt);
            }

            if (remotePlayerManager != null)
            {
                remotePlayerManager.ApplyWorldTick(tick, localPlayerId);
            }
        }

        public void OnChestQuestion(string json)
        {
            if (string.IsNullOrEmpty(json) || chestManager == null) return;
            ChestQuestionPayload payload = JsonUtility.FromJson<ChestQuestionPayload>(json);
            chestManager.ShowQuestionModal(payload);
        }

        public void OnChestClosed(string json)
        {
            if (string.IsNullOrEmpty(json) || chestManager == null) return;
            ChestClosedPayload payload = JsonUtility.FromJson<ChestClosedPayload>(json);
            chestManager.HandleChestClosed(payload);
        }

        public void OnChestResult(string json)
        {
            if (string.IsNullOrEmpty(json) || chestManager == null) return;
            ChestResultPayload payload = JsonUtility.FromJson<ChestResultPayload>(json);
            chestManager.HandleChestResult(payload);
        }

        public void OnSessionEnded(string json)
        {
            if (chestManager == null) return;
            SessionEndedPayload payload = string.IsNullOrEmpty(json)
                ? new SessionEndedPayload()
                : JsonUtility.FromJson<SessionEndedPayload>(json);
            chestManager.HandleSessionEnded(payload);
        }

        public void OnConnectionError(string json)
        {
            if (chestManager == null || string.IsNullOrEmpty(json)) return;
            ConnectionErrorPayload err = JsonUtility.FromJson<ConnectionErrorPayload>(json);
            if (err != null && !string.IsNullOrEmpty(err.message))
            {
                chestManager.ShowToast(err.message, 5f);
            }
        }

        public void SendPlayerMove(float sx, float sy, string dir, string animState)
        {
            if (isSoloLocal) return;
#if UNITY_WEBGL && !UNITY_EDITOR
            Chronica_SendMove(sx, sy, dir ?? "down", animState ?? "idle");
#endif
        }

        public void RequestOpenChest(string chestId)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            Chronica_SendChestOpen(chestId);
#else
            SimulateEditorOpenChest(chestId);
#endif
        }

        public void RequestCloseChest(string chestId)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            Chronica_SendChestClose(chestId);
#else
            SimulateEditorCloseChest(chestId);
#endif
        }

        public void RequestAnswerChest(string chestId, string selectedOption)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            Chronica_SendChestAnswer(chestId, selectedOption);
#else
            SimulateEditorAnswerChest(chestId, selectedOption);
#endif
        }

        public void RequestExitExplore()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            Chronica_SendExploreExit();
#else
            if (chestManager != null) chestManager.ShowToast("Demo Editor selesai.", 2.5f);
#endif
        }

        private void StartEditorDemoIfUnitialized()
        {
            if (sessionInitialized) return;

            ChestAnchorDto[] demoChests = new ChestAnchorDto[5];
            int[] sampleAnchors = new int[] { 12, 13, 19, 20, 26 };
            for (int i = 0; i < demoChests.Length; i++)
            {
                int aIdx = sampleAnchors[i];
                Vector2 px = ChronicaCoords.AnchorCoordsPx[aIdx];
                demoChests[i] = new ChestAnchorDto
                {
                    chestId = "chest_" + (i + 1),
                    anchorIndex = aIdx,
                    x = px.x,
                    y = px.y
                };
            }

            InitSessionPayload demo = new InitSessionPayload
            {
                role = "PLAYER",
                pin = "DEMO",
                playerId = "demo_local",
                nickname = "Tester Editor",
                primaryColor = "#3B6EF6",
                secondaryColor = "#BAE6FD",
                quizTitle = "Demo Lokal Mode Eksplorasi 2D",
                totalQuestions = demoChests.Length,
                durationSec = 300,
                chests = demoChests
            };
            InitSession(JsonUtility.ToJson(demo));
        }

        private void SimulateEditorOpenChest(string chestId)
        {
            OnChestQuestion(JsonUtility.ToJson(new ChestQuestionPayload
            {
                ok = true,
                chestId = chestId,
                state = "OPENING_FIRST",
                question = new ChestQuestionDto
                {
                    id = "q_demo_" + chestId,
                    questionText = "Contoh Soal (" + chestId + "): Model warna aditif untuk layar digital disebut?",
                    options = new ChestOptionsDto
                    {
                        A = "CMYK",
                        B = "RGB",
                        C = "Pantone",
                        D = "Grayscale"
                    }
                }
            }));
        }

        private void SimulateEditorCloseChest(string chestId)
        {
            OnChestClosed(JsonUtility.ToJson(new ChestClosedPayload
            {
                ok = true,
                chestId = chestId,
                state = "UNOPENED"
            }));
        }

        private void SimulateEditorAnswerChest(string chestId, string selectedOption)
        {
            bool isCorrect = selectedOption == "B";
            int pts = isCorrect ? 1150 : 0;
            editorDemoScore += pts;
            editorDemoSolved += 1;

            OnChestResult(JsonUtility.ToJson(new ChestResultPayload
            {
                ok = true,
                chestId = chestId,
                state = "ANSWERED",
                selectedOption = selectedOption,
                isCorrect = isCorrect,
                correctOption = "B",
                explanation = "RGB (Red, Green, Blue) adalah model warna aditif berbasis cahaya untuk layar digital.",
                pointsAwarded = pts,
                totalScore = editorDemoScore,
                solvedCount = editorDemoSolved,
                totalQuestions = 5,
                allSolved = editorDemoSolved >= 5
            }));
        }
    }
}
