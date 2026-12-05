using UnityEngine;

namespace Chronica.Exploration
{
    // Efek pendar cahaya hangat halus pada lentera jalan
    public class LanternGlowPulse : MonoBehaviour
    {
        public SpriteRenderer glowRenderer;
        public float pulseSpeed = 2.4f;
        public float minAlpha = 0.24f;
        public float maxAlpha = 0.48f;

        private float phase;
        private Vector3 baseScale;

        private void Awake()
        {
            if (glowRenderer == null) glowRenderer = GetComponent<SpriteRenderer>();
            phase = Random.Range(0f, Mathf.PI * 2f);
            baseScale = transform.localScale;
        }

        private void Update()
        {
            if (glowRenderer == null) return;
            float t = 0.5f + 0.5f * Mathf.Sin(Time.time * pulseSpeed + phase);
            Color c = glowRenderer.color;
            c.a = Mathf.Lerp(minAlpha, maxAlpha, t);
            glowRenderer.color = c;

            float scaleMul = Mathf.Lerp(0.92f, 1.08f, t);
            transform.localScale = baseScale * scaleMul;
        }
    }
}
