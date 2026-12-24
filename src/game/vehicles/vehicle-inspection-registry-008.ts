/** Final eight-car ambient fleet, pending owner visual acceptance. */
import {FLEET_VEHICLES,type FleetVehicle} from "./nh-fleet-vehicles";
export type GalleryVehicle008=FleetVehicle&{status:string;note:string;paint:string};
export const GALLERY_VEHICLES_008:readonly GalleryVehicle008[]=FLEET_VEHICLES.map(model=>({
 ...model,status:"VISUAL REVIEW",
 note:"Original source GLB · "+(model.sourceWheelNodes.length?"four source wheel assemblies mapped":"TEMPORARY: fused wheels static; dedicated rigging pending")+" · visual fidelity baseline",
 paint:model.paints[0]!,
}));
export type GalleryVehicleId008=GalleryVehicle008["id"];
export function galleryVehicleAt008(index:number):GalleryVehicle008{
 const count=GALLERY_VEHICLES_008.length;
 return GALLERY_VEHICLES_008[((index%count)+count)%count]!;
}
