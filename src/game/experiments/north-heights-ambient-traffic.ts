/** Applied at district startup. Ambient populations are independent of
 * authored characters/missions, which retain an explicit opt-in. */
export const NORTH_HEIGHTS_AMBIENT_TRAFFIC: Readonly<{
  vehicles: boolean;
  pedestrians: boolean;
}> = {
  vehicles: true,
  pedestrians: true,
};
export const NORTH_HEIGHTS_SCRIPTED_NPCS=false;

export function northHeightsTrafficFeatures(traffic = NORTH_HEIGHTS_AMBIENT_TRAFFIC,
  scripted:boolean=NORTH_HEIGHTS_SCRIPTED_NPCS) {
  return {
    ...traffic,
    finch: scripted && traffic.pedestrians,
    dianeMission: scripted && traffic.vehicles && traffic.pedestrians,
  };
}
