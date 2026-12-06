using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.SceneManagement;
using UnityEngine.UI;
using Chronica.Exploration;
using Object = UnityEngine.Object;
using Random = UnityEngine.Random;

namespace Chronica.Editor
{
    public static class ChronicaSceneBuilder
    {
        private const string GeneratedDir = "Assets/GeneratedSprites";
        private const string PrefabsDir = "Assets/Prefabs";
        private const string ScenesDir = "Assets/Scenes";
        private const string FontsDir = "Assets/Fonts";
        private const string ScenePath = "Assets/Scenes/ExplorationScene.unity";

        // Warna resmi DESIGN_SYSTEM.md & herobgslot
        private static readonly Color32 ColNavy = new Color32(30, 27, 46, 255);        // #1E1B2E
        private static readonly Color32 ColCream = new Color32(250, 246, 244, 255);    // #FAF6F4
        private static readonly Color32 ColCreamSoft = new Color32(255, 252, 249, 255);// #FFFCF9
        private static readonly Color32 ColSurfaceMuted = new Color32(243, 236, 233, 255); // #F3ECE9
        private static readonly Color32 ColCoral = new Color32(242, 125, 137, 255);    // #F27D89
        private static readonly Color32 ColYellow = new Color32(252, 211, 77, 255);    // #FCD34D
        private static readonly Color32 ColMint = new Color32(34, 181, 115, 255);      // #22B573
        private static readonly Color32 ColGrassTeal = new Color32(91, 154, 139, 255); // #5B9A8B

        [MenuItem("CHRONICA/1. Setup & Build Exploration Scene", false, 1)]
        public static void SetupAndBuildExplorationScene()
        {
            EnsureFolders();
            ConfigureCharacterSprites();
            GenerateProceduralArtAssets();
            ApplyWebGLProjectSettings();

            GameObject chestPrefabObj = CreateChestPrefab();
            GameObject remotePrefabObj = CreateRemotePlayerPrefab();

            ChestInteractable chestComp = chestPrefabObj != null ? chestPrefabObj.GetComponent<ChestInteractable>() : null;
            RemotePlayerAvatar remoteComp = remotePrefabObj != null ? remotePrefabObj.GetComponent<RemotePlayerAvatar>() : null;
            if (remoteComp == null)
            {
                throw new InvalidOperationException("[CHRONICA] RemotePlayerAvatar component tidak ditemukan pada RemotePlayerAvatar.prefab! Pastikan Assets/Scripts/RemotePlayerAvatar.cs terkompilasi tanpa error.");
            }

            BuildExplorationScene(chestComp, remoteComp);

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Debug.Log("[CHRONICA] Setup Peta 1.5x, Pagar Pembatas, Lapang Berpohon, Efek Ambient Life, & Prefab RemotePlayerAvatar selesai!");
            EditorUtility.DisplayDialog(
                "CHRONICA Setup Selesai",
                "Scene ExplorationScene.unity (Peta 1.5x, Pagar Pembatas, Lapang Luar Berpohon, Efek Ambient Life, & Prefab RemotePlayerAvatar valid) berhasil dibangun!\n\nKlik 'CHRONICA -> 2. Build WebGL ke Public CHRONICA' untuk memperbarui WebGL di /host-explore.html.",
                "OK"
            );
        }

        [MenuItem("CHRONICA/2. Build WebGL ke Public CHRONICA", false, 2)]
        public static void BuildWebGLToPublic()
        {
            SetupAndBuildExplorationScene();

            ApplyWebGLProjectSettings();
            string outputDir = Path.GetFullPath(Path.Combine(Application.dataPath, "../../public/explore-webgl"));
            Directory.CreateDirectory(outputDir);

            BuildPlayerOptions options = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = outputDir,
                target = BuildTarget.WebGL,
                options = BuildOptions.None
            };

            BuildReport report = BuildPipeline.BuildPlayer(options);
            if (report.summary.result == BuildResult.Succeeded)
            {
                Debug.Log("[CHRONICA] Build WebGL berhasil ke: " + outputDir + " (" + (report.summary.totalSize / (1024f * 1024f)).ToString("F2") + " MB)");
                EditorUtility.DisplayDialog(
                    "Build WebGL Berhasil",
                    "Build WebGL selesai disimpan di:\n" + outputDir + "\n\nRefresh /host-explore.html di browser untuk melihat Unity WebGL terbaru!",
                    "Mantap!"
                );
            }
            else
            {
                Debug.LogError("[CHRONICA] Build WebGL gagal: " + report.summary.result);
                EditorUtility.DisplayDialog(
                    "Build WebGL Gagal",
                    "Pastikan modul WebGL Build Support terinstal di Unity 2022.3.62f3 dan cek Console untuk detail error.",
                    "Tutup"
                );
            }
        }

        private static void EnsureFolders()
        {
            string[] folders = { GeneratedDir, PrefabsDir, ScenesDir, FontsDir };
            foreach (string folder in folders)
            {
                if (!AssetDatabase.IsValidFolder(folder))
                {
                    string parent = Path.GetDirectoryName(folder).Replace("\\", "/");
                    string name = Path.GetFileName(folder);
                    AssetDatabase.CreateFolder(parent, name);
                }
            }
        }

        private static void ConfigureCharacterSprites()
        {
            string[] sheetNames = { "Redfront.png", "Redback.png", "Redleft.png", "Redright.png", "Shadow.png" };
            foreach (string fileName in sheetNames)
            {
                string path = "Assets/Sprites/" + fileName;
                TextureImporter importer = AssetImporter.GetAtPath(path) as TextureImporter;
                if (importer == null)
                {
                    Debug.LogWarning("[CHRONICA] Sprite tidak ditemukan: " + path);
                    continue;
                }

                importer.textureType = TextureImporterType.Sprite;
                importer.spriteImportMode = SpriteImportMode.Multiple;
                importer.spritePixelsPerUnit = ChronicaCoords.PixelsPerUnit;
                importer.filterMode = FilterMode.Point;
                importer.textureCompression = TextureImporterCompression.Uncompressed;
                importer.mipmapEnabled = false;
                importer.isReadable = true;
                importer.npotScale = TextureImporterNPOTScale.None;

                Texture2D rawTex = new Texture2D(2, 2);
                rawTex.LoadImage(File.ReadAllBytes(path));
                int frameSize = Mathf.Max(1, rawTex.height);
                int frameCount = Mathf.Max(1, Mathf.RoundToInt((float)rawTex.width / frameSize));
                Object.DestroyImmediate(rawTex);

                SpriteMetaData[] metas = new SpriteMetaData[frameCount];
                Vector2 pivot = new Vector2(0.5f, 0.25f);

                for (int i = 0; i < frameCount; i++)
                {
                    metas[i] = new SpriteMetaData
                    {
                        name = Path.GetFileNameWithoutExtension(fileName) + "_" + i,
                        rect = new Rect(i * frameSize, 0, frameSize, frameSize),
                        alignment = (int)SpriteAlignment.Custom,
                        pivot = pivot
                    };
                }

#pragma warning disable 618
                importer.spritesheet = metas;
#pragma warning restore 618
                EditorUtility.SetDirty(importer);
                importer.SaveAndReimport();
            }
        }

        private static void GenerateProceduralArtAssets()
        {
            CreateMapBackdropTexture();
            CreateChestTextures();
            CreatePropTextures();
            CreateFenceTextures();
            CreateAmbientFxTextures();
            CreateSolidUiTexture("UI_WhitePanel.png", Color.white);
            AssetDatabase.Refresh();
            CreateParticleMaterials();
            AssetDatabase.Refresh();
        }

        private static float Hash01(int x, int y, int seed)
        {
            int n = x * 374761393 + y * 668265263 + seed * 1442695041;
            n = (n ^ (n >> 13)) * 1274126177;
            n = n ^ (n >> 16);
            return (n & 0x7fffffff) / (float)int.MaxValue;
        }

        private static float ValueNoise2D(float x, float y, int seed)
        {
            int ix = Mathf.FloorToInt(x);
            int iy = Mathf.FloorToInt(y);
            float fx = x - ix;
            float fy = y - iy;
            float sx = fx * fx * (3f - 2f * fx);
            float sy = fy * fy * (3f - 2f * fy);

            float v00 = Hash01(ix, iy, seed);
            float v10 = Hash01(ix + 1, iy, seed);
            float v01 = Hash01(ix, iy + 1, seed);
            float v11 = Hash01(ix + 1, iy + 1, seed);

            float nx0 = Mathf.Lerp(v00, v10, sx);
            float nx1 = Mathf.Lerp(v01, v11, sx);
            return Mathf.Lerp(nx0, nx1, sy);
        }

        // Peta 1.5x (75x45 unit) + Hamparan rumput luar pagar selebar 14 unit di keempat sisi = 103x73 unit (1648x1168 px @ 16 PPU)
        private static void CreateMapBackdropTexture()
        {
            const int w = 1648;
            const int h = 1168;
            Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);
            Color32[] pixels = new Color32[w * h];

            Color32 grassBase = ColGrassTeal;                        // #5B9A8B
            Color32 grassRich = new Color32(78, 138, 123, 255);      // #4E8A7B
            Color32 grassLight = new Color32(107, 171, 155, 255);    // #6BAB9B
            Color32 grassTuft = new Color32(63, 118, 104, 255);

            Color32 pastelBase = new Color32(251, 236, 220, 255);
            Color32 pastelSoft = new Color32(244, 224, 204, 255);
            Color32 pastelEdge = new Color32(242, 125, 137, 255);

            Color32 ruinFloor = new Color32(102, 91, 148, 255);
            Color32 ruinAlt = new Color32(88, 77, 132, 255);
            Color32 ruinMortar = new Color32(61, 52, 96, 255);
            Color32 ruinMoss = new Color32(73, 137, 123, 255);

            Color32 plazaStone = new Color32(238, 224, 210, 255);
            Color32 plazaTile = new Color32(223, 206, 189, 255);
            Color32 plazaCurb = new Color32(141, 123, 109, 255);

            Color32 cliffRim = new Color32(194, 168, 142, 255);
            Color32 cliffDark = new Color32(132, 112, 96, 255);
            Color32 waterShallow = new Color32(99, 168, 184, 255);
            Color32 waterDeep = new Color32(66, 127, 144, 255);
            Color32 waterShimmer = new Color32(174, 222, 232, 255);
            Color32 lilyPad = new Color32(68, 157, 120, 255);

