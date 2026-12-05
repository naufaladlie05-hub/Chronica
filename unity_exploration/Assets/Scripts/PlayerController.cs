using UnityEngine;
using UnityEngine.UI;

namespace Chronica.Exploration
{
    [RequireComponent(typeof(Rigidbody2D))]
    public class PlayerController : MonoBehaviour
    {
        [Header("Gerak & Interaksi")]
        public float moveSpeed = 6.5f;
        public float interactRadius = 1.65f;
        public float moveSyncIntervalSec = 0.075f; // ~13.3 Hz

        [Header("Referensi")]
        public DualColorPaletteSwapper paletteSwapper;
        public VirtualJoystick virtualJoystick;
        public ChestManager chestManager;
        public Button interactButton;
        public Text interactButtonText;

        public bool IsControlEnabled { get; private set; }

        private Rigidbody2D rb;
        private Vector2 moveInput;
        private string currentDir = "down";
        private float nextSyncTime;
        private float nextStepSoundTime;
        private bool wasMovingLastFrame;
        private ChestInteractable nearestChest;

        private void Awake()
        {
            rb = GetComponent<Rigidbody2D>();
            rb.gravityScale = 0f;
            rb.freezeRotation = true;

            if (paletteSwapper == null)
            {
                paletteSwapper = GetComponent<DualColorPaletteSwapper>();
            }
            if (interactButton != null)
            {
                interactButton.onClick.AddListener(TryInteractNearestChest);
                interactButton.interactable = false;
            }
        }

        public void SetPlayerActive(bool visible, string primaryHex, string secondaryHex, bool allowControl = true)
        {
            IsControlEnabled = visible && allowControl;
            gameObject.SetActive(visible);
            if (!IsControlEnabled)
            {
                moveInput = Vector2.zero;
                if (rb != null) rb.velocity = Vector2.zero;
            }
            if (visible && paletteSwapper != null)
            {
                paletteSwapper.SetPaletteColors(primaryHex, secondaryHex);
                paletteSwapper.SetMovementState("down", false);
            }
        }

        private void Update()
        {
            if (!IsControlEnabled) return;

            if (chestManager != null && chestManager.IsModalOpen)
            {
                moveInput = Vector2.zero;
                UpdateAnimationAndSync(false);
                SetInteractUi(null);
                return;
            }

            float kx = Input.GetAxisRaw("Horizontal");
            float ky = Input.GetAxisRaw("Vertical");
            Vector2 keyboardVec = new Vector2(kx, ky);
            Vector2 joyVec = virtualJoystick != null ? virtualJoystick.InputVector : Vector2.zero;

            Vector2 combined = joyVec.sqrMagnitude > 0.04f ? joyVec : keyboardVec;
            if (combined.sqrMagnitude > 1f) combined.Normalize();

            moveInput = combined;
            bool isMoving = moveInput.sqrMagnitude > 0.02f;

            if (isMoving)
            {
                if (Mathf.Abs(moveInput.x) >= Mathf.Abs(moveInput.y))
                {
                    currentDir = moveInput.x >= 0f ? "right" : "left";
                }
                else
                {
                    currentDir = moveInput.y >= 0f ? "up" : "down";
                }

                if (Time.time >= nextStepSoundTime)
                {
                    nextStepSoundTime = Time.time + 0.34f;
                    if (AudioManager.Instance != null) AudioManager.Instance.PlayFootstep();
                }
            }

            UpdateAnimationAndSync(isMoving);
            ScanNearestChest();

            if (nearestChest != null && (Input.GetKeyDown(KeyCode.E) || Input.GetKeyDown(KeyCode.Space)))
            {
                TryInteractNearestChest();
            }
        }

        private void FixedUpdate()
        {
            if (!IsControlEnabled)
            {
                rb.velocity = Vector2.zero;
                return;
            }

            rb.velocity = moveInput * moveSpeed;

            Vector2 clamped = rb.position;
            clamped.x = Mathf.Clamp(clamped.x, 1.2f, ChronicaCoords.WorldWidthUnits - 1.2f);
            clamped.y = Mathf.Clamp(clamped.y, 1.2f, ChronicaCoords.WorldHeightUnits - 1.2f);
            rb.position = clamped;
        }

        private void UpdateAnimationAndSync(bool isMoving)
        {
            if (paletteSwapper != null)
            {
                paletteSwapper.SetMovementState(currentDir, isMoving);
            }

            if (isMoving || wasMovingLastFrame)
            {
                if (Time.time >= nextSyncTime || (!isMoving && wasMovingLastFrame))
                {
                    nextSyncTime = Time.time + moveSyncIntervalSec;
                    Vector2 serverPos = ChronicaCoords.UnityToServer(transform.position);
                    ExplorationBridge.Instance.SendPlayerMove(
                        serverPos.x,
                        serverPos.y,
                        currentDir,
                        isMoving ? "walk" : "idle"
                    );
                }
            }
            wasMovingLastFrame = isMoving;
        }

        private void ScanNearestChest()
        {
            Collider2D[] hits = Physics2D.OverlapCircleAll(transform.position, interactRadius);
            ChestInteractable best = null;
            float bestDist = float.MaxValue;

            foreach (Collider2D hit in hits)
            {
                ChestInteractable chest = hit.GetComponent<ChestInteractable>();
                if (chest == null) continue;
                if (chest.CurrentState == ChestVisualState.AnsweredCorrect ||
                    chest.CurrentState == ChestVisualState.AnsweredWrong)
                {
                    continue;
                }

                float d = Vector2.Distance(transform.position, chest.transform.position);
                if (d < bestDist)
                {
                    bestDist = d;
                    best = chest;
                }
            }

            nearestChest = best;
            SetInteractUi(nearestChest);
        }

        private void SetInteractUi(ChestInteractable chest)
        {
            if (interactButton == null) return;
            bool canOpen = chest != null;
            interactButton.interactable = canOpen;
            if (interactButtonText != null)
            {
                interactButtonText.text = canOpen ? "Buka Peti [E]" : "Dekati Peti";
            }
        }

        public void TryInteractNearestChest()
        {
            if (!IsControlEnabled || nearestChest == null) return;
            if (chestManager != null && chestManager.IsModalOpen) return;
            ExplorationBridge.Instance.RequestOpenChest(nearestChest.chestId);
        }
    }
}
