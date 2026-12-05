using System.Collections.Generic;
using UnityEngine;

namespace Chronica.Exploration
{
    // Melakukan Dual-Color Palette Swap (#AC3232, #F3F1D8, #BFBEAA) secara real-time
    // dan membaca jumlah frame tiap spritesheet secara otomatis (width / height)
    public class DualColorPaletteSwapper : MonoBehaviour
    {
        [Header("Spritesheets 4 Arah + Shadow")]
        public Texture2D frontSheet;
        public Texture2D backSheet;
        public Texture2D leftSheet;
        public Texture2D rightSheet;
        public Texture2D shadowSheet;

        [Header("Renderer")]
        public SpriteRenderer bodyRenderer;
        public SpriteRenderer shadowRenderer;

        [Header("Warna Default")]
        public string primaryHex = "#AC3232";
        public string secondaryHex = "#F3F1D8";

        private static readonly Color32 SrcPrimary = new Color32(172, 50, 50, 255);    // #AC3232
        private static readonly Color32 SrcSecondary = new Color32(243, 241, 216, 255); // #F3F1D8
        private static readonly Color32 SrcShadow = new Color32(191, 190, 170, 255);    // #BFBEAA

        private static readonly Dictionary<string, Sprite[]> SpriteCache = new Dictionary<string, Sprite[]>();
        private static Sprite cachedShadowSprite;

        private string currentDir = "down";
        private bool isMoving;
        private float animTimer;
        private int currentFrame;

        private void UpdateSortingOrder()
        {
            if (bodyRenderer != null)
            {
                int order = 2000 - Mathf.RoundToInt(transform.position.y * 10f);
                bodyRenderer.sortingOrder = order;
                Vector3 bp = bodyRenderer.transform.localPosition;
                if (Mathf.Abs(bp.z) > 0.001f)
                {
                    bodyRenderer.transform.localPosition = new Vector3(bp.x, bp.y, 0f);
                }

                if (shadowRenderer != null)
                {
                    shadowRenderer.sortingOrder = order - 1;
                    Vector3 sp = shadowRenderer.transform.localPosition;
                    if (Mathf.Abs(sp.x) > 0.001f || Mathf.Abs(sp.y) > 0.001f || Mathf.Abs(sp.z) > 0.001f)
                    {
                        shadowRenderer.transform.localPosition = Vector3.zero;
                    }
                }
            }
        }

        private void Awake()
        {
            if (bodyRenderer == null)
            {
                bodyRenderer = GetComponent<SpriteRenderer>();
            }
            EnsureShadowSprite();
            RefreshCurrentSprite();
            UpdateSortingOrder();
        }

        public void SetPalette(string colorPaletteId)
        {
            if (string.IsNullOrEmpty(colorPaletteId)) return;
            string[] parts = colorPaletteId.Split('|');
            if (parts.Length == 2)
            {
                SetPaletteColors(parts[0], parts[1]);
            }
        }

        public void SetPaletteColors(string primary, string secondary)
        {
            string cleanPrimary = string.IsNullOrEmpty(primary) ? "#AC3232" : primary.Trim().ToUpperInvariant();
            string cleanSecondary = string.IsNullOrEmpty(secondary) ? "#F3F1D8" : secondary.Trim().ToUpperInvariant();

            if (cleanPrimary == primaryHex && cleanSecondary == secondaryHex && bodyRenderer != null && bodyRenderer.sprite != null)
            {
                return;
            }

            primaryHex = cleanPrimary;
            secondaryHex = cleanSecondary;
            RefreshCurrentSprite();
        }

        public void SetMovementState(string dir, bool moving)
        {
            string normalizedDir = string.IsNullOrEmpty(dir) ? "down" : dir.ToLowerInvariant();
            if (normalizedDir != "up" && normalizedDir != "down" && normalizedDir != "left" && normalizedDir != "right")
            {
                normalizedDir = "down";
            }

            bool dirChanged = normalizedDir != currentDir;
            currentDir = normalizedDir;
            isMoving = moving;

            if (!isMoving)
            {
                currentFrame = 0;
                animTimer = 0f;
            }
            if (dirChanged || !isMoving)
            {
                RefreshCurrentSprite();
            }
        }

        private void Update()
        {
            UpdateSortingOrder();

            if (!isMoving) return;

            Sprite[] frames = GetOrBuildDirectionFrames(currentDir);
            if (frames == null || frames.Length <= 1) return;

            animTimer += Time.deltaTime;
            const float frameDuration = 0.095f; // ~10.5 FPS untuk 12 frame siklus halus
            if (animTimer >= frameDuration)
            {
                animTimer -= frameDuration;
                currentFrame = (currentFrame + 1) % frames.Length;
                if (bodyRenderer != null)
                {
                    bodyRenderer.sprite = frames[currentFrame];
                }
            }
        }

        private void RefreshCurrentSprite()
        {
            if (bodyRenderer == null) return;
            Sprite[] frames = GetOrBuildDirectionFrames(currentDir);
            if (frames != null && frames.Length > 0)
            {
                int idx = Mathf.Clamp(currentFrame, 0, frames.Length - 1);
                bodyRenderer.sprite = frames[idx];
            }
        }

