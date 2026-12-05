using UnityEngine;
using UnityEngine.UI;

namespace Chronica.Exploration
{
    public class RemotePlayerAvatar : MonoBehaviour
    {
        public string playerId;
        public DualColorPaletteSwapper paletteSwapper;
        public Text nameLabel;

        private Vector3 targetWorldPos;
        private bool initialized;

        public void ApplyWorldState(WorldPlayerDto dto)
        {
            if (dto == null) return;
            playerId = !string.IsNullOrEmpty(dto.playerId) ? dto.playerId : dto.id;
            Vector3 nextPos = ChronicaCoords.ServerToUnity(dto.x, dto.y, 0f);
            nextPos.z = 0f;

            if (!initialized)
            {
                transform.position = nextPos;
                targetWorldPos = nextPos;
                initialized = true;
            }
            else
            {
                targetWorldPos = nextPos;
            }

            if (paletteSwapper != null)
            {
                if (!string.IsNullOrEmpty(dto.colorPaletteId))
                {
                    paletteSwapper.SetPalette(dto.colorPaletteId);
                }
                else if (!string.IsNullOrEmpty(dto.primaryColor) || !string.IsNullOrEmpty(dto.secondaryColor))
                {
                    paletteSwapper.SetPaletteColors(dto.primaryColor, dto.secondaryColor);
                }
                bool moving = dto.isMoving || dto.animState == "walk";
                paletteSwapper.SetMovementState(dto.dir, moving);
            }

            if (nameLabel != null)
            {
                nameLabel.text = string.IsNullOrEmpty(dto.nickname) ? "Pemain" : dto.nickname;
            }
        }

        private void Update()
        {
            if (!initialized) return;
            Vector3 lerped = Vector3.Lerp(transform.position, targetWorldPos, Time.deltaTime * 14f);
            lerped.z = 0f;
            transform.position = lerped;
        }
    }
}
