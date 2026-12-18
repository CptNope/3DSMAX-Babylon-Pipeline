import * as T from 'three';

// Coordinates in inches from the centre of the tray. +Z is the tiled end.
export function wetroom({add,mesh,box,rod,curve,round,steel,finish,cream}){
 const glass=finish('Shower screen',0xc3d6dc,.09).setAlphaMode('BLEND')
   .setBaseColorFactor([.81,.89,.91,.065]).setDoubleSided(true);
 const edge=finish('Glass edge',0x778976,.42).setAlphaMode('BLEND')
   .setExtras({maxLinkGlass:'light'}).setBaseColorFactor([.18,.22,.17,.19]);
 const clips=[],edges=[],panes=[];
 // One optical interface per sheet. A second alpha-blended face would
 // double the tint at the exposed edge and obscure the hand spray.
 for(const [x,z,w,yaw] of [[17.55,7.1,20.2,Math.PI/2],[-8.94,-17.46,17.42,0]]){
  const orient=g=>g.rotateY(yaw).translate(x,.54,z);
  panes.push(orient(new T.PlaneGeometry(w,81).translate(0,40.5,0)));
  edges.push(orient(box(.095,81,.25,w/2,40.5,0)),orient(box(w,.1,.32,0,81,0)));
  for(const y of [17,55]){
   clips.push(orient(box(1.2,2,.57,.6-w/2,y,0,.07)),
    orient(rod([1-w/2,y,-.32],[1-w/2,y,.32],.17)));
  }
 }
 // Small edge pull on the entry side, leaving the centre open.
 clips.push(box(2.8,.6,1.55,-1.64,40,-17.46,.15));
 add('Main bath Shower',43.1,212.96,120.26,0,mesh(steel,...clips),mesh(glass,...panes),mesh(edge,...edges));
 const pan=finish('Cast shower pan',0xf0e6d4,.52);
 add('Main bath Shower tray',43.1,212.96,120.26,0,
   mesh(pan,box(35.54,.52,35.44,0,.26,0,.15),box(11.8,.08,9.8,0,.55,0,.038)),
   mesh(finish('Drain recess',0xbfb5a1,.62),box(12,.055,10,0,.531,0)));
 const grout=finish('Pearl grout',0xbeb7aa,.94);
 add('Main bath Shower tile joints',43.1,195.66,120.5,0,
   mesh(grout,box(35.6,82,.08,0,41,0),box(.08,82,34.6,-17.68,41,-17.3)));
 // Concealed supply, rectangular overhead rose and small hand spray.
 const rose=[box(9.6,.52,7.6,0,78,-8,.13),rod([0,78.2,-8],[0,81,-8],.45),
   curve([[0,80.8,-8],[0,82,-8],[0,83,-7],[0,83,-5],[0,83,0]],.46),
   box(1.52,10.4,1.06,0,44.6,-2.8,.23),rod([0,41,0],[0,41,-2.9],.57),
   rod([3,37,-.02],[3,37,-1.9],.6)];
 const hose=curve([[3,37,-1.88],[3,27,-2.4],[2.72,21.1,-2.65],[1.6,20,-2.75],
   [.3,21.1,-2.7],[0,26,-2.8],[0,39.6,-2.8]],.155);
 const spray=[];
 for(let i=-4;i<=4;i++)for(let j=-3;j<=3;j++)spray.push(round(.091,.09,.077,i,77.73,-8+j,6));
 add('Main bath Shower fittings',43.1,195.76,120.26,0,
   mesh(steel,...rose,hose),mesh(finish('Spray nozzles',0x544d48,.63),...spray));

 // The hand towel falls from a round ring. Model both drops together
 // with a continuous return over the lower bar and eased, rippled hems.
 const ring=new T.TorusGeometry(4.12,.17,8,56).translate(0,0,0);
 const support=mesh(steel,ring,rod([0,4.12,-3.15],[0,4.12,.32],.49),
  rod([0,4.12,-3.16],[0,4.12,-2.87],1.07,1.07,24));
 const cloth=new T.PlaneGeometry(2,2,32,40),a=cloth.attributes.position;
 for(let i=0;i<a.count;i++){
  const u=a.getX(i),v=a.getY(i),t=Math.abs(v),s=Math.sign(v);
  const half=1.57+5.2*t**.56,fold=.66*Math.sin(4.5*u+3*t)+.22*Math.cos(9*u-2*t);
  const x=half*u-1.8*t;
  const y=-3.43+.56*u*u-t*(s>0?26:21)+.2*Math.sin(6*u)*t;
  const z=s*(.57+.34*t)*Math.min(1,t*20)+fold*(.64+t*.62)+.84*t;
  a.setXYZ(i,x,y,z);
 }
 cloth.computeVertexNormals();
 const cotton=cream.clone().setName('Terry cotton').setDoubleSided(true).setBaseColorFactor([1,.72,.43,1]);
 add('Main bath Towel',27.85,281.8,180.1,Math.PI/2,mesh(cotton,cloth),support);
}