        private Texture2D GetTextureForDirection(string dir)
        {
            switch (dir)
            {
                case "up": return backSheet != null ? backSheet : frontSheet;
                case "left": return leftSheet != null ? leftSheet : frontSheet;
                case "right": return rightSheet != null ? rightSheet : frontSheet;
                default: return frontSheet;
            }
        }

        private Sprite[] GetOrBuildDirectionFrames(string dir)
        {
            Texture2D source = GetTextureForDirection(dir);
            if (source == null) return null;

            string key = primaryHex + "|" + secondaryHex + "|" + dir + "|" + source.GetInstanceID();
            if (SpriteCache.TryGetValue(key, out Sprite[] cached))
            {
                return cached;
            }

            if (!source.isReadable)
            {
                // Fallback jika sprite belum diset isReadable oleh ChronicaSceneBuilder
                int fallbackFrames = Mathf.Max(1, Mathf.RoundToInt((float)source.width / source.height));
                int fw = source.height;
                Sprite[] rawSprites = new Sprite[fallbackFrames];
                for (int i = 0; i < fallbackFrames; i++)
                {
                    rawSprites[i] = Sprite.Create(
                        source,
                        new Rect(i * fw, 0, fw, fw),
                        new Vector2(0.5f, 0.25f),
                        ChronicaCoords.PixelsPerUnit
                    );
                }
                SpriteCache[key] = rawSprites;
                return rawSprites;
            }

            Color32 targetPrimary = ParseHexColor(primaryHex, SrcPrimary);
            Color32 targetSecondary = ParseHexColor(secondaryHex, SrcSecondary);
            Color32 targetShadow = new Color32(
                (byte)Mathf.RoundToInt(targetSecondary.r * 0.8f),
                (byte)Mathf.RoundToInt(targetSecondary.g * 0.8f),
                (byte)Mathf.RoundToInt(targetSecondary.b * 0.8f),
                255
            );

            Texture2D recolored = new Texture2D(source.width, source.height, TextureFormat.RGBA32, false);
            recolored.filterMode = FilterMode.Point;
            recolored.wrapMode = TextureWrapMode.Clamp;

            Color32[] pixels = source.GetPixels32();
            for (int i = 0; i < pixels.Length; i++)
            {
                Color32 px = pixels[i];
                if (px.a < 128) continue;

                if (IsCloseColor(px, SrcPrimary, 10))
                {
                    pixels[i] = new Color32(targetPrimary.r, targetPrimary.g, targetPrimary.b, px.a);
                }
                else if (IsCloseColor(px, SrcSecondary, 10))
                {
                    pixels[i] = new Color32(targetSecondary.r, targetSecondary.g, targetSecondary.b, px.a);
                }
                else if (IsCloseColor(px, SrcShadow, 10))
                {
                    pixels[i] = new Color32(targetShadow.r, targetShadow.g, targetShadow.b, px.a);
                }
            }
            recolored.SetPixels32(pixels);
            recolored.Apply(false, true);

            // Deteksi otomatis jumlah frame dari dimensi asli (width / height)
            int frameSize = Mathf.Max(1, source.height);
            int frameCount = Mathf.Max(1, Mathf.RoundToInt((float)source.width / frameSize));
            Sprite[] result = new Sprite[frameCount];
            for (int f = 0; f < frameCount; f++)
            {
                result[f] = Sprite.Create(
                    recolored,
                    new Rect(f * frameSize, 0, frameSize, frameSize),
                    new Vector2(0.5f, 0.25f),
                    ChronicaCoords.PixelsPerUnit
                );
            }

            SpriteCache[key] = result;
            return result;
        }

        private void EnsureShadowSprite()
        {
            if (shadowRenderer == null || shadowSheet == null) return;
            if (cachedShadowSprite == null)
            {
                int frameSize = Mathf.Max(1, shadowSheet.height);
                // Gunakan pivot identik (0.5, 0.25) agar bayangan menempel persis di telapak kaki karakter
                cachedShadowSprite = Sprite.Create(
                    shadowSheet,
                    new Rect(0, 0, frameSize, frameSize),
                    new Vector2(0.5f, 0.25f),
                    ChronicaCoords.PixelsPerUnit
                );
            }
            shadowRenderer.sprite = cachedShadowSprite;
            shadowRenderer.color = new Color(1f, 1f, 1f, 0.65f);
            shadowRenderer.transform.localPosition = Vector3.zero;
        }

        private static bool IsCloseColor(Color32 a, Color32 b, int tolerance)
        {
            return Mathf.Abs(a.r - b.r) <= tolerance &&
                   Mathf.Abs(a.g - b.g) <= tolerance &&
                   Mathf.Abs(a.b - b.b) <= tolerance;
        }

        private static Color32 ParseHexColor(string hex, Color32 fallback)
        {
            if (ColorUtility.TryParseHtmlString(hex, out Color parsed))
            {
                return parsed;
            }
            return fallback;
        }
    }
}
