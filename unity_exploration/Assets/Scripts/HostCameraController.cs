using UnityEngine;
using UnityEngine.EventSystems;

namespace Chronica.Exploration
{
    public class HostCameraController : MonoBehaviour
    {
        public Camera targetCamera;
        public Transform localPlayerTransform;
        public RemotePlayerManager remotePlayerManager;

        [Header("Avatar Guru Pengawas (Host Mode)")]
        public Transform teacherAvatarTransform;
        public DualColorPaletteSwapper teacherPaletteSwapper;
        public float teacherMoveSpeed = 7.5f;

        [Header("Pengaturan Kamera")]
        public float minOrthoSize = 4.5f;
        public float maxOrthoSize = 18f;
        public float playerOrthoSize = 8.5f;
        public float hostDefaultOrthoSize = 11.5f;
        public float smoothTime = 0.14f;

        public bool IsHostMode { get; private set; }
        private string followPlayerId;
        private Vector3 smoothVelocity;
        private bool isDragging;
        private bool dragMoved;
        private Vector3 dragStartScreenPos;
        private Vector3 dragOriginWorld;
        private const float DragThresholdPx = 8f;
        private bool isFreePanned;
        private Vector2 externalInput;
        private string lastTeacherDir = "down";

        private void Awake()
        {
            if (targetCamera == null)
            {
                targetCamera = GetComponent<Camera>();
                if (targetCamera == null) targetCamera = Camera.main;
            }
        }

        public void ConfigureMode(bool hostMode)
        {
            IsHostMode = hostMode;
            followPlayerId = null;
            isDragging = false;
            dragMoved = false;
            isFreePanned = false;
            externalInput = Vector2.zero;
            lastTeacherDir = "down";

            if (targetCamera != null)
            {
                targetCamera.orthographic = true;
                float safeMax = GetSafeMaxOrthoSize();
                targetCamera.orthographicSize = Mathf.Clamp(hostMode ? hostDefaultOrthoSize : playerOrthoSize, minOrthoSize, safeMax);
            }

            if (teacherAvatarTransform != null)
            {
                teacherAvatarTransform.gameObject.SetActive(hostMode);
                if (hostMode)
                {
                    teacherAvatarTransform.position = new Vector3(
                        ChronicaCoords.WorldWidthUnits * 0.5f,
                        ChronicaCoords.WorldHeightUnits * 0.5f,
                        0f
                    );
                    if (teacherPaletteSwapper != null)
                    {
                        teacherPaletteSwapper.SetPaletteColors("#FCD34D", "#1E1B2E");
                        teacherPaletteSwapper.SetMovementState("down", false);
                    }
                }
            }

            if (hostMode)
            {
                Vector3 center = new Vector3(
                    ChronicaCoords.WorldWidthUnits * 0.5f,
                    ChronicaCoords.WorldHeightUnits * 0.5f,
                    -10f
                );
                transform.position = center;
            }
        }

        // Dipanggil via SendMessage dari parent window bila fokus keyboard masih berada di luar iframe WebGL
        public void SetExternalHostInput(string json)
        {
            if (string.IsNullOrEmpty(json))
            {
                externalInput = Vector2.zero;
                return;
            }
            ExternalHostInputDto dto = JsonUtility.FromJson<ExternalHostInputDto>(json);
            if (dto != null)
            {
                externalInput = new Vector2(
                    Mathf.Clamp(dto.x, -1f, 1f),
                    Mathf.Clamp(dto.y, -1f, 1f)
                );
            }
        }

        // Dipanggil via unityInstance.SendMessage("HostCamera", "FollowPlayer", playerId)
        public void FollowPlayer(string playerId)
        {
            if (!IsHostMode) return;
            followPlayerId = string.IsNullOrEmpty(playerId) ? null : playerId.Trim();
            isFreePanned = false;
        }

        // Dipanggil via unityInstance.SendMessage("HostCamera", "ClearFollow", "")
        public void ClearFollow()
        {
            followPlayerId = null;
        }

        private void CancelSpectateFromUserAction()
        {
            if (string.IsNullOrEmpty(followPlayerId)) return;
            followPlayerId = null;
            if (ExplorationBridge.Instance != null)
            {
                ExplorationBridge.Instance.NotifySpectateCleared();
            }
        }

