using System;
using UnityEngine;

namespace Chronica.Exploration
{
    public static class ChronicaCoords
    {
        public const float WorldWidthPx = 2400f;
        public const float WorldHeightPx = 1440f;
        public const float PixelsPerUnit = 32f;
        public const float WorldWidthUnits = WorldWidthPx / PixelsPerUnit;   // 75f
        public const float WorldHeightUnits = WorldHeightPx / PixelsPerUnit; // 45f

        // Lapangan rumput berpohon di luar pagar pembatas (menghilangkan latar hitam saat kamera digeser/zoom)
        public const float OuterMarginUnits = 14f;
        public const float OuterMinX = -OuterMarginUnits;                    // -14f
        public const float OuterMaxX = WorldWidthUnits + OuterMarginUnits;   //  89f
        public const float OuterMinY = -OuterMarginUnits;                    // -14f
        public const float OuterMaxY = WorldHeightUnits + OuterMarginUnits;  //  59f

        // 35 titik anchor tetap peta 2400x1440 (sinkron 1:1 dengan src/game/exploreEngine.js)
        public static readonly Vector2[] AnchorCoordsPx = new Vector2[]
        {
            new Vector2(240f, 225f), new Vector2(465f, 210f), new Vector2(705f, 255f), new Vector2(960f, 210f),
            new Vector2(1200f, 195f), new Vector2(1440f, 210f), new Vector2(1710f, 240f), new Vector2(1965f, 210f),
            new Vector2(2175f, 255f), new Vector2(225f, 465f), new Vector2(510f, 450f), new Vector2(780f, 480f),
            new Vector2(1035f, 435f), new Vector2(1365f, 435f), new Vector2(1635f, 465f), new Vector2(1920f, 450f),
            new Vector2(2190f, 495f), new Vector2(255f, 720f), new Vector2(540f, 705f), new Vector2(810f, 735f),
            new Vector2(1590f, 735f), new Vector2(1875f, 705f), new Vector2(2160f, 735f), new Vector2(165f, 990f),
            new Vector2(488f, 885f), new Vector2(810f, 990f), new Vector2(1065f, 1005f), new Vector2(1335f, 1005f),
            new Vector2(1620f, 975f), new Vector2(1905f, 990f), new Vector2(2175f, 975f), new Vector2(360f, 1298f),
            new Vector2(780f, 1290f), new Vector2(1200f, 1230f), new Vector2(1710f, 1230f)
        };

        public static Vector3 ServerToUnity(float sx, float sy, float z = 0f)
        {
            return new Vector3(sx / PixelsPerUnit, (WorldHeightPx - sy) / PixelsPerUnit, z);
        }

        public static Vector2 UnityToServer(Vector3 unityPos)
        {
            float sx = Mathf.Clamp(unityPos.x * PixelsPerUnit, 0f, WorldWidthPx);
            float sy = Mathf.Clamp(WorldHeightPx - (unityPos.y * PixelsPerUnit), 0f, WorldHeightPx);
            return new Vector2(Mathf.Round(sx), Mathf.Round(sy));
        }
    }

    [Serializable]
    public class ChestAnchorDto
    {
        public string chestId;
        public int anchorIndex;
        public float x;
        public float y;
    }

    [Serializable]
    public class InitSessionPayload
    {
        public string role; // "PLAYER" | "HOST"
        public string pin;
        public string playerId;
        public string nickname;
        public string primaryColor;
        public string secondaryColor;
        public string quizTitle;
        public int totalQuestions;
        public int durationSec;
        public double startTimeMs;
        public double endsAt;
        public bool isSolo;
        public bool waitingLobby;
        public ChestAnchorDto[] chests;
        public WorldPlayerDto[] initialPlayers;
    }

    [Serializable]
    public class HostChestUpdatePayload
    {
        public string pin;
        public string chestId;
        public int anchorIndex;
        public string state;
        public bool isCorrect;
        public string playerId;
    }

    [Serializable]
    public class ExternalHostInputDto
    {
        public float x;
        public float y;
    }

    [Serializable]
    public class WorldPlayerDto
    {
        public string id;
        public string playerId;
        public string nickname;
        public string colorPaletteId;
        public string primaryColor;
        public string secondaryColor;
        public float x;
        public float y;
        public string dir;
        public string animState;
        public bool isMoving;
        public bool isConnected;
    }

    [Serializable]
    public class WorldTickPayload
    {
        public string pin;
        public double serverTimeMs;
        public double endsAt;
        public WorldPlayerDto[] players;
    }

    [Serializable]
    public class ChestOptionsDto
    {
        public string A;
        public string B;
        public string C;
        public string D;
    }

    [Serializable]
    public class ChestQuestionDto
    {
        public string id;
        public string questionText;
        public ChestOptionsDto options;
    }

    [Serializable]
    public class ChestQuestionPayload
    {
        public bool ok;
        public string message;
        public string chestId;
        public int anchorIndex;
        public string state;
        public ChestQuestionDto question;
    }

    [Serializable]
    public class ChestClosedPayload
    {
        public bool ok;
        public string chestId;
        public string state;
    }

    [Serializable]
    public class ChestResultPayload
    {
        public bool ok;
        public string message;
        public string chestId;
        public string state;
        public string selectedOption;
        public bool isCorrect;
        public string correctOption;
        public string explanation;
        public int pointsAwarded;
        public int totalScore;
        public int solvedCount;
        public int totalQuestions;
        public bool allSolved;
    }

    [Serializable]
    public class SessionEndedPayload
    {
        public string pin;
        public string quizTitle;
        public bool endedByHost;
        public string message;
        public int totalQuestions;
    }

    [Serializable]
    public class ConnectionErrorPayload
    {
        public string message;
    }
}