            Color32 bridgeWood = new Color32(181, 120, 75, 255);
            Color32 bridgeSeam = new Color32(140, 88, 52, 255);
            Color32 bridgeRail = new Color32(110, 67, 39, 255);

            Color32 flowerCoral = ColCoral;
            Color32 flowerCream = ColCream;
            Color32 flowerGold = ColYellow;

            for (int py = 0; py < h; py++)
            {
                // Koordinat server top-down 2400x1440 (px=224..1424 -> sx=0..2400, py=224..944 -> sy=1440..0)
                float sy = 1888f - py * 2f;
                for (int px = 0; px < w; px++)
                {
                    float sx = -448f + px * 2f;
                    int idx = py * w + px;

                    // 1. Hamparan rumput toska organik merata dari tengah hingga batas lapang luar
                    float n = ValueNoise2D(px * 0.085f, py * 0.085f, 11) * 0.65f
                            + ValueNoise2D(px * 0.22f, py * 0.22f, 37) * 0.35f;

                    Color32 col = n < 0.38f ? grassRich : (n > 0.68f ? grassLight : grassBase);

                    float grassDetail = Hash01(px, py, 73);
                    if (grassDetail < 0.017f) col = grassTuft;
                    else if (grassDetail > 0.995f) col = flowerCoral;
                    else if (grassDetail > 0.990f) col = flowerCream;

                    bool insidePlayable = sx >= 0f && sx <= 2400f && sy >= 0f && sy <= 1440f;
                    if (!insidePlayable)
                    {
                        pixels[idx] = col;
                        continue;
                    }

                    // 2. Padang Pastel Barat-Utara (skala 1.5x)
                    float meadowDist = Mathf.Max(
                        Mathf.Abs(sx - 510f) - 375f,
                        Mathf.Abs(sy - 285f) - 172f
                    );
                    float meadowNoise = (ValueNoise2D(px * 0.14f, py * 0.14f, 51) - 0.5f) * 32f;
                    if (meadowDist + meadowNoise < 26f)
                    {
                        float edgeBand = meadowDist + meadowNoise;
                        if (edgeBand > 17f)
                        {
                            col = pastelEdge;
                        }
                        else
                        {
                            float pNoise = ValueNoise2D(px * 0.16f, py * 0.16f, 67);
                            col = pNoise > 0.55f ? pastelSoft : pastelBase;
                            float fl = Hash01(px, py, 91);
                            if (fl > 0.992f) col = flowerCoral;
                            else if (fl < 0.006f) col = flowerGold;
                        }
                    }

                    // 3. Reruntuhan Batu Ungu Timur-Utara (sx: 1470..2310, sy: 90..600)
                    if (sx >= 1470f && sx <= 2310f && sy >= 90f && sy <= 600f)
                    {
                        int tileRow = py / 12;
                        int tileOffset = (tileRow % 2 == 0) ? 0 : 9;
                        int tx = (px + tileOffset) % 18;
                        int ty = py % 12;
                        bool isMortar = tx == 0 || ty == 0;
                        bool isBorder = sx < 1482f || sx > 2298f || sy < 102f || sy > 588f;

                        if (isBorder || isMortar)
                        {
                            col = ruinMortar;
                        }
                        else
                        {
                            float stoneVar = Hash01((px + tileOffset) / 18, tileRow, 109);
                            col = stoneVar > 0.52f ? ruinAlt : ruinFloor;
                        }

                        float mossNoise = ValueNoise2D(px * 0.16f, py * 0.16f, 131);
                        if (mossNoise > 0.77f && (sx < 1560f || sy > 500f || sx > 2205f))
                        {
                            col = ruinMoss;
                        }
                    }

                    // 4. Jalur Cobblestone & Alun-Alun Tengah (1200, 720)
                    float plazaDistCenter = Vector2.Distance(new Vector2(sx, sy), new Vector2(1200f, 720f));
                    bool onHorizRoad = sx >= 195f && sx <= 2205f && sy >= 660f && sy <= 780f;
                    bool onVertRoad = sx >= 1128f && sx <= 1272f && sy >= 150f && sy <= 1290f;
                    bool onCentralPlaza = plazaDistCenter <= 188f;

                    if (onHorizRoad || onVertRoad || onCentralPlaza)
                    {
                        bool isCurb =
                            (onHorizRoad && !onCentralPlaza && (sy <= 668f || sy >= 772f || sx <= 203f || sx >= 2197f)) ||
                            (onVertRoad && !onCentralPlaza && (sx <= 1136f || sx >= 1264f || sy <= 158f || sy >= 1282f)) ||
                            (onCentralPlaza && plazaDistCenter >= 178f && !onHorizRoad && !onVertRoad);

                        int brickRow = py / 8;
                        int brickShift = (brickRow % 2 == 0) ? 0 : 7;
                        bool brickSeam = ((px + brickShift) % 14 == 0) || (py % 8 == 0);

                        if (isCurb) col = plazaCurb;
                        else if (brickSeam) col = plazaTile;
                        else
                        {
                            float paveHash = Hash01((px + brickShift) / 14, brickRow, 211);
                            col = paveHash > 0.62f ? plazaTile : plazaStone;
                        }
                    }

                    // 5. Kolam Danau Senja (sx: 255..705, sy: 975..1215) + Tepi Tebing + Jembatan Kayu (sx: 442..532)
                    bool inOuterBank = sx >= 234f && sx <= 726f && sy >= 954f && sy <= 1236f;
                    bool inPondWater = sx >= 255f && sx <= 705f && sy >= 975f && sy <= 1215f;
                    bool onBridge = sx >= 442f && sx <= 532f && sy >= 956f && sy <= 1234f;

                    if (inOuterBank && !onBridge)
                    {
                        if (!inPondWater)
                        {
                            col = (sx < 244f || sx > 716f || sy < 964f || sy > 1226f) ? cliffDark : cliffRim;
                        }
                        else
                        {
                            float edgeDist = Mathf.Min(
                                Mathf.Min(sx - 255f, 705f - sx),
                                Mathf.Min(sy - 975f, 1215f - sy)
                            );
                            col = edgeDist < 24f ? waterShallow : waterDeep;
                            if (edgeDist >= 26f && ((px + py * 3) % 41 == 0) && (px % 11 < 6))
                            {
                                col = waterShimmer;
                            }
                            if ((Mathf.Abs(sx - 340f) <= 4f && Mathf.Abs(sy - 1090f) <= 4f) ||
                                (Mathf.Abs(sx - 615f) <= 4f && Mathf.Abs(sy - 1070f) <= 4f))
                            {
                                col = lilyPad;
                            }
                        }
                    }

                    if (onBridge)
                    {
                        bool isRail = sx <= 450f || sx >= 524f;
                        bool isPlankLine = (py % 6 == 0);
                        col = isRail ? bridgeRail : (isPlankLine ? bridgeSeam : bridgeWood);
                    }

                    pixels[idx] = col;
                }
            }

            tex.SetPixels32(pixels);
            tex.Apply();
            string path = GeneratedDir + "/ChronicaMapBackdrop.png";
            File.WriteAllBytes(path, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);

