// Recompute fixed bounce from the furnished export, including the corrected
// angled joinery. Keep movable props out of the permanent shadow texture.
import fs from 'node:fs';
import {join} from 'node:path';
const [input,folder]=process.argv.slice(2);
for(const pass of ['day','evening']){
 const cfg=JSON.parse(fs.readFileSync(join(input,pass+'.json')));
 cfg.samples=40;
 cfg.receivers.push('Joinery siding','Joinery plaster','Floor • Veranda floor',
  'Steps floor','Floor • Veranda brick','Steps brick','Joinery brick');
 cfg.ignorePrefixes.push('Furniture ');
 cfg.colors={'Lime plaster':[.68,.61,.52],'wooden_floor_02':[.33,.18,.09],
  Millwork:[.79,.75,.7],'Stained fir':[.22,.105,.064],'brick_wall_001':[.2,.075,.036]};
 for(const lamp of cfg.lights){
  const [x,y]=lamp.xyz;
  const porch=y<0&&Math.abs(x)<1;
  if(porch)lamp.xyz[1]=-.26;
  lamp.size=porch?.13:Math.max(.18,lamp.size);
  lamp.kind='disk';
  lamp.rgb=pass==='day'?[1,.68,.44]:[1,.51,.25];
  lamp.watts*=porch?(cfg.evening?2.6:.4):cfg.evening?1.12:.74;
 }
 fs.writeFileSync(join(folder,pass+'.json'),JSON.stringify(cfg));
}
