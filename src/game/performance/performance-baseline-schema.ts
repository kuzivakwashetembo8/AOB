/** P0 preview-only, bounded diagnostic schema. No external storage dependency. */
export const DETAIL_RUNTIME_NUM=[
 "physics_player_steps","physics_player_step_ms","physics_traffic_steps","physics_traffic_step_ms",
 "physics_pedestrian_steps","physics_pedestrian_step_ms","physics_other_steps","physics_other_step_ms",
 "physics_player_query_ms","physics_player_queries",
 "traffic_sim_ms","pedestrian_sim_ms","walk_update_ms","traffic_view_ms","pedestrian_view_ms",
 "vegetation_ms","atmosphere_ms","traffic_ticks","pedestrian_ticks","walk_ticks",
 "over_1000ms","interval_sum_ms","interval_dropped","window_gaps",
 "surface_colliders","exterior_colliders","ground_colliders","shaft_colliders","upper_floor_colliders","roof_colliders","other_colliders",
 "planned_upper_floor_colliders","resident_floor_groups","pinned_floor_groups","floor_group_allocations","floor_group_releases","floor_topology_commits",
 "vehicle_hulls","pedestrian_active","pedestrian_pooled","pedestrian_skeletons","pedestrian_loaded","pedestrian_pending",
 "world_seed","weather_day","weather_minute","weather_coverage","layout_seed","traffic_seed",
 "building_detail_indices","building_skyline_indices","building_detail_blocks","building_resident_blocks",
 "building_prepared_blocks","building_block_builds","building_block_releases",
] as const;
export const DETAIL_RUNTIME_TEXT={
 weather_condition:["Clear","Partly Cloudy","Overcast","Rain","Thunderstorm"],
 actor_mode:["walk","fly","vehicle","machine"],
} as const;
export const STARTUP_STAGES=[
 "nh:bootstrap","nh:p0:atmosphere","nh:p0:module","city_build","tree_import","static_physics",
 "fleet_load","player_reese","player_ual","first_draw",
] as const;
export const FLEET_IDS=["cybertruck","temerario","revuelto","defender","bmw","rover","hilux","dodge"] as const;
export function isStartupStageId(id:unknown):boolean{
 if(typeof id!=="string")return false;
 if((STARTUP_STAGES as readonly string[]).includes(id))return true;
 const m=/^fleet:(import|materials|instance):([a-z]+)(?::(0|[1-9]\d?))?$/.exec(id);
 return !!m&&(FLEET_IDS as readonly string[]).includes(m[2]??"")&&
  (m[1]==="instance"?m[3]!==undefined&&Number(m[3])<32:m[3]===undefined);
}
export const STARTUP_RESOURCE_KEYS=["resource_count","network_observed","cache_or_worker","unknown","failed",
 "observed_transfer_bytes","observed_decoded_bytes"] as const;
export const STARTUP_RECORD_MAX=48;
