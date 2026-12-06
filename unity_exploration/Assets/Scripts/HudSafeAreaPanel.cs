using UnityEngine;

namespace Chronica.Exploration
{
    /// <summary>
    /// Menyesuaikan anchor panel HUD agar selalu berada di dalam Screen.safeArea
    /// (melindungi kontrol dari notch, punch-hole, dan sudut layar melengkung).
    /// </summary>
    [RequireComponent(typeof(RectTransform))]
    public class HudSafeAreaPanel : MonoBehaviour
    {
        private RectTransform panelRect;
        private Rect lastSafeArea = Rect.zero;
        private Vector2Int lastScreenSize = Vector2Int.zero;
        private ScreenOrientation lastOrientation = ScreenOrientation.AutoRotation;

        private void Awake()
        {
            panelRect = GetComponent<RectTransform>();
            ApplySafeArea(true);
        }

        private void OnEnable()
        {
            ApplySafeArea(true);
        }

        private void Update()
        {
            ApplySafeArea(false);
        }

        private void ApplySafeArea(bool force)
        {
            if (panelRect == null)
            {
                panelRect = GetComponent<RectTransform>();
                if (panelRect == null) return;
            }

            Rect safeArea = Screen.safeArea;
            Vector2Int screenSize = new Vector2Int(Screen.width, Screen.height);
            ScreenOrientation orientation = Screen.orientation;

            if (!force &&
                safeArea == lastSafeArea &&
                screenSize == lastScreenSize &&
                orientation == lastOrientation)
            {
                return;
            }

            lastSafeArea = safeArea;
            lastScreenSize = screenSize;
            lastOrientation = orientation;

            if (screenSize.x <= 0 || screenSize.y <= 0)
            {
                panelRect.anchorMin = Vector2.zero;
                panelRect.anchorMax = Vector2.one;
                panelRect.offsetMin = Vector2.zero;
                panelRect.offsetMax = Vector2.zero;
                return;
            }

            Vector2 anchorMin = new Vector2(
                Mathf.Clamp01(safeArea.x / screenSize.x),
                Mathf.Clamp01(safeArea.y / screenSize.y)
            );
            Vector2 anchorMax = new Vector2(
                Mathf.Clamp01((safeArea.x + safeArea.width) / screenSize.x),
                Mathf.Clamp01((safeArea.y + safeArea.height) / screenSize.y)
            );

            if (anchorMax.x <= anchorMin.x || anchorMax.y <= anchorMin.y)
            {
                anchorMin = Vector2.zero;
                anchorMax = Vector2.one;
            }

            panelRect.anchorMin = anchorMin;
            panelRect.anchorMax = anchorMax;
            panelRect.offsetMin = Vector2.zero;
            panelRect.offsetMax = Vector2.zero;
        }
    }
}
