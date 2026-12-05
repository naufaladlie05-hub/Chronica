using UnityEngine;

namespace Chronica.Exploration
{
    // Generator audio chiptune prosedural 0% aset berhak cipta untuk BGM & SFX interaktif
    public class AudioManager : MonoBehaviour
    {
        public static AudioManager Instance { get; private set; }

        private AudioSource bgmSource;
        private AudioSource sfxSource;

        private AudioClip bgmClip;
        private AudioClip chestOpenClip;
        private AudioClip correctClip;
        private AudioClip wrongClip;
        private AudioClip finishClip;
        private AudioClip stepClip;

        public bool IsMuted { get; private set; }

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;

            bgmSource = gameObject.AddComponent<AudioSource>();
            bgmSource.loop = true;
            bgmSource.volume = 0.16f;

            sfxSource = gameObject.AddComponent<AudioSource>();
            sfxSource.loop = false;
            sfxSource.volume = 0.45f;

            BuildProceduralClips();

            if (bgmClip != null)
            {
                bgmSource.clip = bgmClip;
                bgmSource.Play();
            }
        }

        public void ToggleMute()
        {
            IsMuted = !IsMuted;
            if (bgmSource != null) bgmSource.mute = IsMuted;
            if (sfxSource != null) sfxSource.mute = IsMuted;
        }

        public void PlayChestOpen()
        {
            if (!IsMuted && sfxSource != null && chestOpenClip != null)
            {
                sfxSource.PlayOneShot(chestOpenClip, 0.55f);
            }
        }

        public void PlayCorrect()
        {
            if (!IsMuted && sfxSource != null && correctClip != null)
            {
                sfxSource.PlayOneShot(correctClip, 0.6f);
            }
        }

        public void PlayWrong()
        {
            if (!IsMuted && sfxSource != null && wrongClip != null)
            {
                sfxSource.PlayOneShot(wrongClip, 0.5f);
            }
        }

        public void PlayFinish()
        {
            if (!IsMuted && sfxSource != null && finishClip != null)
            {
                sfxSource.PlayOneShot(finishClip, 0.65f);
            }
        }

        public void PlayFootstep()
        {
            if (!IsMuted && sfxSource != null && stepClip != null)
            {
                sfxSource.PlayOneShot(stepClip, 0.15f);
            }
        }

        private void BuildProceduralClips()
        {
            const int sampleRate = 22050;

            // 1. BGM Chiptune 8-bar lembut (pentatonik C mayor ceria)
            float[] bgmNotes = new float[]
            {
                261.63f, 329.63f, 392.00f, 523.25f,
                392.00f, 329.63f, 293.66f, 392.00f,
                261.63f, 329.63f, 440.00f, 523.25f,
                440.00f, 392.00f, 329.63f, 293.66f
            };
            bgmClip = CreateMelodyClip("BGM_Chiptune", bgmNotes, 0.28f, sampleRate, 0.22f, true);

            // 2. SFX Buka Peti (naik cepat)
            chestOpenClip = CreateMelodyClip("SFX_ChestOpen", new float[] { 440f, 587.33f, 783.99f }, 0.07f, sampleRate, 0.45f, false);

            // 3. SFX Benar (arpeggio C-E-G-C)
            correctClip = CreateMelodyClip("SFX_Correct", new float[] { 523.25f, 659.25f, 783.99f, 1046.5f }, 0.085f, sampleRate, 0.5f, false);

            // 4. SFX Salah (turun rendah)
            wrongClip = CreateMelodyClip("SFX_Wrong", new float[] { 246.94f, 196.00f }, 0.14f, sampleRate, 0.45f, false);

            // 5. SFX Selesai
            finishClip = CreateMelodyClip("SFX_Finish", new float[] { 523.25f, 659.25f, 783.99f, 659.25f, 1046.5f }, 0.11f, sampleRate, 0.55f, false);

            // 6. SFX Langkah halus
            stepClip = CreateMelodyClip("SFX_Step", new float[] { 150f }, 0.045f, sampleRate, 0.25f, false);
        }

        private static AudioClip CreateMelodyClip(string clipName, float[] freqs, float noteDurationSec, int sampleRate, float amplitude, bool softTriangle)
        {
            int samplesPerNote = Mathf.Max(1, Mathf.RoundToInt(noteDurationSec * sampleRate));
            int totalSamples = samplesPerNote * freqs.Length;
            float[] data = new float[totalSamples];

            for (int n = 0; n < freqs.Length; n++)
            {
                float freq = freqs[n];
                int offset = n * samplesPerNote;

                for (int i = 0; i < samplesPerNote; i++)
                {
                    float t = (float)i / sampleRate;
                    float progress = (float)i / samplesPerNote;
                    float env = Mathf.Clamp01(progress * 10f) * Mathf.Clamp01((1f - progress) * 4f);

                    float wave;
                    if (softTriangle)
                    {
                        float phase = (t * freq) % 1f;
                        wave = 1f - 4f * Mathf.Abs(phase - 0.5f);
                    }
                    else
                    {
                        wave = Mathf.Sin(2f * Mathf.PI * freq * t) >= 0f ? 0.65f : -0.65f;
                    }

                    data[offset + i] = wave * amplitude * env;
                }
            }

            AudioClip clip = AudioClip.Create(clipName, totalSamples, 1, sampleRate, false);
            clip.SetData(data, 0);
            return clip;
        }
    }
}
