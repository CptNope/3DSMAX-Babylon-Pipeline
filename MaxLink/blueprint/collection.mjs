// Standalone, floor-centered delivery copies for the editor and public library.
import fs from 'node:fs';
import {join} from 'node:path';
import {Document} from '@gltf-transform/core';
import {copyToDocument,transformPrimitive} from '@gltf-transform/functions';
import {Matrix4} from 'three';
import validator from 'gltf-validator';

const labels={
 fan:['Walnut ceiling fan','Lighting','five blade paddle motor globe light'],
 swing:['Brass reading light','Lighting','adjustable swing arm shade bedroom sconce'],
 spot:['Recessed downlight','Lighting','ceiling spot diffuser round trim'],
 roll:['Nickel paper holder','Bath','toilet tissue bathroom wall roll'],
 wc:['Wall mounted toilet','Bath','floating ceramic bathroom porcelain WC'],
 towel:['Hand towel rail','Bath','bathroom folded cotton towel rack'],
 riser:['Rain shower set','Bath','bathroom rail hand spray riser mixer'],
 rug:['Bound woven rug','Decor','wool carpet natural linen living room textile'],
 lantern:['Carriage lantern','Lighting','exterior porch outdoor lamp bronze wall'],
 porchlight:['Bell sconce','Lighting','outdoor garage wall porch lamp'],
 washer:['Front load washer','Appliances','washing machine laundry'],
 dresser:['Oak dresser','Furniture','sideboard credenza cabinet drawers'],
 citrus:['Citrus centerpiece','Decor','fruit bowl oranges dining kitchen'],
 range:['Steel gas range','Appliances','kitchen stove cooktop oven'],
 fridge:['Brushed steel refrigerator','Appliances','kitchen fridge freezer'],
 pendant:['Pleated pendant','Lighting','kitchen dining ribbed paper lantern'],
 sofa:['Linen sofa','Furniture','seat couch three seater lounge'],
 wicker:['Wicker porch chair','Furniture','patio rattan armchair'],
 fig:['Fiddle leaf fig','Plants','tree greenery pot'],
 snake:['Snake plant','Plants','pot foliage succulent'],
 guest:['Sage oak bed','Furniture','bedroom guest linen'],
 platform:['Walnut platform bed','Furniture','bedroom slats stripe'],
 stoneware:['Stoneware trio','Decor','ceramic vase pottery'],
 bedside:['Oak nightstand','Furniture','bedside cabinet drawer'],
 glasslamp:['Glass bedside lamp','Lighting','table shade bedroom'],
 floorlamp:['Bronze floor lamp','Lighting','reading shade standing'],
 suv:['Blue SUV','Transport','car vehicle garage crossover'],
 rocker:['Oak rocker','Furniture','chair patio porch rocking'],
 reading:['Linen armchair','Furniture','seat lounge textile'],
 woodstove:['Iron stove','Fixtures','fireplace heater wood'],
 logbasket:['Log basket','Decor','willow wood hearth'],
 sconce:['Bronze sconce','Lighting','lamp wall'],
 schoolhouse:['Schoolhouse light','Lighting','lamp ceiling'],
 clawtub:['Clawfoot tub','Bath','bathroom freestanding'],
 alcovetub:['Alcove bathtub','Bath','washroom built in'],
 pedsink:['Pedestal sink','Bath','basin bathroom tap'],
 toilet2pc:['Two-piece toilet','Bath','ceramic WC bathroom']
};
export async function collection(doc,io,folder,catalog,assemblies,libraryOnly){
 const entries={};
 for(const [key,label] of Object.entries(labels)){
  const original=libraryOnly.get(key);
  const spec=catalog[key],mesh=original?.mesh??doc.getRoot().listMeshes().find(m=>m.getName()===spec.name);
  const file='bp-'+key;
  const dims=[spec.placements[0][4],spec.placements[0][6],spec.placements[0][5]];
  const target=new Document(),scene=target.createScene();
  const parts=assemblies.get(key)??[mesh];
  const copies=copyToDocument(target,original?.src??doc,parts);
  for(const part of parts){
   const copy=copies.get(part);
   if(!assemblies.has(key)){
    const p=copy.listPrimitives()[0],a=p.getAttribute('POSITION');
    const min=a.getMin([]),max=a.getMax([]);
    const scale=dims.map((v,i)=>v*.0254/(max[i]-min[i]));
    const t=new Matrix4().makeScale(...scale).multiply(new Matrix4().makeTranslation(
      -(min[0]+max[0])/2,-min[1],-(min[2]+max[2])/2));
    transformPrimitive(p,t.toArray());
   }
   scene.addChild(target.createNode(part===mesh?file:part.getName()).setMesh(copy));
  }
  const buf=target.createBuffer();
  for(const attr of target.getRoot().listAccessors())attr.setBuffer(buf);
  for(const b of target.getRoot().listBuffers())if(b!==buf)b.dispose();
  target.getRoot().getAsset().copyright='Jeremy Anderson · MaxLink Blueprint House · CC BY-SA 4.0 · https://creativecommons.org/licenses/by-sa/4.0/';
  const bytes=await io.writeBinary(target);
  const report=await validator.validateBytes(bytes);
  if(report.issues.numErrors)throw Error(file+JSON.stringify(report.issues.messages.slice(0,2)));
  fs.writeFileSync(join(folder,'vendor',file+'.glb'),bytes);
  entries[file]=[...label,Math.round(dims[0]*2.54)+' × '+Math.round(dims[2]*2.54)+' × '+Math.round(dims[1]*2.54)+' cm'];
 }
 fs.writeFileSync(join(folder,'vendor','blueprint.js'),'const blueprintModels='+JSON.stringify(entries)+';\n');
}