        private static bool IsPointerOverUiElement()
        {
            return EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
        }

        private void LateUpdate()
        {
            if (targetCamera == null) return;

            if (!IsHostMode)
            {
                if (localPlayerTransform != null && localPlayerTransform.gameObject.activeInHierarchy)
                {
                    Vector3 desired = new Vector3(
                        localPlayerTransform.position.x,
                        localPlayerTransform.position.y,
                        -10f
                    );
                    transform.position = ClampCameraToWorld(
                        Vector3.SmoothDamp(transform.position, desired, ref smoothVelocity, smoothTime)
                    );
                }
                return;
            }

            // 1. Zoom kamera dengan Scroll Wheel
            float scroll = Input.GetAxis("Mouse ScrollWheel");
            if (Mathf.Abs(scroll) > 0.001f)
            {
                float safeMax = GetSafeMaxOrthoSize();
                targetCamera.orthographicSize = Mathf.Clamp(
                    targetCamera.orthographicSize - scroll * 4.5f,
                    minOrthoSize,
                    safeMax
                );
                transform.position = ClampCameraToWorld(transform.position);
            }

            // 2. Geser Peta Bebas via Mouse Click-Drag (> 8px threshold) -> tidak batal pada klik tunggal
            if (Input.GetMouseButtonDown(0) && !IsPointerOverUiElement())
            {
                isDragging = true;
                dragMoved = false;
                dragStartScreenPos = Input.mousePosition;
                dragOriginWorld = targetCamera.ScreenToWorldPoint(Input.mousePosition);
                dragOriginWorld.z = 0f;
            }
            if (isDragging && Input.GetMouseButton(0))
            {
                if (!dragMoved)
                {
                    if (Vector2.Distance(Input.mousePosition, dragStartScreenPos) > DragThresholdPx)
                    {
                        dragMoved = true;
                        isFreePanned = true;
                        CancelSpectateFromUserAction();
                        dragOriginWorld = targetCamera.ScreenToWorldPoint(Input.mousePosition);
                        dragOriginWorld.z = 0f;
                    }
                }
                if (dragMoved)
                {
                    Vector3 currentWorld = targetCamera.ScreenToWorldPoint(Input.mousePosition);
                    currentWorld.z = 0f;
                    Vector3 delta = dragOriginWorld - currentWorld;
                    if (delta.sqrMagnitude > 0.0001f)
                    {
                        transform.position = ClampCameraToWorld(transform.position + delta);
                    }
                }
            }
            if (Input.GetMouseButtonUp(0))
            {
                isDragging = false;
                dragMoved = false;
            }

            // 3. Avatar Guru Pengawas berjalan dengan WASD / Arrow Keys -> kamera ikut & batal Spectate
            float hx = Input.GetAxisRaw("Horizontal");
            float hy = Input.GetAxisRaw("Vertical");
            if (Mathf.Abs(hx) < 0.05f && Mathf.Abs(hy) < 0.05f && externalInput.sqrMagnitude > 0.01f)
            {
                hx = externalInput.x;
                hy = externalInput.y;
            }

            Vector2 moveInput = new Vector2(hx, hy);
            if (moveInput.sqrMagnitude > 0.01f && teacherAvatarTransform != null)
            {
                moveInput.Normalize();
                CancelSpectateFromUserAction();
                isFreePanned = false;

                MoveTeacherAvatarSafely(moveInput * (teacherMoveSpeed * Time.deltaTime));

                if (Mathf.Abs(moveInput.x) >= Mathf.Abs(moveInput.y))
                {
                    lastTeacherDir = moveInput.x >= 0f ? "right" : "left";
                }
                else
                {
                    lastTeacherDir = moveInput.y >= 0f ? "up" : "down";
                }

                if (teacherPaletteSwapper != null)
                {
                    teacherPaletteSwapper.SetMovementState(lastTeacherDir, true);
                }

                Vector3 teacherDesired = new Vector3(
                    teacherAvatarTransform.position.x,
                    teacherAvatarTransform.position.y,
                    -10f
                );
                transform.position = ClampCameraToWorld(
                    Vector3.SmoothDamp(transform.position, teacherDesired, ref smoothVelocity, smoothTime)
                );
                return;
            }
            else if (teacherPaletteSwapper != null)
            {
                teacherPaletteSwapper.SetMovementState(lastTeacherDir, false);
            }

            // 4. Mode Spectate mengikuti siswa / bot terpilih
            if (!string.IsNullOrEmpty(followPlayerId) && remotePlayerManager != null)
            {
                Transform target = remotePlayerManager.GetPlayerTransform(followPlayerId);
                if (target != null)
                {
                    Vector3 desired = new Vector3(target.position.x, target.position.y, -10f);
                    transform.position = ClampCameraToWorld(
                        Vector3.SmoothDamp(transform.position, desired, ref smoothVelocity, smoothTime)
                    );
                    return;
                }
            }

            // 5. Jika tidak sedang drag bebas maupun spectate, kamera mengikuti posisi Avatar Guru
            if (!isFreePanned && !isDragging && !dragMoved && teacherAvatarTransform != null)
            {
                Vector3 desired = new Vector3(
                    teacherAvatarTransform.position.x,
                    teacherAvatarTransform.position.y,
                    -10f
                );
                transform.position = ClampCameraToWorld(
                    Vector3.SmoothDamp(transform.position, desired, ref smoothVelocity, smoothTime)
                );
            }
        }

