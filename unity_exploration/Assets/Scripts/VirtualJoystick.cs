using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace Chronica.Exploration
{
    public class VirtualJoystick : MonoBehaviour, IPointerDownHandler, IDragHandler, IPointerUpHandler
    {
        public RectTransform background;
        public RectTransform handle;
        public float handleRange = 46f;
        public float deadZone = 0.06f;
        public float hitAreaExpand = 28f;

        public Vector2 InputVector { get; private set; }

        private int activePointerId = int.MinValue;

        private void Awake()
        {
            if (background == null)
            {
                background = GetComponent<RectTransform>();
            }

            if (background != null)
            {
                Graphic bgGraphic = background.GetComponent<Graphic>();
                if (bgGraphic != null)
                {
                    bgGraphic.raycastTarget = true;
                    if (bgGraphic.raycastPadding == Vector4.zero && hitAreaExpand > 0f)
                    {
                        bgGraphic.raycastPadding = new Vector4(-hitAreaExpand, -hitAreaExpand, -hitAreaExpand, -hitAreaExpand);
                    }
                }
            }

            if (handle != null)
            {
                Graphic handleGraphic = handle.GetComponent<Graphic>();
                if (handleGraphic != null)
                {
                    handleGraphic.raycastTarget = false;
                }
            }
        }

        private void OnDisable()
        {
            ResetJoystick();
        }

        public void OnPointerDown(PointerEventData eventData)
        {
            if (activePointerId != int.MinValue && activePointerId != eventData.pointerId) return;
            activePointerId = eventData.pointerId;
            UpdateJoystick(eventData);
        }

        public void OnDrag(PointerEventData eventData)
        {
            if (eventData.pointerId != activePointerId) return;
            UpdateJoystick(eventData);
        }

        public void OnPointerUp(PointerEventData eventData)
        {
            if (eventData.pointerId != activePointerId) return;
            ResetJoystick();
        }

        private void UpdateJoystick(PointerEventData eventData)
        {
            if (background == null || handle == null) return;

            Vector2 localPoint;
            if (RectTransformUtility.ScreenPointToLocalPointInRectangle(
                background,
                eventData.position,
                eventData.pressEventCamera,
                out localPoint))
            {
                Vector2 centeredPoint = localPoint - background.rect.center;
                float radius = Mathf.Max(24f, Mathf.Min(background.rect.width, background.rect.height) * 0.5f);
                Vector2 normalized = centeredPoint / radius;
                float magnitude = normalized.magnitude;

                if (magnitude < deadZone)
                {
                    InputVector = Vector2.zero;
                    handle.anchoredPosition = Vector2.zero;
                    return;
                }

                float clampedMag = Mathf.Clamp01((magnitude - deadZone) / Mathf.Max(0.001f, 1f - deadZone));
                InputVector = (normalized / magnitude) * clampedMag;

                float maxTravel = handleRange > 0f
                    ? handleRange
                    : Mathf.Max(24f, radius - Mathf.Max(handle.rect.width, handle.rect.height) * 0.5f);
                handle.anchoredPosition = InputVector * maxTravel;
            }
        }

        private void ResetJoystick()
        {
            activePointerId = int.MinValue;
            InputVector = Vector2.zero;
            if (handle != null)
            {
                handle.anchoredPosition = Vector2.zero;
            }
        }
    }
}
