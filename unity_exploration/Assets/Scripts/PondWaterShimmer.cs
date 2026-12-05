using UnityEngine;

namespace Chronica.Exploration
{
    // Animasi riak & kilau lembut permukaan air kolam Danau Senja
    public class PondWaterShimmer : MonoBehaviour
    {
        public SpriteRenderer shimmerRenderer;
        public float driftRange = 0.45f;
        public float speed = 1.1f;

        private Vector3 anchorPos;
        private float phase;

        private void Awake()
        {
            if (shimmerRenderer == null) shimmerRenderer = GetComponent<SpriteRenderer>();
            anchorPos = transform.localPosition;
            phase = Random.Range(0f, Mathf.PI * 2f);
        }

        private void Update()
        {
            float t = Time.time * speed + phase;
            Vector3 next = anchorPos;
            next.x += Mathf.Sin(t) * driftRange;
            next.z = 0f;
            transform.localPosition = next;

            if (shimmerRenderer != null)
            {
                Color c = shimmerRenderer.color;
                c.a = 0.25f + 0.45f * (0.5f + 0.5f * Mathf.Cos(t * 1.4f));
                shimmerRenderer.color = c;
            }
        }
    }
}