        private void MoveTeacherAvatarSafely(Vector2 delta)
        {
            Vector3 cur = teacherAvatarTransform.position;
            Vector3 candidateX = new Vector3(
                Mathf.Clamp(cur.x + delta.x, 1.2f, ChronicaCoords.WorldWidthUnits - 1.2f),
                cur.y,
                0f
            );
            if (IsWalkableSpot(candidateX))
            {
                cur = candidateX;
            }

            Vector3 candidateY = new Vector3(
                cur.x,
                Mathf.Clamp(cur.y + delta.y, 1.2f, ChronicaCoords.WorldHeightUnits - 1.2f),
                0f
            );
            if (IsWalkableSpot(candidateY))
            {
                cur = candidateY;
            }

            teacherAvatarTransform.position = cur;
        }

        private bool IsWalkableSpot(Vector2 worldPos)
        {
            Collider2D[] hits = Physics2D.OverlapCircleAll(worldPos, 0.24f);
            for (int i = 0; i < hits.Length; i++)
            {
                Collider2D hit = hits[i];
                if (hit == null || hit.isTrigger) continue;
                if (teacherAvatarTransform != null && hit.transform.IsChildOf(teacherAvatarTransform)) continue;
                return false;
            }
            return true;
        }

        private float GetSafeMaxOrthoSize()
        {
            if (targetCamera == null) return maxOrthoSize;
            float aspect = Mathf.Max(0.5f, targetCamera.aspect);
            float maxByHeight = (ChronicaCoords.OuterMaxY - ChronicaCoords.OuterMinY) * 0.495f;
            float maxByWidth = ((ChronicaCoords.OuterMaxX - ChronicaCoords.OuterMinX) * 0.495f) / aspect;
            return Mathf.Max(minOrthoSize, Mathf.Min(maxOrthoSize, Mathf.Min(maxByHeight, maxByWidth)));
        }

        private Vector3 ClampCameraToWorld(Vector3 pos)
        {
            float halfH = targetCamera != null ? targetCamera.orthographicSize : hostDefaultOrthoSize;
            float aspect = targetCamera != null ? Mathf.Max(0.5f, targetCamera.aspect) : 1.7778f;
            float halfW = halfH * aspect;

            float minX = ChronicaCoords.OuterMinX + halfW;
            float maxX = ChronicaCoords.OuterMaxX - halfW;
            float minY = ChronicaCoords.OuterMinY + halfH;
            float maxY = ChronicaCoords.OuterMaxY - halfH;

            pos.x = (minX <= maxX)
                ? Mathf.Clamp(pos.x, minX, maxX)
                : (ChronicaCoords.OuterMinX + ChronicaCoords.OuterMaxX) * 0.5f;
            pos.y = (minY <= maxY)
                ? Mathf.Clamp(pos.y, minY, maxY)
                : (ChronicaCoords.OuterMinY + ChronicaCoords.OuterMaxY) * 0.5f;
            pos.z = -10f;
            return pos;
        }
    }
}
