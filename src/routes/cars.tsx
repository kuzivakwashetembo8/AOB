/** Direct gallery route for the North Heights source-GLB fleet. */
import {createFileRoute} from "@tanstack/react-router";
import {pageHead} from "@/lib/page-head";
import {VehicleGalleryPage} from "./vehicles";

export const Route=createFileRoute("/cars")({
 head:()=>pageHead("Cars | GTD","Inspect the eight North Heights traffic models."),
 component:VehicleGalleryPage
});
