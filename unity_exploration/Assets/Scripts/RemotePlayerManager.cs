using System.Collections.Generic;
using UnityEngine;

namespace Chronica.Exploration
{
    public class RemotePlayerManager : MonoBehaviour
    {
        public RemotePlayerAvatar remotePlayerPrefab;
        public Transform playersParent;

        private readonly Dictionary<string, RemotePlayerAvatar> avatars = new Dictionary<string, RemotePlayerAvatar>();
        private readonly HashSet<string> seenIds = new HashSet<string>();
        private int lastLoggedPlayerCount = -1;
        private bool warnedMissingPrefab;

        public void ApplyWorldTick(WorldTickPayload tick, string localPlayerId)
        {
            if (tick == null || tick.players == null) return;

            if (remotePlayerPrefab == null)
            {
                if (!warnedMissingPrefab)
                {
                    warnedMissingPrefab = true;
                    Debug.LogWarning("[CHRONICA] RemotePlayerManager: remotePlayerPrefab kosong! Jalankan CHRONICA -> 1. Setup & Build Exploration Scene di Unity Editor.");
                }
                return;
            }

            seenIds.Clear();
            Transform parent = playersParent != null ? playersParent : transform;

            foreach (WorldPlayerDto dto in tick.players)
            {
                if (dto == null) continue;
                string pid = !string.IsNullOrEmpty(dto.playerId) ? dto.playerId : dto.id;
                if (string.IsNullOrEmpty(pid)) continue;
                if (!string.IsNullOrEmpty(localPlayerId) && pid == localPlayerId) continue;

                seenIds.Add(pid);

                if (!avatars.TryGetValue(pid, out RemotePlayerAvatar avatar) || avatar == null)
                {
                    Vector3 spawnPos = ChronicaCoords.ServerToUnity(dto.x, dto.y, 0f);
                    spawnPos.z = 0f;
                    avatar = Instantiate(remotePlayerPrefab, spawnPos, Quaternion.identity, parent);
                    avatar.name = "RemotePlayer_" + (string.IsNullOrEmpty(dto.nickname) ? pid : dto.nickname);
                    avatars[pid] = avatar;
                }

                avatar.gameObject.SetActive(dto.isConnected);
                avatar.ApplyWorldState(dto);
            }

            List<string> toRemove = null;
            foreach (var kv in avatars)
            {
                if (!seenIds.Contains(kv.Key))
                {
                    if (toRemove == null) toRemove = new List<string>();
                    toRemove.Add(kv.Key);
                }
            }

            if (toRemove != null)
            {
                foreach (string id in toRemove)
                {
                    if (avatars[id] != null) Destroy(avatars[id].gameObject);
                    avatars.Remove(id);
                }
            }

            if (avatars.Count != lastLoggedPlayerCount)
            {
                lastLoggedPlayerCount = avatars.Count;
                Debug.Log("[CHRONICA] RemotePlayerManager aktif: " + avatars.Count + " pemain/bot di peta.");
            }
        }

        public Transform GetPlayerTransform(string playerId)
        {
            if (string.IsNullOrEmpty(playerId)) return null;
            if (avatars.TryGetValue(playerId, out RemotePlayerAvatar avatar) && avatar != null)
            {
                return avatar.transform;
            }
            return null;
        }
    }
}
