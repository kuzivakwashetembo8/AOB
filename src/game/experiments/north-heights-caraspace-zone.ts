import { NORTH_HEIGHTS_FINCH_HEADQUARTERS_001 } from "./north-heights-finch-hq-001";

export const CARASPACE_ZONE = {
  block: NORTH_HEIGHTS_FINCH_HEADQUARTERS_001.blockId,
  minX: 0, maxX: 64, minZ: -128, maxZ: -64,
  spawn: { x: 7, z: -40 },
  headquarters: NORTH_HEIGHTS_FINCH_HEADQUARTERS_001.position,
  entrance: NORTH_HEIGHTS_FINCH_HEADQUARTERS_001.entrance,
} as const;

export function isInsideCaraspaceZone({ x, z }: { x: number; z: number }): boolean {
  return x >= CARASPACE_ZONE.minX && x <= CARASPACE_ZONE.maxX &&
    z >= CARASPACE_ZONE.minZ && z <= CARASPACE_ZONE.maxZ;
}
