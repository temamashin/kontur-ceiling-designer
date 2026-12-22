const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const html=fs.readFileSync('04_app/measure.html','utf8');
const ids=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{selectedIndex:0}]));
let image;
const context={createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),putImageData:im=>image=im.data};
Object.assign(ids.room,{clientWidth:640,clientHeight:360,getContext:()=>context});
ids.power.value=75;ids.fov.value=88;ids.light.checked=true;
const env={window:{addEventListener(){}},document:{getElementById:id=>ids[id]},requestAnimationFrame:()=>1,setTimeout(){},clearTimeout(){}};
vm.runInNewContext(fs.readFileSync('04_app/interior.js','utf8').replace('return {walk,enter,set,refresh:schedule};','return {set,render,build,inside,clearance};')+';this.api=interior',env);
const api=env.api;
const shapes=[[[0,0],[4200,0],[4200,3500],[0,3500]],[[0,0],[6000,0],[6000,2200],[3300,2200],[3300,4500],[0,4500]],[[0,0],[6400,0],[6400,4500],[4200,4500],[4200,2500],[2200,2500],[2200,4500],[0,4500]],[[0,0],[3000,0],[0,4000]]];
for(const p of shapes){
 const s=api.build(p,2700);
 assert(api.inside(s,s.home.x,s.home.y));assert(api.clearance(s,s.home.x,s.home.y)>0);
 api.set(p,2700,true);api.render(true);
 assert(image.every((v,i)=>i%4!==3||v===255));
}
api.set(shapes[0],2700,true);
api.render(true);
if(process.argv[2])fs.writeFileSync(process.argv[2],image);
const before=image;
for(const name of ['finishType','lamps','paint','kelvin']){
 ids[name].selectedIndex=1;api.render(true);assert(image.some((v,i)=>v!==before[i]),name);ids[name].selectedIndex=0;
}
api.set(null);assert(ids.studio.hidden);console.log('PASS');