            AssetDatabase.ImportAsset(path);
            ConfigureSingleSprite(path, 16f); // 1648/16 = 103, 1168/16 = 73
        }

        private static void CreateChestTextures()
        {
            Color32 gold = new Color32(252, 211, 77, 255);
            Color32 goldTrim = new Color32(214, 158, 30, 255);
            Color32 woodWarm = new Color32(198, 128, 72, 255);
            Color32 greenGem = new Color32(74, 222, 128, 255);
            Color32 greenBody = new Color32(34, 148, 92, 255);
            Color32 redMark = new Color32(239, 68, 68, 255);

            SaveChestSprite("Chest_Unopened.png", ColNavy, gold, woodWarm, goldTrim, false);
            SaveChestSprite("Chest_Correct.png", ColNavy, greenBody, woodWarm, greenGem, true);
            SaveChestSprite("Chest_Wrong.png", ColNavy, redMark, ColNavy, ColCoral, true);
        }

        private static void SaveChestSprite(string fileName, Color32 outline, Color32 body, Color32 baseBand, Color32 latch, bool opened)
        {
            const int s = 32;
            Texture2D tex = new Texture2D(s, s, TextureFormat.RGBA32, false);
            Color32 clear = new Color32(0, 0, 0, 0);
            Color32[] px = new Color32[s * s];
            for (int i = 0; i < px.Length; i++) px[i] = clear;

            for (int y = 4; y <= 25; y++)
            {
                for (int x = 4; x <= 27; x++)
                {
                    bool isBorder = x == 4 || x == 27 || y == 4 || y == 25;
                    Color32 c = body;
                    if (isBorder) c = outline;
                    else if (opened && y >= 15 && y <= 22) c = latch;
                    else if (y >= 13 && y <= 15) c = outline;
                    else if (y < 13) c = baseBand;
                    if (!isBorder && x >= 14 && x <= 17 && y >= 11 && y <= 17) c = latch;
                    px[y * s + x] = c;
                }
            }

            SaveGeneratedSprite(tex, GeneratedDir + "/" + fileName, px, 16f);
        }

        private static void CreatePropTextures()
        {
            CreateTreePropTexture();
            CreateBushPropTexture();
            CreateLanternPropTexture();
            CreatePillarPropTexture();
        }

        private static void CreateTreePropTexture()
        {
            const int w = 32;
            const int h = 40;
            Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);
            Color32[] px = new Color32[w * h];
            Color32 trunk = new Color32(138, 86, 54, 255);
            Color32 leafDark = new Color32(45, 139, 104, 255);
            Color32 leafMid = new Color32(63, 168, 126, 255);
            Color32 leafTop = new Color32(94, 200, 152, 255);

            for (int y = 0; y < h; y++)
            {
                for (int x = 0; x < w; x++)
                {
                    Color32 col = new Color32(0, 0, 0, 0);
                    if (x >= 13 && x <= 18 && y >= 2 && y <= 15)
                    {
                        col = (x == 13 || x == 18 || y == 2) ? ColNavy : trunk;
                    }
                    float d1 = Vector2.Distance(new Vector2(x, y), new Vector2(15.5f, 22f));
                    float d2 = Vector2.Distance(new Vector2(x, y), new Vector2(15.5f, 29f));
                    if (d1 <= 11.5f || d2 <= 8.5f)
                    {
                        bool rim = (d1 > 10.2f && d2 > 8.5f) || (d2 > 7.3f && d1 > 11.5f);
                        if (rim) col = ColNavy;
                        else if (d2 <= 6.2f && y >= 28) col = leafTop;
                        else if (y >= 20) col = leafMid;
                        else col = leafDark;
                    }
                    px[y * w + x] = col;
                }
            }
            SaveGeneratedSprite(tex, GeneratedDir + "/Prop_Tree.png", px, 16f);
        }

        private static void CreateBushPropTexture()
        {
            const int w = 24;
            const int h = 20;
            Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);
            Color32[] px = new Color32[w * h];
            Color32 leaf = new Color32(55, 162, 118, 255);
            Color32 highlight = new Color32(88, 194, 146, 255);

            for (int y = 0; y < h; y++)
            {
                for (int x = 0; x < w; x++)
                {
                    float dLeft = Vector2.Distance(new Vector2(x, y), new Vector2(8f, 8f));
                    float dMid = Vector2.Distance(new Vector2(x, y), new Vector2(11.5f, 10.5f));
                    float dRight = Vector2.Distance(new Vector2(x, y), new Vector2(15f, 8f));
                    Color32 col = new Color32(0, 0, 0, 0);
                    if ((dLeft <= 6.2f || dMid <= 7.2f || dRight <= 6.2f) && y >= 2)
                    {
                        bool rim = (dLeft > 5.1f && dMid > 7.2f && dRight > 6.2f)
                                || (dMid > 6.1f && dLeft > 6.2f && dRight > 6.2f)
                                || (dRight > 5.1f && dLeft > 6.2f && dMid > 7.2f)
                                || y == 2;
                        col = rim ? ColNavy : (y >= 11 ? highlight : leaf);
                        if (!rim && ((x == 8 && y == 10) || (x == 14 && y == 9))) col = ColCoral;
                    }
                    px[y * w + x] = col;
                }
            }
            SaveGeneratedSprite(tex, GeneratedDir + "/Prop_Bush.png", px, 16f);
        }

        private static void CreateLanternPropTexture()
        {
            const int w = 16;
            const int h = 32;
            Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);
            Color32[] px = new Color32[w * h];
            Color32 glow = new Color32(252, 211, 77, 255);
            Color32 core = new Color32(255, 245, 184, 255);

            for (int y = 0; y < h; y++)
            {
                for (int x = 0; x < w; x++)
                {
                    Color32 col = new Color32(0, 0, 0, 0);
                    if (x >= 7 && x <= 8 && y >= 2 && y <= 20) col = ColNavy;
                    else if (x >= 5 && x <= 10 && y >= 2 && y <= 4) col = ColNavy;
                    else if (x >= 4 && x <= 11 && y >= 20 && y <= 28)
                    {
                        bool frame = x == 4 || x == 11 || y == 20 || y == 27 || y == 28;
                        col = frame ? ColNavy : ((x >= 7 && x <= 8 && y >= 22 && y <= 25) ? core : glow);
                    }
                    px[y * w + x] = col;
                }
            }
            SaveGeneratedSprite(tex, GeneratedDir + "/Prop_Lantern.png", px, 16f);
        }

        private static void CreatePillarPropTexture()
        {
            const int w = 24;
            const int h = 36;
            Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);
            Color32[] px = new Color32[w * h];
            Color32 stone = new Color32(114, 102, 162, 255);
            Color32 stoneDark = new Color32(82, 72, 126, 255);
            Color32 moss = new Color32(73, 137, 123, 255);

            for (int y = 0; y < h; y++)
            {
                for (int x = 0; x < w; x++)
                {
                    Color32 col = new Color32(0, 0, 0, 0);
                    int maxY = x < 12 ? 30 : 27;
                    if (x >= 5 && x <= 18 && y >= 3 && y <= maxY)
                    {
                        bool border = x == 5 || x == 18 || y == 3 || y == maxY;
                        if (border) col = ColNavy;
                        else if (y >= 24 && x <= 12) col = moss;
                        else if (x == 9 || x == 14) col = stoneDark;
                        else col = stone;
                    }
                    px[y * w + x] = col;
                }
            }
            SaveGeneratedSprite(tex, GeneratedDir + "/Prop_StonePillar.png", px, 16f);
        }

        // Pagar pembatas kayu retro sederhana selaras dengan jembatan kayu (0% AI art)
        private static void CreateFenceTextures()
        {
            Color32 wood = new Color32(181, 120, 75, 255);
            Color32 woodDark = new Color32(138, 86, 54, 255);

            // Pagar horizontal (32x24 px @ 16 PPU = 2.0 x 1.5 unit)
            const int hw = 32;
            const int hh = 24;
            Texture2D hTex = new Texture2D(hw, hh, TextureFormat.RGBA32, false);
            Color32[] hPx = new Color32[hw * hh];
            for (int y = 0; y < hh; y++)
            {
                for (int x = 0; x < hw; x++)
                {
                    Color32 col = new Color32(0, 0, 0, 0);
                    bool postL = x >= 2 && x <= 7 && y >= 2 && y <= 20;
                    bool postR = x >= 24 && x <= 29 && y >= 2 && y <= 20;
                    bool railTop = y >= 13 && y <= 17;
                    bool railBot = y >= 6 && y <= 9;

                    if (postL || postR)
                    {
                        bool rim = x == 2 || x == 7 || x == 24 || x == 29 || y == 2 || y == 20;
                        col = rim ? ColNavy : (y >= 17 ? wood : woodDark);
                    }
                    else if (railTop || railBot)
                    {
                        bool rim = y == 13 || y == 17 || y == 6 || y == 9;
                        col = rim ? ColNavy : wood;
                    }
                    hPx[y * hw + x] = col;
                }
            }
            SaveGeneratedSprite(hTex, GeneratedDir + "/Prop_FenceH.png", hPx, 16f);

            // Pagar vertikal (16x32 px @ 16 PPU = 1.0 x 2.0 unit)
            const int vw = 16;
            const int vh = 32;
            Texture2D vTex = new Texture2D(vw, vh, TextureFormat.RGBA32, false);
            Color32[] vPx = new Color32[vw * vh];
            for (int y = 0; y < vh; y++)
            {
                for (int x = 0; x < vw; x++)
                {
                    Color32 col = new Color32(0, 0, 0, 0);
                    bool rail = x >= 6 && x <= 9;
                    bool postBot = x >= 5 && x <= 10 && y >= 1 && y <= 8;
                    bool postTop = x >= 5 && x <= 10 && y >= 21 && y <= 29;
                    if (postBot || postTop)
                    {
                        bool rim = x == 5 || x == 10 || y == 1 || y == 8 || y == 21 || y == 29;
                        col = rim ? ColNavy : woodDark;
                    }
                    else if (rail)
                    {
                        bool rim = x == 6 || x == 9;
                        col = rim ? ColNavy : wood;
                    }
                    vPx[y * vw + x] = col;
                }
            }
            SaveGeneratedSprite(vTex, GeneratedDir + "/Prop_FenceV.png", vPx, 16f);
        }

        private static void CreateAmbientFxTextures()
        {
            // 1. Halo pendar lentera hangat (48x48 @ 16 PPU = 3x3 unit)
            const int gs = 48;
            Texture2D glowTex = new Texture2D(gs, gs, TextureFormat.RGBA32, false);
            Color32[] glowPx = new Color32[gs * gs];
            for (int y = 0; y < gs; y++)
            {
                for (int x = 0; x < gs; x++)
                {
                    float dist = Vector2.Distance(new Vector2(x, y), new Vector2(23.5f, 23.5f)) / 23.5f;
                    float falloff = Mathf.Clamp01(1f - dist);
                    byte a = (byte)Mathf.RoundToInt(falloff * falloff * 185f);
                    glowPx[y * gs + x] = new Color32(252, 211, 77, a);
                }
            }
            SaveGeneratedSprite(glowTex, GeneratedDir + "/FX_LanternGlow.png", glowPx, 16f);

            // 2. Kilau air kolam (24x8 @ 16 PPU = 1.5 x 0.5 unit)
            const int sw = 24;
            const int sh = 8;
            Texture2D shimTex = new Texture2D(sw, sh, TextureFormat.RGBA32, false);
            Color32[] shimPx = new Color32[sw * sh];
            for (int y = 0; y < sh; y++)
            {
                for (int x = 0; x < sw; x++)
                {
                    bool band = (y == 3 || y == 4) && x >= 2 && x <= 21;
                    bool core = (y == 3) && x >= 6 && x <= 17;
                    shimPx[y * sw + x] = core
                        ? new Color32(228, 248, 252, 220)
                        : (band ? new Color32(174, 222, 232, 160) : new Color32(0, 0, 0, 0));
                }
            }
            SaveGeneratedSprite(shimTex, GeneratedDir + "/FX_WaterShimmer.png", shimPx, 16f);

            // 3. Partikel pixel kotak 4x4 (kunang-kunang & kelopak)
            const int ps = 4;
            Texture2D sqTex = new Texture2D(ps, ps, TextureFormat.RGBA32, false);
            Color32[] sqPx = new Color32[ps * ps];
            for (int i = 0; i < sqPx.Length; i++) sqPx[i] = Color.white;
            SaveGeneratedSprite(sqTex, GeneratedDir + "/FX_PixelSquare.png", sqPx, 16f);

            // 4. Bintang pixel 10x10 untuk selebrasi peti terbuka
            const int st = 10;
            Texture2D starTex = new Texture2D(st, st, TextureFormat.RGBA32, false);
            Color32[] starPx = new Color32[st * st];
            for (int y = 0; y < st; y++)
            {
                for (int x = 0; x < st; x++)
                {
                    int dx = Mathf.Abs(x - 4);
                    int dy = Mathf.Abs(y - 4);
                    bool isStar = (dx == 0 && dy <= 4) || (dy == 0 && dx <= 4) || (dx <= 1 && dy <= 1);
                    starPx[y * st + x] = isStar ? new Color32(255, 255, 255, 255) : new Color32(0, 0, 0, 0);
                }
            }
            SaveGeneratedSprite(starTex, GeneratedDir + "/FX_PixelStar.png", starPx, 16f);
        }

        private static void CreateParticleMaterials()
        {
            Shader spriteShader = Shader.Find("Sprites/Default");
            if (spriteShader == null) return;

            SaveParticleMaterial(GeneratedDir + "/Mat_PixelSquare.mat", spriteShader, GeneratedDir + "/FX_PixelSquare.png");
            SaveParticleMaterial(GeneratedDir + "/Mat_PixelStar.mat", spriteShader, GeneratedDir + "/FX_PixelStar.png");
        }

        private static void SaveParticleMaterial(string matPath, Shader shader, string texPath)
        {
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(matPath);
            if (mat == null)
            {
                mat = new Material(shader);
                AssetDatabase.CreateAsset(mat, matPath);
            }
            Texture2D tex = AssetDatabase.LoadAssetAtPath<Texture2D>(texPath);
            if (tex != null)
            {
                tex.filterMode = FilterMode.Point;
                mat.mainTexture = tex;
            }
            EditorUtility.SetDirty(mat);
        }

        private static void SaveGeneratedSprite(Texture2D tex, string assetPath, Color32[] px, float ppu)
        {
            tex.SetPixels32(px);
            tex.Apply();
            File.WriteAllBytes(assetPath, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);
            AssetDatabase.ImportAsset(assetPath);
            ConfigureSingleSprite(assetPath, ppu);
        }

        private static void CreateSolidUiTexture(string fileName, Color color)
        {
            const int s = 16;
            Texture2D tex = new Texture2D(s, s, TextureFormat.RGBA32, false);
            Color32 c = color;
            Color32[] px = new Color32[s * s];
            for (int i = 0; i < px.Length; i++) px[i] = c;
            SaveGeneratedSprite(tex, GeneratedDir + "/" + fileName, px, 16f);
        }

        private static void ConfigureSingleSprite(string assetPath, float ppu)
        {
            TextureImporter importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer == null) return;
            importer.textureType = TextureImporterType.Sprite;
            importer.spriteImportMode = SpriteImportMode.Single;
            importer.spritePixelsPerUnit = ppu;
            importer.filterMode = FilterMode.Point;
            importer.textureCompression = TextureImporterCompression.Uncompressed;
            importer.mipmapEnabled = false;
            importer.SaveAndReimport();
        }

        private static GameObject CreateChestPrefab()
        {
            GameObject root = new GameObject("ChestInteractable");
            SpriteRenderer sr = root.AddComponent<SpriteRenderer>();
            Sprite unopened = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Chest_Unopened.png");
            sr.sprite = unopened;
            sr.sortingOrder = 20;

            BoxCollider2D col = root.AddComponent<BoxCollider2D>();
            col.isTrigger = true;
            col.size = new Vector2(1.75f, 1.75f);

            // Efek selebrasi bintang pixel saat peti dijawab
            GameObject burstObj = new GameObject("CelebrationFX");
            burstObj.transform.SetParent(root.transform, false);
            burstObj.transform.localPosition = new Vector3(0f, 0.55f, 0f);
            ParticleSystem ps = ConfigureChestCelebrationParticles(burstObj);

            ChestInteractable comp = root.AddComponent<ChestInteractable>();
            comp.chestRenderer = sr;
            comp.celebrationParticles = ps;
            comp.unopenedSprite = unopened;
            comp.correctSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Chest_Correct.png");
            comp.wrongSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Chest_Wrong.png");

            string prefabPath = PrefabsDir + "/ChestInteractable.prefab";
            GameObject saved = PrefabUtility.SaveAsPrefabAsset(root, prefabPath);
            Object.DestroyImmediate(root);
            return saved;
        }

        private static ParticleSystem ConfigureChestCelebrationParticles(GameObject target)
        {
            ParticleSystem ps = target.AddComponent<ParticleSystem>();
            ParticleSystem.MainModule main = ps.main;
            main.playOnAwake = false;
            main.loop = false;
            main.duration = 0.85f;
            main.startLifetime = new ParticleSystem.MinMaxCurve(0.45f, 0.72f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(2.2f, 4.4f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.28f, 0.45f);
            main.gravityModifier = 1.6f;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.maxParticles = 24;

            ParticleSystem.EmissionModule emission = ps.emission;
            emission.rateOverTime = 0f;
            emission.SetBursts(new[] { new ParticleSystem.Burst(0f, 16) });

            ParticleSystem.ShapeModule shape = ps.shape;
            shape.enabled = true;
            shape.shapeType = ParticleSystemShapeType.Circle;
            shape.radius = 0.25f;

            ParticleSystemRenderer renderer = target.GetComponent<ParticleSystemRenderer>();
            renderer.renderMode = ParticleSystemRenderMode.Billboard;
            renderer.sortingOrder = 2400;
            Material starMat = AssetDatabase.LoadAssetAtPath<Material>(GeneratedDir + "/Mat_PixelStar.mat");
            if (starMat != null) renderer.sharedMaterial = starMat;

            return ps;
        }

        private static GameObject CreateRemotePlayerPrefab()
        {
            GameObject root = new GameObject("RemotePlayerAvatar");
            SpriteRenderer bodySr = root.AddComponent<SpriteRenderer>();

            GameObject shadowObj = new GameObject("Shadow");
            shadowObj.transform.SetParent(root.transform, false);
            shadowObj.transform.localPosition = Vector3.zero;
            SpriteRenderer shadowSr = shadowObj.AddComponent<SpriteRenderer>();

            DualColorPaletteSwapper swapper = AttachCharacterSheets(root, bodySr, shadowSr);

            GameObject canvasObj = new GameObject("NameCanvas");
            canvasObj.transform.SetParent(root.transform, false);
            canvasObj.transform.localPosition = new Vector3(0f, 1.38f, 0f);
            Canvas c = canvasObj.AddComponent<Canvas>();
            c.renderMode = RenderMode.WorldSpace;
            c.sortingOrder = 2500;
            RectTransform cRect = canvasObj.GetComponent<RectTransform>();
            cRect.localScale = new Vector3(0.024f, 0.024f, 1f);
            cRect.sizeDelta = new Vector2(200f, 34f);

            Text label = CreateUiText(canvasObj.transform, "NameText", "Pemain", 18, FontStyle.Bold, ColCreamSoft, TextAnchor.MiddleCenter, GetDisplayFont());
            Outline outline = label.gameObject.AddComponent<Outline>();
            outline.effectColor = ColNavy;
            outline.effectDistance = new Vector2(1.5f, -1.5f);

            RemotePlayerAvatar avatar = root.AddComponent<RemotePlayerAvatar>();
            avatar.paletteSwapper = swapper;
            avatar.nameLabel = label;

            string prefabPath = PrefabsDir + "/RemotePlayerAvatar.prefab";
            GameObject saved = PrefabUtility.SaveAsPrefabAsset(root, prefabPath);
            Object.DestroyImmediate(root);
            return saved;
        }

        private static DualColorPaletteSwapper AttachCharacterSheets(GameObject target, SpriteRenderer bodySr, SpriteRenderer shadowSr)
        {
            DualColorPaletteSwapper swapper = target.AddComponent<DualColorPaletteSwapper>();
            swapper.frontSheet = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Sprites/Redfront.png");
            swapper.backSheet = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Sprites/Redback.png");
            swapper.leftSheet = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Sprites/Redleft.png");
            swapper.rightSheet = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Sprites/Redright.png");
            swapper.shadowSheet = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Sprites/Shadow.png");
            swapper.bodyRenderer = bodySr;
            swapper.shadowRenderer = shadowSr;
            return swapper;
        }

        private static void BuildExplorationScene(ChestInteractable chestPrefab, RemotePlayerAvatar remotePrefab)
        {
            Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            GameObject esObj = new GameObject("EventSystem");
            esObj.AddComponent<EventSystem>();
            esObj.AddComponent<StandaloneInputModule>();

            Vector3 mapCenter = new Vector3(
                ChronicaCoords.WorldWidthUnits * 0.5f,
                ChronicaCoords.WorldHeightUnits * 0.5f,
                0f
            ); // (37.5, 22.5, 0)

            // Kamera Utama / HostCamera
            GameObject camObj = new GameObject("HostCamera");
            camObj.tag = "MainCamera";
            Camera cam = camObj.AddComponent<Camera>();
            cam.orthographic = true;
            cam.orthographicSize = 8.5f;
            cam.backgroundColor = ColGrassTeal;
            cam.clearFlags = CameraClearFlags.SolidColor;
            camObj.AddComponent<AudioListener>();
            camObj.transform.position = new Vector3(mapCenter.x, mapCenter.y, -10f);
            HostCameraController camCtrl = camObj.AddComponent<HostCameraController>();
            camCtrl.targetCamera = cam;

            // Peta Backdrop 103x73 unit (termasuk lapang rumput 14 unit di sekeliling area main 75x45)
            GameObject mapRoot = new GameObject("MapWorld");
            GameObject backdropObj = new GameObject("MapBackdrop");
            backdropObj.transform.SetParent(mapRoot.transform, false);
            backdropObj.transform.position = mapCenter;
            SpriteRenderer mapSr = backdropObj.AddComponent<SpriteRenderer>();
            mapSr.sprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/ChronicaMapBackdrop.png");
            mapSr.sortingOrder = 0;

            BuildBoundaryFences(mapRoot.transform);
            CreatePondWaterColliders(mapRoot.transform);
            PlacePondWaterShimmers(mapRoot.transform);
            PlaceInnerPlayableProps(mapRoot.transform, mapCenter);
            PopulateOuterMeadow(mapRoot.transform);
            CreateAmbientParticles(mapRoot.transform, mapCenter);

            // 35 ChestAnchors tetap (sinkron 1:1 dengan src/game/exploreEngine.js)
            GameObject anchorsRoot = new GameObject("ChestAnchors");
            Transform[] anchorTransforms = new Transform[ChronicaCoords.AnchorCoordsPx.Length];
            for (int i = 0; i < ChronicaCoords.AnchorCoordsPx.Length; i++)
            {
                Vector2 px = ChronicaCoords.AnchorCoordsPx[i];
                GameObject anchor = new GameObject("Anchor_" + i.ToString("00"));
                anchor.transform.SetParent(anchorsRoot.transform, false);
                anchor.transform.position = ChronicaCoords.ServerToUnity(px.x, px.y, 0f);
                anchorTransforms[i] = anchor.transform;
            }

            GameObject spawnedChestsParent = new GameObject("SpawnedChests");
            GameObject remotePlayersParent = new GameObject("RemotePlayers");

            // LocalPlayer (Siswa)
            GameObject localPlayerObj = new GameObject("LocalPlayer");
            localPlayerObj.transform.position = mapCenter;
            SpriteRenderer lpBodySr = localPlayerObj.AddComponent<SpriteRenderer>();
            GameObject lpShadowObj = new GameObject("Shadow");
            lpShadowObj.transform.SetParent(localPlayerObj.transform, false);
            lpShadowObj.transform.localPosition = Vector3.zero;
            SpriteRenderer lpShadowSr = lpShadowObj.AddComponent<SpriteRenderer>();
            DualColorPaletteSwapper lpSwapper = AttachCharacterSheets(localPlayerObj, lpBodySr, lpShadowSr);
            Rigidbody2D lpRb = localPlayerObj.AddComponent<Rigidbody2D>();
            lpRb.gravityScale = 0f;
            lpRb.freezeRotation = true;
            CircleCollider2D lpCol = localPlayerObj.AddComponent<CircleCollider2D>();
            lpCol.radius = 0.4f;
            PlayerController playerCtrl = localPlayerObj.AddComponent<PlayerController>();
            playerCtrl.paletteSwapper = lpSwapper;

            // Avatar Guru Pengawas (Khusus Host Mode)
            GameObject teacherObj = new GameObject("TeacherAvatar");
            teacherObj.transform.position = mapCenter;
            SpriteRenderer tBodySr = teacherObj.AddComponent<SpriteRenderer>();
            GameObject tShadowObj = new GameObject("Shadow");
            tShadowObj.transform.SetParent(teacherObj.transform, false);
            tShadowObj.transform.localPosition = Vector3.zero;
            SpriteRenderer tShadowSr = tShadowObj.AddComponent<SpriteRenderer>();
            DualColorPaletteSwapper tSwapper = AttachCharacterSheets(teacherObj, tBodySr, tShadowSr);
            tSwapper.primaryHex = "#FCD34D";
            tSwapper.secondaryHex = "#1E1B2E";

            GameObject tCanvasObj = new GameObject("TeacherBadgeCanvas");
            tCanvasObj.transform.SetParent(teacherObj.transform, false);
            tCanvasObj.transform.localPosition = new Vector3(0f, 1.38f, 0f);
            Canvas tc = tCanvasObj.AddComponent<Canvas>();
            tc.renderMode = RenderMode.WorldSpace;
            tc.sortingOrder = 2520;
            RectTransform tcRect = tCanvasObj.GetComponent<RectTransform>();
            tcRect.localScale = new Vector3(0.025f, 0.025f, 1f);
            tcRect.sizeDelta = new Vector2(180f, 34f);
            Text tLabel = CreateUiText(tCanvasObj.transform, "TeacherTag", "GURU", 18, FontStyle.Bold, ColYellow, TextAnchor.MiddleCenter, GetDisplayFont());
            Outline tOutline = tLabel.gameObject.AddComponent<Outline>();
            tOutline.effectColor = ColNavy;
            tOutline.effectDistance = new Vector2(2f, -2f);
            teacherObj.SetActive(false);

            // Managers
            GameObject audioObj = new GameObject("AudioManager");
            audioObj.AddComponent<AudioManager>();

            GameObject remoteMgrObj = new GameObject("RemotePlayerManager");
            RemotePlayerManager remoteMgr = remoteMgrObj.AddComponent<RemotePlayerManager>();
            remoteMgr.remotePlayerPrefab = remotePrefab;
            remoteMgr.playersParent = remotePlayersParent.transform;

            GameObject chestMgrObj = new GameObject("ChestManager");
            ChestManager chestMgr = chestMgrObj.AddComponent<ChestManager>();
            chestMgr.anchorPoints = anchorTransforms;
            chestMgr.chestPrefab = chestPrefab;
            chestMgr.spawnedChestsParent = spawnedChestsParent.transform;

            camCtrl.localPlayerTransform = localPlayerObj.transform;
            camCtrl.remotePlayerManager = remoteMgr;
            camCtrl.teacherAvatarTransform = teacherObj.transform;
            camCtrl.teacherPaletteSwapper = tSwapper;
            playerCtrl.chestManager = chestMgr;

            BuildHudAndModals(playerCtrl, chestMgr, out GameObject playerHudGroup, out GameObject hostHudGroup);

            GameObject bridgeObj = new GameObject("ExplorationBridge");
            ExplorationBridge bridge = bridgeObj.AddComponent<ExplorationBridge>();
            bridge.localPlayer = playerCtrl;
            bridge.remotePlayerManager = remoteMgr;
            bridge.hostCameraController = camCtrl;
            bridge.chestManager = chestMgr;
            bridge.playerHudGroup = playerHudGroup;
            bridge.hostHudGroup = hostHudGroup;

            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        }

        private static void BuildBoundaryFences(Transform mapRoot)
        {
            GameObject fencesRoot = new GameObject("BoundaryFences");
            fencesRoot.transform.SetParent(mapRoot, false);

            Sprite fenceH = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Prop_FenceH.png");
            Sprite fenceV = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Prop_FenceV.png");

            float w = ChronicaCoords.WorldWidthUnits;  // 75
            float h = ChronicaCoords.WorldHeightUnits; // 45

            if (fenceH != null)
            {
                for (float x = 1f; x <= w - 1f; x += 2f)
                {
                    SpawnSimpleProp(fencesRoot.transform, "Fence_Bottom", fenceH, new Vector3(x, 0.25f, 0f), 8);
                    SpawnSimpleProp(fencesRoot.transform, "Fence_Top", fenceH, new Vector3(x, h - 0.25f, 0f), 8);
                }
            }
            if (fenceV != null)
            {
                for (float y = 1f; y <= h - 1f; y += 2f)
                {
                    SpawnSimpleProp(fencesRoot.transform, "Fence_Left", fenceV, new Vector3(0.25f, y, 0f), 8);
                    SpawnSimpleProp(fencesRoot.transform, "Fence_Right", fenceV, new Vector3(w - 0.25f, y, 0f), 8);
                }
            }

            CreateBoundaryWall(fencesRoot.transform, "Wall_Top", new Vector2(w * 0.5f, h + 0.35f), new Vector2(w + 4f, 1f));
            CreateBoundaryWall(fencesRoot.transform, "Wall_Bottom", new Vector2(w * 0.5f, -0.35f), new Vector2(w + 4f, 1f));
            CreateBoundaryWall(fencesRoot.transform, "Wall_Left", new Vector2(-0.35f, h * 0.5f), new Vector2(1f, h + 4f));
            CreateBoundaryWall(fencesRoot.transform, "Wall_Right", new Vector2(w + 0.35f, h * 0.5f), new Vector2(1f, h + 4f));
        }

        private static void SpawnSimpleProp(Transform parent, string name, Sprite sprite, Vector3 pos, int sortingOrder)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.position = pos;
            SpriteRenderer sr = go.AddComponent<SpriteRenderer>();
            sr.sprite = sprite;
            sr.sortingOrder = sortingOrder;
        }

        private static void CreatePondWaterColliders(Transform parent)
        {
            // Pond area (2400x1440): sx=255..705, sy=975..1215. Bridge open at sx=442..532.
            CreateServerBoxCollider(parent, "PondWater_Left", 258f, 440f, 978f, 1212f);
            CreateServerBoxCollider(parent, "PondWater_Right", 534f, 702f, 978f, 1212f);
        }

        private static void CreateServerBoxCollider(Transform parent, string name, float minSx, float maxSx, float minSy, float maxSy)
        {
            Vector3 minU = ChronicaCoords.ServerToUnity(minSx, maxSy, 0f);
            Vector3 maxU = ChronicaCoords.ServerToUnity(maxSx, minSy, 0f);
            GameObject obj = new GameObject(name);
            obj.transform.SetParent(parent, false);
            obj.transform.position = (minU + maxU) * 0.5f;
            BoxCollider2D col = obj.AddComponent<BoxCollider2D>();
            col.size = new Vector2(Mathf.Abs(maxU.x - minU.x), Mathf.Abs(maxU.y - minU.y));
        }

        private static void PlacePondWaterShimmers(Transform mapRoot)
        {
            Sprite shimSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/FX_WaterShimmer.png");
            if (shimSprite == null) return;

            GameObject parent = new GameObject("PondShimmers");
            parent.transform.SetParent(mapRoot, false);

            Vector2[] shimmerServerCoords = new Vector2[]
            {
                new Vector2(315f, 1025f), new Vector2(380f, 1095f), new Vector2(310f, 1165f), new Vector2(395f, 1175f),
                new Vector2(585f, 1020f), new Vector2(640f, 1090f), new Vector2(575f, 1155f), new Vector2(655f, 1175f)
            };

            for (int i = 0; i < shimmerServerCoords.Length; i++)
            {
                GameObject go = new GameObject("WaterShimmer_" + i);
                go.transform.SetParent(parent.transform, false);
                go.transform.position = ChronicaCoords.ServerToUnity(shimmerServerCoords[i].x, shimmerServerCoords[i].y, 0f);
                SpriteRenderer sr = go.AddComponent<SpriteRenderer>();
                sr.sprite = shimSprite;
                sr.sortingOrder = 2;
                PondWaterShimmer anim = go.AddComponent<PondWaterShimmer>();
                anim.shimmerRenderer = sr;
                anim.driftRange = 0.42f;
                anim.speed = 0.9f + (i % 3) * 0.25f;
            }
        }

        private static void PlaceInnerPlayableProps(Transform mapRoot, Vector3 mapCenter)
        {
            GameObject propsParent = new GameObject("EnvironmentProps");
            propsParent.transform.SetParent(mapRoot, false);

            Sprite treeSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Prop_Tree.png");
            Sprite bushSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Prop_Bush.png");
            Sprite lanternSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Prop_Lantern.png");
            Sprite glowSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/FX_LanternGlow.png");
            Sprite pillarSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Prop_StonePillar.png");

            Vector2[] treeCoords = new Vector2[]
            {
                new Vector2(100f, 165f), new Vector2(105f, 570f), new Vector2(100f, 840f), new Vector2(115f, 1335f),
                new Vector2(1035f, 105f), new Vector2(1365f, 105f), new Vector2(2295f, 145f), new Vector2(2295f, 630f),
                new Vector2(2295f, 855f), new Vector2(2285f, 1325f), new Vector2(1980f, 1335f), new Vector2(1425f, 1340f),
                new Vector2(930f, 1335f), new Vector2(645f, 840f), new Vector2(960f, 585f)
            };
            Vector2[] bushCoords = new Vector2[]
            {
                new Vector2(345f, 115f), new Vector2(840f, 345f), new Vector2(615f, 575f), new Vector2(960f, 860f),
                new Vector2(1440f, 860f), new Vector2(1755f, 850f), new Vector2(2070f, 1140f), new Vector2(1800f, 1140f),
                new Vector2(1530f, 1145f), new Vector2(915f, 1140f), new Vector2(742f, 900f), new Vector2(172f, 1140f)
            };
            Vector2[] lanternCoords = new Vector2[]
            {
                new Vector2(1098f, 555f), new Vector2(1302f, 555f), new Vector2(1098f, 875f), new Vector2(1302f, 875f),
                new Vector2(890f, 642f), new Vector2(1510f, 642f), new Vector2(432f, 932f), new Vector2(542f, 932f)
            };
            Vector2[] pillarCoords = new Vector2[]
            {
                new Vector2(1522f, 172f), new Vector2(1838f, 165f), new Vector2(2242f, 360f),
                new Vector2(1522f, 548f), new Vector2(2070f, 562f)
            };

            SpawnInnerPropGroup(propsParent.transform, "Tree", treeCoords, treeSprite, true, 0.55f, null, mapCenter);
            SpawnInnerPropGroup(propsParent.transform, "Bush", bushCoords, bushSprite, false, 0f, null, mapCenter);
            SpawnInnerPropGroup(propsParent.transform, "Lantern", lanternCoords, lanternSprite, true, 0.3f, glowSprite, mapCenter);
            SpawnInnerPropGroup(propsParent.transform, "StonePillar", pillarCoords, pillarSprite, true, 0.48f, null, mapCenter);
        }

        private static void SpawnInnerPropGroup(Transform parent, string label, Vector2[] serverCoords, Sprite sprite, bool hasCollider, float colRadius, Sprite lanternGlowSprite, Vector3 mapCenter)
        {
            if (sprite == null || serverCoords == null) return;

            for (int i = 0; i < serverCoords.Length; i++)
            {
                Vector2 sPos = serverCoords[i];
                Vector3 uPos = ChronicaCoords.ServerToUnity(sPos.x, sPos.y, 0f);
                if (IsUnsafePropLocation(sPos, uPos, mapCenter)) continue;

                GameObject prop = new GameObject(label + "_" + i);
                prop.transform.SetParent(parent, false);
                prop.transform.position = uPos;
                SpriteRenderer sr = prop.AddComponent<SpriteRenderer>();
                sr.sprite = sprite;
                sr.sortingOrder = 5;

                if (hasCollider)
                {
                    CircleCollider2D col = prop.AddComponent<CircleCollider2D>();
                    col.radius = colRadius;
                }

                if (lanternGlowSprite != null)
                {
                    GameObject glowObj = new GameObject("GlowHalo");
                    glowObj.transform.SetParent(prop.transform, false);
                    glowObj.transform.localPosition = new Vector3(0f, 0.36f, 0f);
                    SpriteRenderer glowSr = glowObj.AddComponent<SpriteRenderer>();
                    glowSr.sprite = lanternGlowSprite;
                    glowSr.sortingOrder = 6;
                    glowSr.color = new Color(1f, 0.88f, 0.42f, 0.36f);
                    LanternGlowPulse pulse = glowObj.AddComponent<LanternGlowPulse>();
                    pulse.glowRenderer = glowSr;
                }
            }
        }

        private static void PopulateOuterMeadow(Transform mapRoot)
        {
            Sprite treeSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Prop_Tree.png");
            Sprite bushSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/Prop_Bush.png");
            if (treeSprite == null) return;

            GameObject outerRoot = new GameObject("OuterMeadowProps");
            outerRoot.transform.SetParent(mapRoot, false);

            float w = ChronicaCoords.WorldWidthUnits;  // 75
            float h = ChronicaCoords.WorldHeightUnits; // 45
            int count = 0;

            for (float gx = -11f; gx <= w + 11f; gx += 6.2f)
            {
                for (float gy = -11f; gy <= h + 11f; gy += 6.0f)
                {
                    // Sisakan koridor bersih selebar 2 unit tepat di luar pagar
                    bool insideOrTooCloseToFence = gx > -2.2f && gx < w + 2.2f && gy > -2.2f && gy < h + 2.2f;
                    if (insideOrTooCloseToFence) continue;

                    int hx = Mathf.RoundToInt((gx + 20f) * 3f);
                    int hy = Mathf.RoundToInt((gy + 20f) * 3f);
                    float roll = Hash01(hx, hy, 509);
                    if (roll < 0.36f) continue; // Tersebar natural & lega, tidak terlalu rapat

                    float jitterX = (Hash01(hx, hy, 613) - 0.5f) * 2.4f;
                    float jitterY = (Hash01(hx, hy, 719) - 0.5f) * 2.2f;
                    Vector3 pos = new Vector3(gx + jitterX, gy + jitterY, 0f);

                    bool spawnBush = roll > 0.82f && bushSprite != null;
                    SpawnSimpleProp(outerRoot.transform, (spawnBush ? "OuterBush_" : "OuterTree_") + count, spawnBush ? bushSprite : treeSprite, pos, 5);
                    count++;
                }
            }
        }

        private static void CreateAmbientParticles(Transform mapRoot, Vector3 mapCenter)
        {
            GameObject ambientRoot = new GameObject("AmbientLife");
            ambientRoot.transform.SetParent(mapRoot, false);
            ambientRoot.transform.position = mapCenter;

            Material sqMat = AssetDatabase.LoadAssetAtPath<Material>(GeneratedDir + "/Mat_PixelSquare.mat");

            // 1. Kunang-kunang hangat melayang pelan
            GameObject fireflies = new GameObject("AmbientFireflies");
            fireflies.transform.SetParent(ambientRoot.transform, false);
            ParticleSystem ff = fireflies.AddComponent<ParticleSystem>();
            ParticleSystem.MainModule ffMain = ff.main;
            ffMain.loop = true;
            ffMain.playOnAwake = true;
            ffMain.maxParticles = 38;
            ffMain.startLifetime = new ParticleSystem.MinMaxCurve(6f, 10f);
            ffMain.startSpeed = new ParticleSystem.MinMaxCurve(0.25f, 0.55f);
            ffMain.startSize = new ParticleSystem.MinMaxCurve(0.14f, 0.24f);
            ffMain.startColor = new ParticleSystem.MinMaxGradient(new Color32(252, 211, 77, 210), new Color32(255, 245, 184, 175));
            ffMain.simulationSpace = ParticleSystemSimulationSpace.World;

            ParticleSystem.EmissionModule ffEmit = ff.emission;
            ffEmit.rateOverTime = 4.5f;

            ParticleSystem.ShapeModule ffShape = ff.shape;
            ffShape.enabled = true;
            ffShape.shapeType = ParticleSystemShapeType.Box;
            ffShape.scale = new Vector3(ChronicaCoords.WorldWidthUnits, ChronicaCoords.WorldHeightUnits, 0f);

            ParticleSystemRenderer ffRen = fireflies.GetComponent<ParticleSystemRenderer>();
            ffRen.sortingOrder = 2200;
            if (sqMat != null) ffRen.sharedMaterial = sqMat;

            // 2. Kelopak pastel pink & krem melayang terbawa angin lembut
            GameObject petals = new GameObject("AmbientPetals");
            petals.transform.SetParent(ambientRoot.transform, false);
            ParticleSystem pt = petals.AddComponent<ParticleSystem>();
            ParticleSystem.MainModule ptMain = pt.main;
            ptMain.loop = true;
            ptMain.playOnAwake = true;
            ptMain.maxParticles = 28;
            ptMain.startLifetime = new ParticleSystem.MinMaxCurve(7f, 11f);
            ptMain.startSpeed = new ParticleSystem.MinMaxCurve(0.2f, 0.45f);
            ptMain.startSize = new ParticleSystem.MinMaxCurve(0.15f, 0.23f);
            ptMain.startColor = new ParticleSystem.MinMaxGradient(new Color32(242, 125, 137, 195), new Color32(250, 246, 244, 185));
            ptMain.simulationSpace = ParticleSystemSimulationSpace.World;

            ParticleSystem.VelocityOverLifetimeModule ptVel = pt.velocityOverLifetime;
            ptVel.enabled = true;
            ptVel.x = new ParticleSystem.MinMaxCurve(0.35f, 0.75f);
            ptVel.y = new ParticleSystem.MinMaxCurve(-0.45f, -0.15f);
            ptVel.z = new ParticleSystem.MinMaxCurve(0f, 0f);

            ParticleSystem.EmissionModule ptEmit = pt.emission;
            ptEmit.rateOverTime = 3.2f;

            ParticleSystem.ShapeModule ptShape = pt.shape;
            ptShape.enabled = true;
            ptShape.shapeType = ParticleSystemShapeType.Box;
            ptShape.scale = new Vector3(ChronicaCoords.WorldWidthUnits + 8f, ChronicaCoords.WorldHeightUnits + 4f, 0f);

            ParticleSystemRenderer ptRen = petals.GetComponent<ParticleSystemRenderer>();
            ptRen.sortingOrder = 2205;
            if (sqMat != null) ptRen.sharedMaterial = sqMat;
        }

        private static bool IsUnsafePropLocation(Vector2 serverPos, Vector3 worldPos, Vector3 mapCenter)
        {
            if (serverPos.x >= 240f && serverPos.x <= 720f && serverPos.y >= 960f && serverPos.y <= 1230f)
            {
                return true;
            }
            if (Vector2.Distance(new Vector2(worldPos.x, worldPos.y), new Vector2(mapCenter.x, mapCenter.y)) < 3.0f)
            {
                return true;
            }
            foreach (Vector2 anchorPx in ChronicaCoords.AnchorCoordsPx)
            {
                Vector3 anchorU = ChronicaCoords.ServerToUnity(anchorPx.x, anchorPx.y, 0f);
                if (Vector2.Distance(new Vector2(worldPos.x, worldPos.y), new Vector2(anchorU.x, anchorU.y)) < 2.6f)
                {
                    return true;
                }
            }
            return false;
        }

        private static void CreateBoundaryWall(Transform parent, string name, Vector2 pos, Vector2 size)
        {
            GameObject wall = new GameObject(name);
            wall.transform.SetParent(parent, false);
            wall.transform.position = pos;
            BoxCollider2D col = wall.AddComponent<BoxCollider2D>();
            col.size = size;
        }

        private static void BuildHudAndModals(
            PlayerController playerCtrl,
            ChestManager chestMgr,
            out GameObject playerHudGroup,
            out GameObject hostHudGroup)
        {
            Sprite panelSprite = AssetDatabase.LoadAssetAtPath<Sprite>(GeneratedDir + "/UI_WhitePanel.png");
            Font displayFont = GetDisplayFont();
            Font monoFont = GetMonoFont();
            Font bodyFont = GetBodyFont(false);
            Font bodyBoldFont = GetBodyFont(true);

            GameObject canvasObj = new GameObject("UICanvas");
            Canvas canvas = canvasObj.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            CanvasScaler scaler = canvasObj.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1280f, 720f);
            scaler.screenMatchMode = CanvasScaler.ScreenMatchMode.MatchWidthOrHeight;
            scaler.matchWidthOrHeight = 0.5f;
            canvasObj.AddComponent<GraphicRaycaster>();

            // === PLAYER HUD GROUP (Disembunyikan total saat role == "HOST") ===
            playerHudGroup = new GameObject("PlayerHudGroup");
            playerHudGroup.transform.SetParent(canvasObj.transform, false);
            RectTransform hudRect = playerHudGroup.AddComponent<RectTransform>();
            hudRect.anchorMin = Vector2.zero;
            hudRect.anchorMax = Vector2.one;
            hudRect.offsetMin = Vector2.zero;
            hudRect.offsetMax = Vector2.zero;
            playerHudGroup.AddComponent<HudSafeAreaPanel>();

            GameObject topBar = CreateStyledCard(playerHudGroup.transform, "TopBar", panelSprite, ColCream, ColNavy, 2f, 3f);
            RectTransform topRect = topBar.GetComponent<RectTransform>();
            topRect.anchorMin = new Vector2(0f, 1f);
            topRect.anchorMax = new Vector2(1f, 1f);
            topRect.pivot = new Vector2(0.5f, 1f);
            topRect.sizeDelta = new Vector2(-24f, 58f);
            topRect.anchoredPosition = new Vector2(0f, -10f);

            chestMgr.quizTitleText = CreateAnchoredText(topBar.transform, "QuizTitleText", "CHRONICA Eksplorasi 2D", 19, FontStyle.Bold, ColNavy, TextAnchor.MiddleLeft, new Vector2(0f, 0f), new Vector2(0.38f, 1f), new Vector2(18f, 0f), Vector2.zero, displayFont);
            chestMgr.timerText = CreateAnchoredText(topBar.transform, "TimerText", "10:00", 23, FontStyle.Bold, ColNavy, TextAnchor.MiddleCenter, new Vector2(0.38f, 0f), new Vector2(0.52f, 1f), Vector2.zero, Vector2.zero, monoFont);
            chestMgr.scoreText = CreateAnchoredText(topBar.transform, "ScoreText", "0 PTS", 19, FontStyle.Bold, ColCoral, TextAnchor.MiddleCenter, new Vector2(0.52f, 0f), new Vector2(0.67f, 1f), Vector2.zero, Vector2.zero, monoFont);
            chestMgr.progressText = CreateAnchoredText(topBar.transform, "ProgressText", "0/0 PETI", 17, FontStyle.Bold, ColMint, TextAnchor.MiddleCenter, new Vector2(0.67f, 0f), new Vector2(0.80f, 1f), Vector2.zero, Vector2.zero, monoFont);

            Button muteBtn = CreateStyledButton(topBar.transform, "MuteButton", "Audio: ON", panelSprite, ColYellow, ColNavy, 14, displayFont, out Text muteLabel, 2f, 2f);
            RectTransform muteRect = muteBtn.GetComponent<RectTransform>();
            muteRect.anchorMin = new Vector2(0.81f, 0.16f);
            muteRect.anchorMax = new Vector2(0.90f, 0.84f);
            muteRect.offsetMin = Vector2.zero;
            muteRect.offsetMax = Vector2.zero;
            chestMgr.muteButton = muteBtn;
            chestMgr.muteButtonText = muteLabel;

            Button exitBtn = CreateStyledButton(topBar.transform, "ExitButton", "Keluar", panelSprite, ColCoral, ColCreamSoft, 14, displayFont, out _, 2f, 2f);
            RectTransform exitRect = exitBtn.GetComponent<RectTransform>();
            exitRect.anchorMin = new Vector2(0.91f, 0.16f);
            exitRect.anchorMax = new Vector2(0.985f, 0.84f);
            exitRect.offsetMin = Vector2.zero;
            exitRect.offsetMax = Vector2.zero;
            chestMgr.exitButton = exitBtn;

            GameObject toastPanel = CreateStyledCard(playerHudGroup.transform, "ToastBanner", panelSprite, ColYellow, ColNavy, 2f, 3f);
            RectTransform toastRect = toastPanel.GetComponent<RectTransform>();
            toastRect.anchorMin = new Vector2(0.5f, 1f);
            toastRect.anchorMax = new Vector2(0.5f, 1f);
            toastRect.pivot = new Vector2(0.5f, 1f);
            toastRect.sizeDelta = new Vector2(640f, 44f);
            toastRect.anchoredPosition = new Vector2(0f, -88f);
            chestMgr.toastText = CreateUiText(toastPanel.transform, "ToastText", "", 16, FontStyle.Bold, ColNavy, TextAnchor.MiddleCenter, bodyBoldFont);
            toastPanel.SetActive(false);

            GameObject joyBg = CreateStyledCard(playerHudGroup.transform, "VirtualJoystick", panelSprite, new Color32(250, 246, 244, 175), ColNavy, 2f, 3f);
            RectTransform joyBgRect = joyBg.GetComponent<RectTransform>();
            joyBgRect.anchorMin = new Vector2(0f, 0f);
            joyBgRect.anchorMax = new Vector2(0f, 0f);
            joyBgRect.pivot = new Vector2(0f, 0f);
            joyBgRect.sizeDelta = new Vector2(152f, 152f);
            joyBgRect.anchoredPosition = new Vector2(88f, 64f);
            Image joyBgImage = joyBg.GetComponent<Image>();
            if (joyBgImage != null)
            {
                joyBgImage.raycastTarget = true;
                joyBgImage.raycastPadding = new Vector4(-28f, -28f, -28f, -28f);
            }

            GameObject joyHandle = CreateStyledCard(joyBg.transform, "Handle", panelSprite, ColCoral, ColNavy, 2f, 2f);
            RectTransform joyHandleRect = joyHandle.GetComponent<RectTransform>();
            joyHandleRect.anchorMin = new Vector2(0.5f, 0.5f);
            joyHandleRect.anchorMax = new Vector2(0.5f, 0.5f);
            joyHandleRect.sizeDelta = new Vector2(64f, 64f);
            joyHandleRect.anchoredPosition = Vector2.zero;
            Image joyHandleImage = joyHandle.GetComponent<Image>();
            if (joyHandleImage != null)
            {
                joyHandleImage.raycastTarget = false;
            }

            VirtualJoystick joy = joyBg.AddComponent<VirtualJoystick>();
            joy.background = joyBgRect;
            joy.handle = joyHandleRect;
            joy.handleRange = 46f;
            playerCtrl.virtualJoystick = joy;

            Button interactBtn = CreateStyledButton(playerHudGroup.transform, "InteractButton", "Dekati Peti", panelSprite, ColYellow, ColNavy, 19, displayFont, out Text interactLbl, 2.5f, 4f);
            RectTransform intRect = interactBtn.GetComponent<RectTransform>();
            intRect.anchorMin = new Vector2(1f, 0f);
            intRect.anchorMax = new Vector2(1f, 0f);
            intRect.pivot = new Vector2(1f, 0f);
            intRect.sizeDelta = new Vector2(200f, 74f);
            intRect.anchoredPosition = new Vector2(-88f, 92f);
            Image interactBgImage = interactBtn.GetComponent<Image>();
            if (interactBgImage != null)
            {
                interactBgImage.raycastPadding = new Vector4(-16f, -16f, -16f, -16f);
            }
            if (interactLbl != null)
            {
                interactLbl.raycastTarget = false;
            }
            playerCtrl.interactButton = interactBtn;
            playerCtrl.interactButtonText = interactLbl;

            // === HOST HUD GROUP (Hanya tombol BGM pojok kanan bawah saat role == "HOST") ===
            hostHudGroup = new GameObject("HostHudGroup");
            hostHudGroup.transform.SetParent(canvasObj.transform, false);
            RectTransform hostHudRect = hostHudGroup.AddComponent<RectTransform>();
            hostHudRect.anchorMin = Vector2.zero;
            hostHudRect.anchorMax = Vector2.one;
            hostHudRect.offsetMin = Vector2.zero;
            hostHudRect.offsetMax = Vector2.zero;

            Button hostMuteBtn = CreateStyledButton(hostHudGroup.transform, "HostMuteButton", "BGM: ON", panelSprite, ColCream, ColNavy, 14, displayFont, out Text hostMuteLabel, 2f, 3f);
            RectTransform hmRect = hostMuteBtn.GetComponent<RectTransform>();
            hmRect.anchorMin = new Vector2(1f, 0f);
            hmRect.anchorMax = new Vector2(1f, 0f);
            hmRect.pivot = new Vector2(1f, 0f);
            hmRect.sizeDelta = new Vector2(116f, 38f);
            hmRect.anchoredPosition = new Vector2(-16f, 16f);
            chestMgr.hostMuteButton = hostMuteBtn;
            chestMgr.hostMuteButtonText = hostMuteLabel;
            hostHudGroup.SetActive(false);

            // === MODAL SOAL PG A-D ===
            GameObject modal = CreateUiPanel(canvasObj.transform, "QuizModalPanel", panelSprite, new Color32(30, 27, 46, 210));
            RectTransform modalBgRect = modal.GetComponent<RectTransform>();
            modalBgRect.anchorMin = Vector2.zero;
            modalBgRect.anchorMax = Vector2.one;
            modalBgRect.offsetMin = Vector2.zero;
            modalBgRect.offsetMax = Vector2.zero;

            GameObject card = CreateStyledCard(modal.transform, "ModalCard", panelSprite, ColCream, ColNavy, 3f, 6f);
            RectTransform cardRect = card.GetComponent<RectTransform>();
            cardRect.anchorMin = new Vector2(0.5f, 0.5f);
            cardRect.anchorMax = new Vector2(0.5f, 0.5f);
            cardRect.sizeDelta = new Vector2(760f, 500f);
            cardRect.anchoredPosition = Vector2.zero;

            chestMgr.modalBadgeText = CreateAnchoredText(card.transform, "ModalBadge", "SOAL PETI", 15, FontStyle.Bold, ColCoral, TextAnchor.MiddleLeft, new Vector2(0f, 0.88f), new Vector2(0.65f, 0.97f), new Vector2(24f, 0f), Vector2.zero, displayFont);

            Button peekCloseBtn = CreateStyledButton(card.transform, "ClosePeekButton", "Tutup", panelSprite, ColSurfaceMuted, ColNavy, 14, bodyBoldFont, out _, 2f, 2f);
            RectTransform peekRect = peekCloseBtn.GetComponent<RectTransform>();
            peekRect.anchorMin = new Vector2(0.68f, 0.88f);
            peekRect.anchorMax = new Vector2(0.96f, 0.96f);
            peekRect.offsetMin = Vector2.zero;
            peekRect.offsetMax = Vector2.zero;
            chestMgr.closePeekButton = peekCloseBtn;

            chestMgr.questionBodyText = CreateAnchoredText(card.transform, "QuestionBody", "Pertanyaan...", 21, FontStyle.Bold, ColNavy, TextAnchor.UpperLeft, new Vector2(0f, 0.62f), new Vector2(1f, 0.86f), new Vector2(24f, 0f), new Vector2(-24f, 0f), bodyBoldFont);

            chestMgr.optionButtons = new Button[4];
            chestMgr.optionTexts = new Text[4];
            for (int i = 0; i < 4; i++)
            {
                float yMax = 0.58f - (i * 0.125f);
                float yMin = yMax - 0.105f;
                Button optBtn = CreateStyledButton(card.transform, "OptionBtn_" + i, "Opsi", panelSprite, ColCreamSoft, ColNavy, 17, bodyBoldFont, out Text optTxt, 2f, 3f);
                RectTransform oRect = optBtn.GetComponent<RectTransform>();
                oRect.anchorMin = new Vector2(0.04f, yMin);
                oRect.anchorMax = new Vector2(0.96f, yMax);
                oRect.offsetMin = Vector2.zero;
                oRect.offsetMax = Vector2.zero;
                optTxt.alignment = TextAnchor.MiddleLeft;
                optTxt.rectTransform.offsetMin = new Vector2(18f, 0f);
                chestMgr.optionButtons[i] = optBtn;
                chestMgr.optionTexts[i] = optTxt;
            }

            GameObject fbPanel = CreateStyledCard(card.transform, "FeedbackPanel", panelSprite, ColSurfaceMuted, ColNavy, 2f, 4f);
            RectTransform fbRect = fbPanel.GetComponent<RectTransform>();
            fbRect.anchorMin = new Vector2(0.03f, 0.03f);
            fbRect.anchorMax = new Vector2(0.97f, 0.60f);
            fbRect.offsetMin = Vector2.zero;
            fbRect.offsetMax = Vector2.zero;

            chestMgr.feedbackStatusText = CreateAnchoredText(fbPanel.transform, "Status", "JAWABAN BENAR!", 24, FontStyle.Bold, ColNavy, TextAnchor.MiddleLeft, new Vector2(0f, 0.72f), new Vector2(0.7f, 0.96f), new Vector2(20f, 0f), Vector2.zero, displayFont);
            chestMgr.feedbackPointsText = CreateAnchoredText(fbPanel.transform, "Points", "+1000 Poin", 24, FontStyle.Bold, ColCoral, TextAnchor.MiddleRight, new Vector2(0.7f, 0.72f), new Vector2(1f, 0.96f), Vector2.zero, new Vector2(-20f, 0f), displayFont);
            chestMgr.feedbackExplanationText = CreateAnchoredText(fbPanel.transform, "Explanation", "Pembahasan...", 16, FontStyle.Normal, ColNavy, TextAnchor.UpperLeft, new Vector2(0f, 0.25f), new Vector2(1f, 0.70f), new Vector2(20f, 0f), new Vector2(-20f, 0f), bodyFont);

            Button contBtn = CreateStyledButton(fbPanel.transform, "ContinueButton", "Lanjut Jelajah →", panelSprite, ColCoral, ColCreamSoft, 18, displayFont, out _, 2f, 3f);
            RectTransform contRect = contBtn.GetComponent<RectTransform>();
            contRect.anchorMin = new Vector2(0.62f, 0.05f);
            contRect.anchorMax = new Vector2(0.97f, 0.23f);
            contRect.offsetMin = Vector2.zero;
            contRect.offsetMax = Vector2.zero;
            chestMgr.feedbackContinueButton = contBtn;
            chestMgr.feedbackPanel = fbPanel;
            chestMgr.quizModalPanel = modal;

            GameObject endPanel = CreateUiPanel(canvasObj.transform, "SessionEndPanel", panelSprite, new Color32(30, 27, 46, 232));
            RectTransform endBgRect = endPanel.GetComponent<RectTransform>();
            endBgRect.anchorMin = Vector2.zero;
            endBgRect.anchorMax = Vector2.one;
            endBgRect.offsetMin = Vector2.zero;
            endBgRect.offsetMax = Vector2.zero;

            GameObject endCard = CreateStyledCard(endPanel.transform, "EndCard", panelSprite, ColCream, ColNavy, 3f, 6f);
            RectTransform endCardRect = endCard.GetComponent<RectTransform>();
            endCardRect.anchorMin = new Vector2(0.5f, 0.5f);
            endCardRect.anchorMax = new Vector2(0.5f, 0.5f);
            endCardRect.sizeDelta = new Vector2(540f, 310f);

            chestMgr.sessionEndTitleText = CreateAnchoredText(endCard.transform, "EndTitle", "EKSPLORASI SELESAI!", 28, FontStyle.Bold, ColCoral, TextAnchor.MiddleCenter, new Vector2(0f, 0.65f), new Vector2(1f, 0.92f), Vector2.zero, Vector2.zero, displayFont);
            chestMgr.sessionEndSummaryText = CreateAnchoredText(endCard.transform, "EndSummary", "Skor Akhir: 0", 20, FontStyle.Bold, ColNavy, TextAnchor.MiddleCenter, new Vector2(0.08f, 0.30f), new Vector2(0.92f, 0.64f), Vector2.zero, Vector2.zero, bodyBoldFont);

            Button endExitBtn = CreateStyledButton(endCard.transform, "EndExitBtn", "Lihat Podium & Evaluasi AI", panelSprite, ColCoral, ColCreamSoft, 18, displayFont, out _, 2f, 3f);
            RectTransform endBtnRect = endExitBtn.GetComponent<RectTransform>();
            endBtnRect.anchorMin = new Vector2(0.14f, 0.08f);
            endBtnRect.anchorMax = new Vector2(0.86f, 0.25f);
            endBtnRect.offsetMin = Vector2.zero;
            endBtnRect.offsetMax = Vector2.zero;
            chestMgr.sessionEndExitButton = endExitBtn;
            chestMgr.sessionEndPanel = endPanel;
        }

        private static GameObject CreateUiPanel(Transform parent, string name, Sprite sprite, Color color)
        {
            GameObject obj = new GameObject(name);
            obj.transform.SetParent(parent, false);
            Image img = obj.AddComponent<Image>();
            img.sprite = sprite;
            img.color = color;
            return obj;
        }

        private static GameObject CreateStyledCard(Transform parent, string name, Sprite sprite, Color bgColor, Color borderColor, float outlinePx, float shadowPx)
        {
            GameObject obj = CreateUiPanel(parent, name, sprite, bgColor);
            if (outlinePx > 0f)
            {
                Outline border = obj.AddComponent<Outline>();
                border.effectColor = borderColor;
                border.effectDistance = new Vector2(outlinePx, -outlinePx);
            }
            if (shadowPx > 0f)
            {
                Shadow sh = obj.AddComponent<Shadow>();
                sh.effectColor = borderColor;
                sh.effectDistance = new Vector2(shadowPx, -shadowPx);
            }
            return obj;
        }

        private static Button CreateStyledButton(Transform parent, string name, string text, Sprite sprite, Color bgColor, Color textColor, int fontSize, Font font, out Text labelOut, float outlinePx = 2f, float shadowPx = 3f)
        {
            GameObject obj = CreateStyledCard(parent, name, sprite, bgColor, ColNavy, outlinePx, shadowPx);
            Button btn = obj.AddComponent<Button>();
            labelOut = CreateUiText(obj.transform, "Label", text, fontSize, FontStyle.Bold, textColor, TextAnchor.MiddleCenter, font);
            return btn;
        }

        private static Text CreateUiText(Transform parent, string name, string text, int fontSize, FontStyle style, Color color, TextAnchor anchor, Font customFont = null)
        {
            GameObject obj = new GameObject(name);
            obj.transform.SetParent(parent, false);
            RectTransform rect = obj.AddComponent<RectTransform>();
            rect.anchorMin = Vector2.zero;
            rect.anchorMax = Vector2.one;
            rect.offsetMin = Vector2.zero;
            rect.offsetMax = Vector2.zero;

            Text t = obj.AddComponent<Text>();
            t.text = text;
            t.font = customFont != null ? customFont : GetBuiltinUiFont();
            t.fontSize = fontSize;
            t.fontStyle = style;
            t.color = color;
            t.alignment = anchor;
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.verticalOverflow = VerticalWrapMode.Truncate;
            return t;
        }

        private static Text CreateAnchoredText(Transform parent, string name, string text, int fontSize, FontStyle style, Color color, TextAnchor anchor, Vector2 aMin, Vector2 aMax, Vector2 oMin, Vector2 oMax, Font customFont = null)
        {
            Text t = CreateUiText(parent, name, text, fontSize, style, color, anchor, customFont);
            RectTransform rect = t.GetComponent<RectTransform>();
            rect.anchorMin = aMin;
            rect.anchorMax = aMax;
            rect.offsetMin = oMin;
            rect.offsetMax = oMax;
            return t;
        }

        private static Font GetDisplayFont()
        {
            Font f = AssetDatabase.LoadAssetAtPath<Font>(FontsDir + "/ChakraPetch-Bold.ttf");
            return f != null ? f : GetBuiltinUiFont();
        }

        private static Font GetMonoFont()
        {
            Font f = AssetDatabase.LoadAssetAtPath<Font>(FontsDir + "/JetBrainsMono-ExtraBold.ttf");
            return f != null ? f : GetDisplayFont();
        }

        private static Font GetBodyFont(bool bold)
        {
            string file = bold ? "/Inter-Bold.ttf" : "/Inter-Regular.ttf";
            Font f = AssetDatabase.LoadAssetAtPath<Font>(FontsDir + file);
            return f != null ? f : GetBuiltinUiFont();
        }

        private static Font GetBuiltinUiFont()
        {
            Font f = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            if (f == null) f = Resources.GetBuiltinResource<Font>("Arial.ttf");
            return f;
        }

        private static void ApplyWebGLProjectSettings()
        {
            PlayerSettings.companyName = "CHRONICA UPI";
            PlayerSettings.productName = "CHRONICA Exploration 2D";
            PlayerSettings.runInBackground = true;
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.decompressionFallback = false;
            PlayerSettings.WebGL.dataCaching = true;
            PlayerSettings.WebGL.template = "PROJECT:ChronicaExplore";
        }
    }
}
