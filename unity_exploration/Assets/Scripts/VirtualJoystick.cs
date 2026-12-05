using UnityEngine;
using UnityEngine.EventSystems;

namespace Chronica.Exploration
{
    public class VirtualJoystick : MonoBehaviour, IPointerDownHandler, IDragHandler, IPointerUpHandler
    {
        public RectTransform background;
        public RectTransform handle;
        public float handleRange = 46f;

        public Vector2 InputVector { get; private set; }

        public void OnPointerDown(PointerEventData eventData)
        {
            OnDrag(eventData);
        }

        public void OnDrag(PointerEventData eventData)
        {
            if (background == null || handle == null) return;

            Vector2 localPoint;
            if (RectTransformUtility.ScreenPointToLocalPointInRectangle(
                background,
                eventData.position,
                eventData.pressEventCamera,
                out localPoint))
            {
                float radius = Mathf.Max(24f, background.sizeDelta.x * 0.5f);
                Vector2 normalized = localPoint / radius;
                if (normalized.magnitude > 1f)
                {
                    normalized = normalized.normalized;
                }

                InputVector = normalized;
                handle.anchoredPosition = normalized * handleRange;
            }
        }

        public void OnPointerUp(PointerEventData eventData)
        {
            InputVector = Vector2.zero;
            if (handle != null)
            {
                handle.anchoredPosition = Vector2.zero;
            }
        }
    }
}
