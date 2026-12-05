using UnityEngine;

namespace Chronica.Exploration
{
    public enum ChestVisualState
    {
        Unopened,
        AnsweredCorrect,
        AnsweredWrong
    }

    public class ChestInteractable : MonoBehaviour
    {
        [Header("Identitas Peti")]
        public string chestId;
        public int anchorIndex;

        [Header("Komponen Visual")]
        public SpriteRenderer chestRenderer;
        public ParticleSystem celebrationParticles;
        public Sprite unopenedSprite;
        public Sprite correctSprite;
        public Sprite wrongSprite;

        public ChestVisualState CurrentState { get; private set; } = ChestVisualState.Unopened;
        private float glowPhase;

        private void Awake()
        {
            glowPhase = Random.Range(0f, Mathf.PI * 2f);
            if (chestRenderer == null)
            {
                chestRenderer = GetComponent<SpriteRenderer>();
            }
            ApplyVisualState(ChestVisualState.Unopened);
        }

        public void Configure(string id, int anchorIdx, Vector3 worldPos)
        {
            chestId = id;
            anchorIndex = anchorIdx;
            worldPos.z = 0f;
            transform.position = worldPos;
            ApplyVisualState(ChestVisualState.Unopened);
            gameObject.SetActive(true);
        }

        public void ApplyVisualState(ChestVisualState nextState)
        {
            ChestVisualState prevState = CurrentState;
            CurrentState = nextState;

            if (chestRenderer == null) return;
            chestRenderer.sortingOrder = 20;

            bool newlyAnswered =
                prevState == ChestVisualState.Unopened &&
                (nextState == ChestVisualState.AnsweredCorrect || nextState == ChestVisualState.AnsweredWrong);

            switch (nextState)
            {
                case ChestVisualState.AnsweredCorrect:
                    if (correctSprite != null) chestRenderer.sprite = correctSprite;
                    chestRenderer.color = Color.white;
                    PlayCelebrationBurst(new Color32(252, 211, 77, 255));
                    break;
                case ChestVisualState.AnsweredWrong:
                    if (wrongSprite != null) chestRenderer.sprite = wrongSprite;
                    chestRenderer.color = Color.white;
                    PlayCelebrationBurst(new Color32(242, 125, 137, 255));
                    break;
                default:
                    if (unopenedSprite != null) chestRenderer.sprite = unopenedSprite;
                    chestRenderer.color = Color.white;
                    break;
            }

            void PlayCelebrationBurst(Color burstColor)
            {
                if (!newlyAnswered || celebrationParticles == null) return;
                ParticleSystem.MainModule main = celebrationParticles.main;
                main.startColor = burstColor;
                celebrationParticles.Play();
            }
        }

        private void Update()
        {
            if (CurrentState == ChestVisualState.Unopened && chestRenderer != null)
            {
                // Efek kilau lembut agar peti belum dibuka mudah terlihat di peta
                float pulse = 0.88f + 0.12f * Mathf.Sin(Time.time * 3.5f + glowPhase);
                chestRenderer.color = new Color(1f, pulse, pulse, 1f);
            }
        }
    }
}
