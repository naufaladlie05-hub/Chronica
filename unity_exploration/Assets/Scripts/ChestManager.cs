using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace Chronica.Exploration
{
    public class ChestManager : MonoBehaviour
    {
        [Header("35 Titik Jangkar & Prefab Peti")]
        public Transform[] anchorPoints = new Transform[35];
        public ChestInteractable chestPrefab;
        public Transform spawnedChestsParent;

        [Header("HUD Utama")]
        public Text quizTitleText;
        public Text timerText;
        public Text scoreText;
        public Text progressText;
        public Text toastText;
        public Button muteButton;
        public Text muteButtonText;
        public Button hostMuteButton;
        public Text hostMuteButtonText;
        public Button exitButton;

        [Header("Modal Soal PG A-D")]
        public GameObject quizModalPanel;
        public Text modalBadgeText;
        public Text questionBodyText;
        public Button[] optionButtons = new Button[4];
        public Text[] optionTexts = new Text[4];
        public Button closePeekButton;

        [Header("Panel Umpan Balik Jawaban")]
        public GameObject feedbackPanel;
        public Text feedbackStatusText;
        public Text feedbackPointsText;
        public Text feedbackExplanationText;
        public Button feedbackContinueButton;

        [Header("Panel Selesai Sesi")]
        public GameObject sessionEndPanel;
        public Text sessionEndTitleText;
        public Text sessionEndSummaryText;
        public Button sessionEndExitButton;

        public bool IsModalOpen => quizModalPanel != null && quizModalPanel.activeSelf;

        private readonly Dictionary<string, ChestInteractable> activeChests = new Dictionary<string, ChestInteractable>();
        private string activeChestId;
        private double globalEndsAtMs;
        private float fallbackRemainingSec;
        private bool timerRunning;
        private bool unlimitedTime;
        private int totalQuestions;
        private int solvedCount;
        private int totalScore;
        private float toastHideAt;

        private void Awake()
        {
            if (quizModalPanel != null) quizModalPanel.SetActive(false);
            if (feedbackPanel != null) feedbackPanel.SetActive(false);
            if (sessionEndPanel != null) sessionEndPanel.SetActive(false);

            string[] letters = new string[] { "A", "B", "C", "D" };
            for (int i = 0; i < optionButtons.Length && i < 4; i++)
            {
                string optLetter = letters[i];
                if (optionButtons[i] != null)
                {
                    optionButtons[i].onClick.AddListener(() => OnSelectOption(optLetter));
                }
            }

            if (closePeekButton != null)
            {
                closePeekButton.onClick.AddListener(OnClickClosePeek);
            }
            if (feedbackContinueButton != null)
            {
                feedbackContinueButton.onClick.AddListener(CloseModalAfterFeedback);
            }
            if (muteButton != null)
            {
                muteButton.onClick.AddListener(OnClickMute);
            }
            if (hostMuteButton != null)
            {
                hostMuteButton.onClick.AddListener(OnClickMute);
            }
            if (exitButton != null)
            {
                exitButton.onClick.AddListener(OnClickExit);
            }
            if (sessionEndExitButton != null)
            {
                sessionEndExitButton.onClick.AddListener(OnClickExit);
            }
        }

        public void InitializeChests(InitSessionPayload payload)
        {
            ClearSpawnedChests();
            if (payload == null) return;

            totalQuestions = payload.totalQuestions > 0
                ? payload.totalQuestions
                : (payload.chests != null ? payload.chests.Length : 0);
            solvedCount = 0;
            totalScore = 0;

            if (quizTitleText != null)
            {
                quizTitleText.text = string.IsNullOrEmpty(payload.quizTitle)
                    ? "Mode Eksplorasi 2D"
                    : payload.quizTitle;
            }

            if (payload.endsAt > 0)
            {
                unlimitedTime = false;
                globalEndsAtMs = payload.endsAt;
                fallbackRemainingSec = payload.durationSec > 0 ? payload.durationSec : 600f;
                timerRunning = !payload.waitingLobby;
            }
            else if (payload.durationSec > 0)
            {
                unlimitedTime = false;
                globalEndsAtMs = 0;
                fallbackRemainingSec = payload.durationSec;
                timerRunning = !payload.waitingLobby;
            }
            else
            {
                unlimitedTime = true;
                globalEndsAtMs = 0;
                fallbackRemainingSec = 0f;
                timerRunning = false;
                if (timerText != null) timerText.text = "∞";
            }

            if (payload.chests != null && chestPrefab != null)
            {
                Transform parent = spawnedChestsParent != null ? spawnedChestsParent : transform;
                foreach (ChestAnchorDto dto in payload.chests)
                {
                    if (dto == null || string.IsNullOrEmpty(dto.chestId)) continue;

                    Vector3 worldPos;
                    if (dto.anchorIndex >= 0 && dto.anchorIndex < anchorPoints.Length && anchorPoints[dto.anchorIndex] != null)
                    {
                        worldPos = anchorPoints[dto.anchorIndex].position;
                    }
                    else
                    {
                        worldPos = ChronicaCoords.ServerToUnity(dto.x, dto.y, 0f);
                    }

                    ChestInteractable chest = Instantiate(chestPrefab, worldPos, Quaternion.identity, parent);
                    chest.name = "Chest_" + dto.chestId + "_A" + dto.anchorIndex;
                    chest.Configure(dto.chestId, dto.anchorIndex, worldPos);
                    activeChests[dto.chestId] = chest;
                }
            }

            UpdateHudLabels();

            if (payload.waitingLobby)
            {
                ShowToast("Menunggu guru memulai sesi eksplorasi...", 6f);
            }
        }

        public void SyncServerEndTime(double endsAtMs)
        {
            if (endsAtMs > 0)
            {
                globalEndsAtMs = endsAtMs;
            }
        }

        public void ShowQuestionModal(ChestQuestionPayload payload)
        {
            if (payload == null) return;
            if (!payload.ok)
            {
                ShowToast(string.IsNullOrEmpty(payload.message) ? "Peti tidak dapat dibuka." : payload.message, 3f);
                return;
            }

            activeChestId = payload.chestId;
            if (AudioManager.Instance != null) AudioManager.Instance.PlayChestOpen();

            if (quizModalPanel != null) quizModalPanel.SetActive(true);
            if (feedbackPanel != null) feedbackPanel.SetActive(false);

            if (modalBadgeText != null)
            {
                modalBadgeText.text = "SOAL PETI • PILIHAN GANDA (1x JAWAB)";
            }

            if (questionBodyText != null && payload.question != null)
            {
                questionBodyText.text = payload.question.questionText;
            }

            if (payload.question != null && payload.question.options != null)
            {
                string[] optVals = new string[]
                {
                    "A. " + payload.question.options.A,
                    "B. " + payload.question.options.B,
                    "C. " + payload.question.options.C,
                    "D. " + payload.question.options.D
                };
                for (int i = 0; i < optionTexts.Length && i < 4; i++)
                {
                    if (optionTexts[i] != null) optionTexts[i].text = optVals[i];
                    if (optionButtons[i] != null) optionButtons[i].interactable = true;
                }
            }

            if (closePeekButton != null) closePeekButton.gameObject.SetActive(true);
        }

        public void HandleChestClosed(ChestClosedPayload payload)
        {
            if (quizModalPanel != null) quizModalPanel.SetActive(false);
            activeChestId = null;
        }

        public void HandleChestResult(ChestResultPayload payload)
        {
            if (payload == null) return;
            if (!payload.ok)
            {
                ShowToast(string.IsNullOrEmpty(payload.message) ? "Gagal mengirim jawaban." : payload.message, 3f);
                return;
            }

            totalScore = payload.totalScore;
            solvedCount = payload.solvedCount;
            if (payload.totalQuestions > 0) totalQuestions = payload.totalQuestions;
            UpdateHudLabels();

            if (!string.IsNullOrEmpty(payload.chestId) &&
                activeChests.TryGetValue(payload.chestId, out ChestInteractable chest))
            {
                chest.ApplyVisualState(payload.isCorrect
                    ? ChestVisualState.AnsweredCorrect
                    : ChestVisualState.AnsweredWrong);
            }

            if (AudioManager.Instance != null)
            {
                if (payload.isCorrect) AudioManager.Instance.PlayCorrect();
                else AudioManager.Instance.PlayWrong();
            }

            if (closePeekButton != null) closePeekButton.gameObject.SetActive(false);
            for (int i = 0; i < optionButtons.Length; i++)
            {
                if (optionButtons[i] != null) optionButtons[i].interactable = false;
            }

            if (feedbackPanel != null) feedbackPanel.SetActive(true);

            if (feedbackStatusText != null)
            {
                feedbackStatusText.text = payload.isCorrect
                    ? "JAWABAN BENAR!"
                    : "JAWABAN KURANG TEPAT (Kunci: " + payload.correctOption + ")";
                feedbackStatusText.color = payload.isCorrect
                    ? new Color32(30, 95, 41, 255)
                    : new Color32(255, 71, 74, 255);
            }

            if (feedbackPointsText != null)
            {
                feedbackPointsText.text = payload.isCorrect
                    ? "+" + payload.pointsAwarded + " Poin"
                    : "+0 Poin";
            }

            if (feedbackExplanationText != null)
            {
                feedbackExplanationText.text = string.IsNullOrEmpty(payload.explanation)
                    ? "Kunci jawaban yang benar adalah opsi " + payload.correctOption + "."
                    : payload.explanation;
            }
        }

        public void HandleHostChestUpdate(HostChestUpdatePayload payload)
        {
            if (payload == null || string.IsNullOrEmpty(payload.chestId)) return;
            if (!activeChests.TryGetValue(payload.chestId, out ChestInteractable chest) || chest == null)
            {
                return;
            }

            if (payload.state == "ANSWERED")
            {
                chest.ApplyVisualState(payload.isCorrect
                    ? ChestVisualState.AnsweredCorrect
                    : ChestVisualState.AnsweredWrong);
            }
        }

        public void HandleSessionEnded(SessionEndedPayload payload)
        {
            timerRunning = false;
            if (quizModalPanel != null) quizModalPanel.SetActive(false);
            if (AudioManager.Instance != null) AudioManager.Instance.PlayFinish();

            if (sessionEndPanel != null) sessionEndPanel.SetActive(true);
            if (sessionEndTitleText != null)
            {
                sessionEndTitleText.text = payload != null && payload.endedByHost
                    ? "SESI DITUTUP GURU"
                    : "EKSPLORASI SELESAI!";
            }
            if (sessionEndSummaryText != null)
            {
                sessionEndSummaryText.text =
                    "Skor Akhir: " + totalScore + " Poin\nPeti Terjawab: " + solvedCount + " / " + totalQuestions;
            }
        }

        public void ShowToast(string message, float durationSec = 3f)
        {
            if (toastText == null) return;
            GameObject toastRoot = toastText.transform.parent != null
                ? toastText.transform.parent.gameObject
                : toastText.gameObject;
            bool hasMessage = !string.IsNullOrEmpty(message);
            toastText.text = message ?? "";
            toastText.gameObject.SetActive(hasMessage);
            toastRoot.SetActive(hasMessage);
            toastHideAt = Time.time + durationSec;
        }

        private void Update()
        {
            if (toastText != null)
            {
                GameObject toastRoot = toastText.transform.parent != null
                    ? toastText.transform.parent.gameObject
                    : toastText.gameObject;
                if (toastRoot.activeSelf && Time.time >= toastHideAt)
                {
                    toastText.gameObject.SetActive(false);
                    toastRoot.SetActive(false);
                }
            }

            if (unlimitedTime)
            {
                if (timerText != null) timerText.text = "∞";
                return;
            }

            if (!timerRunning || timerText == null) return;

            float remainingSec;
            if (globalEndsAtMs > 0)
            {
                double nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                remainingSec = Mathf.Max(0f, (float)((globalEndsAtMs - nowMs) / 1000.0));
            }
            else
            {
                fallbackRemainingSec = Mathf.Max(0f, fallbackRemainingSec - Time.deltaTime);
                remainingSec = fallbackRemainingSec;
            }

            int total = Mathf.CeilToInt(remainingSec);
            int mins = total / 60;
            int secs = total % 60;
            timerText.text = string.Format("{0:00}:{1:00}", mins, secs);
        }

        private void UpdateHudLabels()
        {
            if (scoreText != null) scoreText.text = totalScore + " PTS";
            if (progressText != null) progressText.text = solvedCount + "/" + totalQuestions + " PETI";
        }

        private void OnSelectOption(string optionLetter)
        {
            if (string.IsNullOrEmpty(activeChestId)) return;
            for (int i = 0; i < optionButtons.Length; i++)
            {
                if (optionButtons[i] != null) optionButtons[i].interactable = false;
            }
            ExplorationBridge.Instance.RequestAnswerChest(activeChestId, optionLetter);
        }

        private void OnClickClosePeek()
        {
            if (string.IsNullOrEmpty(activeChestId))
            {
                if (quizModalPanel != null) quizModalPanel.SetActive(false);
                return;
            }
            ExplorationBridge.Instance.RequestCloseChest(activeChestId);
        }

        private void CloseModalAfterFeedback()
        {
            if (feedbackPanel != null) feedbackPanel.SetActive(false);
            if (quizModalPanel != null) quizModalPanel.SetActive(false);
            activeChestId = null;

            if (solvedCount >= totalQuestions && totalQuestions > 0)
            {
                ShowToast("Semua peti selesai dijawab! Menunggu hasil akhir...", 4f);
            }
        }

        private void OnClickMute()
        {
            if (AudioManager.Instance == null) return;
            AudioManager.Instance.ToggleMute();
            string label = AudioManager.Instance.IsMuted ? "Audio: OFF" : "Audio: ON";
            if (muteButtonText != null)
            {
                muteButtonText.text = label;
            }
            if (hostMuteButtonText != null)
            {
                hostMuteButtonText.text = AudioManager.Instance.IsMuted ? "BGM: OFF" : "BGM: ON";
            }
        }

        private void OnClickExit()
        {
            ExplorationBridge.Instance.RequestExitExplore();
        }

        private void ClearSpawnedChests()
        {
            foreach (var kv in activeChests)
            {
                if (kv.Value != null) Destroy(kv.Value.gameObject);
            }
            activeChests.Clear();
        }
    }
}
