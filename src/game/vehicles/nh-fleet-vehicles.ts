/** Final North Heights ambient fleet. Dimensions derived from the source-fit GLBs;
 * lengths use selected approximate road-scale references, not manufacturer-certified data.
 * Paint variants are restricted to the GLBs' Fleet_Paint_* materials. */
export type FleetVehicle=Readonly<{
 id:string;name:string;asset:string;length:number;width:number;height:number;
 wheelbase:number;track:number;radii:readonly number[];paints:readonly string[];
 sourceBytes:number;bytes:number;sha256:string;triangles:number;
}>;
export const FLEET_VEHICLES:readonly FleetVehicle[]=[
 {"id":"cybertruck","name":"Cybertruck","asset":"/GLBs/Cars/AOB_Cybertruck.glb","length":5.68,"width":2.7218,"height":2.0474,"wheelbase":3.6426,"track":1.8722,"radii":[0.4524,0.4524,0.4524,0.4524],"paints":["#BFC3C7"],"sourceBytes":3365516,"bytes":730208,"sha256":"ab1bae3fe9c12f075b18db9536f9b4bff0e78545fa02fa59d289c32ac5dac175","triangles":28640},
 {"id":"temerario","name":"Lamborghini Temerario","asset":"/GLBs/Cars/AOB_Lamborghini_Temerario.glb","length":4.71,"width":2.2481,"height":1.2162,"wheelbase":2.661,"track":1.7042,"radii":[0.3428,0.3428,0.3623,0.3623],"paints":["#275CBE","#B5BDCA","#E5A42B","#B62937","#282D32"],"sourceBytes":4451872,"bytes":965088,"sha256":"5cb068ae29ef73412da84ae78410bf7e3dac1ff0fd8787034c0887116abe7614","triangles":29894},
 {"id":"revuelto","name":"Lamborghini Revuelto","asset":"/GLBs/Cars/AOB_Lamborghini_Revuelto.glb","length":4.95,"width":2.2724,"height":1.1311,"wheelbase":2.7827,"track":1.7058,"radii":[0.3427,0.3427,0.3427,0.3427],"paints":["#EC701D","#E0C442","#CC303D","#C6D0D2","#55754C"],"sourceBytes":3074620,"bytes":1781020,"sha256":"a945cee79db5f57a355de233131ee144a4842b42dfbf368c06510d8afe8e7e3a","triangles":86114},
 {"id":"defender","name":"Land Rover Defender","asset":"/GLBs/Cars/AOB_Land_Rover.glb","length":5.02,"width":2.2831,"height":2.0882,"wheelbase":3.0676,"track":1.8759,"radii":[0.456,0.456,0.456,0.456],"paints":["#E1E0D7","#677B67","#9AA1A5","#7C7868","#313B46"],"sourceBytes":426228,"bytes":347372,"sha256":"9f02b7400a702dd38815f3f9a0f85633f4ff4f86fe8af55a75bc51611dddf920","triangles":11498},
 {"id":"bmw","name":"BMW M4 Competition","asset":"/GLBs/Cars/AOB_BMW_M4_Competition.glb","length":4.79,"width":2.0834,"height":1.423,"wheelbase":2.854,"track":1.5776,"radii":[0.3627,0.3627,0.3711,0.3711],"paints":["#DADBDC","#5C748D","#AEB4BA","#934348","#496951"],"sourceBytes":1928276,"bytes":990740,"sha256":"416683075b168cf5df275fec33c69daf07838f12f5316f2f3b045727eb18a047","triangles":37388},
 {"id":"rover","name":"Range Rover Sport 2018","asset":"/GLBs/Cars/AOB_Range_Rover_Sport_2018.glb","length":4.88,"width":2.1765,"height":1.8111,"wheelbase":2.9439,"track":1.5926,"radii":[0.412,0.412,0.412,0.412],"paints":["#20282C","#B9C4C3","#DAD9D1","#647350","#536378"],"sourceBytes":1570384,"bytes":952308,"sha256":"2db6e2d9c0e3bd4113380dbd1f10167d40f3135a53a4307d68dad86cc4535459","triangles":31997},
 {"id":"hilux","name":"Toyota Hilux","asset":"/GLBs/Cars/AOB_Toyota_Hilux.glb","length":5.33,"width":2.2858,"height":1.9205,"wheelbase":3.045,"track":1.6319,"radii":[0.4357,0.4357,0.4357,0.4357],"paints":["#D8DAD8","#9B9B9E","#555F71","#896B51","#738271"],"sourceBytes":323576,"bytes":306184,"sha256":"60bd568ea1a8285c12380d540bb0f837b26a584a5f8f144dcb6b45fa6a0babaa","triangles":10494},
 {"id":"dodge","name":"Dodge HP","asset":"/GLBs/Cars/AOB_Dodge_HP.glb","length":5.1,"width":2.3883,"height":1.7753,"wheelbase":2.9961,"track":1.7405,"radii":[0.3928,0.3928,0.3928,0.3928],"paints":["#24669C","#B0483A","#538071","#D9CFB2","#86754B"],"sourceBytes":1954504,"bytes":679208,"sha256":"cd229f8cff904eb6f5d11fc7510c60b0b6da3c6dc642be9983a50b9e3cda2c72","triangles":21996},
];
export function fleetVehicle(id:string):FleetVehicle|undefined{
 return FLEET_VEHICLES.find(m=>m.id===id);
}
export function fleetPaint(model:FleetVehicle,agentId:string):string{
 let h=2166136261;
 for(const c of agentId+":"+model.id)h=Math.imul(h^c.charCodeAt(0),16777619);
 return model.paints[(h>>>0)%model.paints.length]!;
}
