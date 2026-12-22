// Perspective renderer. World coordinates are metres, Z points up.
const interior=(()=>{
 const el=id=>document.getElementById(id);
 const canvas=el('room'),map=el('map'),ctx=canvas.getContext('2d');
 const {sin,cos,min,max,abs,hypot,floor,exp}=Math;
 let scene,cam,signature='',timer,frame,drag;
 const frac=v=>v-floor(v);
 function intersect(s,x,y,dx,dy){
   let t=Infinity,wall=null,u=0;
   for(const e of s.edges){
     const det=dx*e.dy-dy*e.dx;
     if(abs(det)<1e-10)continue;
     const a=e.x-x,b=e.y-y;
     const depth=(a*e.dy-b*e.dx)/det;
     if(depth<=0||depth>=t)continue;
     const k=(a*dy-b*dx)/det;
     if(k>=-1e-8&&k<=1.00000001){t=depth;wall=e;u=k}
   }
   return {t,wall,u};
 }
 function inside(s,x,y){
   let odd=false;
   for(const e of s.edges){
     if((e.y>y)!==(e.y+e.dy>y)&&x<e.x+e.dx*(y-e.y)/e.dy)odd=!odd;
   }
   return odd;
 }
 function clearance(s,x,y){
   let d=Infinity;
   for(const e of s.edges){
     const a=x-e.x,b=y-e.y;
     const t=max(0,min(1,(a*e.dx+b*e.dy)/(e.len*e.len)));
     d=min(d,(a-t*e.dx)**2+(b-t*e.dy)**2);
   }
   return Math.sqrt(d);
 }
 function build(points,h){
   const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
   const w=(max(...xs)-min(...xs))/1000,d=(max(...ys)-min(...ys))/1000;
   const p=points.map(([x,y])=>[(x-min(...xs))/1000,(y-min(...ys))/1000]);
   const edges=p.map(([x,y],i)=>{
     const [a,b]=p[(i+1)%p.length],dx=a-x,dy=b-y;
     return {x,y,dx,dy,len:hypot(dx,dy),i};
   }).filter(e=>e.len>1e-7);
   const s={p,w,d,h:h/1000,edges,scale:min(152/w,112/d)};
   // Find a point safely inside even when a concave polygon's centroid is outside.
   let best=0;
   for(let i=1;i<24;i++)for(let j=1;j<24;j++){
     const x=w*i/24,y=d*j/24;
     if(!inside(s,x,y))continue;
     const dist=clearance(s,x,y);
     if(dist>best){best=dist;s.home={x,y}}
   }
   if(!s.home)return null;
   const {x,y}=s.home;
   let depth=0,angle=0;
   for(let i=0;i<48;i++){
     const a=i*Math.PI/24,t=intersect(s,x,y,cos(a),sin(a)).t;
     if(isFinite(t)&&t>depth){depth=t;angle=a}
   }
   const back=intersect(s,x,y,-cos(angle),-sin(angle)).t;
   const offset=min(best*.78,back*.65);
   s.home={x:x-offset*cos(angle),y:y-offset*sin(angle),yaw:angle,pitch:.24};
   s.sx=w/max(1,min(8,Math.round(w/1.65)));
   s.sy=d/max(1,min(8,Math.round(d/1.65)));
   return s;
 }
 function drawMap(){
   const {p,w,d,scale}=scene;
   const project=([x,y])=>[90+(x-w/2)*scale,70+(y-d/2)*scale];
   const [x,y]=project([cam.x,cam.y]);
   map.innerHTML='<polygon fill="#3e6573" stroke="#a2e8de" stroke-width="2" points="'+p.map(project).join(' ')+'"/>'+
    '<g transform="translate('+x+' '+y+') rotate('+(cam.yaw*180/Math.PI)+')"><path d="M0 0 L23 -13 L23 13Z" fill="#ffdb8d" opacity=".6"/><circle r="5" fill="#fff"/></g>';
 }
 const finishes=[[240,238,231],[234,232,224],[221,231,236],[69,77,85]];
 const paints=[[217,205,190],[145,162,143],[161,168,174],[185,119,96]];
 const tones=[[1,.81,.56],[1,.96,.89],[.82,.92,1]];
 function render(quick=false,exporting=false){
   if(!scene||canvas.clientWidth===0)return;
   const s=scene;
   const width=exporting?1600:quick?256:min(1120,max(480,Math.round(canvas.clientWidth*1.3)));
   const height=Math.round(width*canvas.clientHeight/(canvas.clientWidth||1))||Math.round(width*.5625);
   canvas.width=width;canvas.height=height;

   const type=el('finishType').selectedIndex,material=finishes[type],paint=paints[el('paint').selectedIndex];
   const tone=tones[el('kelvin').selectedIndex],power=el('power').value/100;
   const design=typeof layout!=='undefined'?layout.room:null;
   const profiles=design?.valid?design.walls:[];
   const fixtures=design?.valid?design.items.filter(o=>layout.allowed(design.points,o)).map(o=>{
     const [x,y]=o.a.map(v=>v/1000),dx=o.b?o.b[0]/1000-x:0,dy=o.b?o.b[1]/1000-y:0;
     return {x,y,dx,dy,q:dx*dx+dy*dy,type:o.type,variant:o.variant||0,r:layout.spec(o)[1]/1000};
   }):[];
   const strip=design?profiles.includes(2):el('light').checked;
   const lamps=design?(fixtures.some(o=>o.type!==3)?0:2):el('lamps').selectedIndex;
   const litEdges=s.edges.filter(e=>profiles[e.i]===2);
   const openings=typeof flat==='undefined'?[]:flat.openings();
   const byWall=s.edges.map(edge=>openings.filter(o=>o.wall===edge.i));
   // Index fixtures in ceiling cells so large grids do not slow every pixel.
   const cells=Array.from({length:256},()=>[]);
   const cell=(value,size)=>max(0,min(15,floor(16*value/size)));
   for(const f of fixtures){
     const pad=f.r+.28;
     const x0=cell(f.x+min(0,f.dx)-pad,s.w),x1=cell(f.x+max(0,f.dx)+pad,s.w);
     const y0=cell(f.y+min(0,f.dy)-pad,s.d),y1=cell(f.y+max(0,f.dy)+pad,s.d);
     for(let row=y0;row<=y1;row++)for(let col=x0;col<=x1;col++)cells[row*16+col].push(f);
   }
   const ambient=.56+power*((strip?.16:0)+(lamps===2?0:.28));
   const floorColor=[199,166,130],trim=[237,233,221];
   const windows=[],pendants=fixtures.filter(f=>f.type===1&&f.variant===1);
   const clamp=v=>max(0,min(1,v));
   const soft=(v,w)=>clamp(.5+v/w);
   for(const e of s.edges){
     for(const o of byWall[e.i]||[]){
       if(o.door||o.link)continue;
       const u=(o.offset+o.width/2)/1000/e.len;
       windows.push({e,x:e.x+u*e.dx,y:e.y+u*e.dy,w:o.width/2000,low:o.sill/1000,high:(o.sill+o.height)/1000});
     }
   }
   // On first entry prefer a clear view of the first window.
   if(!s.started){
     s.started=true;
     const win=windows[0];
     if(win){
       let score=0;
       for(let i=1;i<8;i++)for(let j=1;j<8;j++){
         const x=s.w*i/8,y=s.d*j/8,dx=win.x-x,dy=win.y-y;
         const dist=hypot(dx,dy);
         if(dist<=score||!inside(s,x,y)||clearance(s,x,y)<.22)continue;
         if(intersect(s,x,y,dx,dy).t<.999)continue;
         score=dist;
         s.home={x,y,yaw:Math.atan2(dy,dx),pitch:.13};
       }
       cam={...s.home};
     }
   }
   const {x,y,yaw,pitch}=cam;
   const eye=min(1.58,s.h*.62),focal=width/(2*Math.tan(el('fov').value*Math.PI/360));
   const cp=cos(pitch),sp=sin(pitch),cy=cos(yaw),sy=sin(yaw);
   const day=el('daylight').selectedIndex,decor=el('decor').selectedIndex;
   if(!el('engine').selectedIndex&&typeof studioGL!=='undefined'&&
      studioGL.draw(ctx,width,height,s,cam,eye,focal,{day,decor,type,material,paint,tone,power,fixtures,profiles,openings})){
     drawMap();return;
   }
   el('engineState').textContent='1.6 · Упрощённый вид без мебели';
   const image=ctx.createImageData(width,height),pixels=image.data;
   // Diffuse bounce and a projected shaft of sunlight through each window.
   const lights=fixtures.filter(f=>f.type!==3).slice(0,24);
   for(const e of s.edges){
     e.spill=[];
     for(const f of lights){
       const ax=f.x+f.dx*.5-e.x,ay=f.y+f.dy*.5-e.y;
       const dist=abs(ax*e.dy-ay*e.dx)/e.len;
       if(dist<1.6)e.spill.push({u:(ax*e.dx+ay*e.dy)/e.len,dist});
     }
   }
   const linen=[222,214,199],glass=[194,224,247],oak=[186,145,108],metal=[39,39,36];
   // On a scanline the horizontal ray direction changes with each pixel.
   for(let j=0,k=0;j<height;j++){
     const up=(height/2-j-.5)/focal,forward=cp-up*sp,dz=sp+up*cp;
     const plane=dz>0?(s.h-eye)/dz:dz<0?-eye/dz:Infinity;
     for(let i=0;i<width;i++,k+=4){
       const right=(i+.5-width/2)/focal,dx=forward*cy-right*sy,dy=forward*sy+right*cy;
       const hit=intersect(s,x,y,dx,dy),t=min(plane,hit.t);
       if(!isFinite(t)){pixels[k+3]=255;continue}
       const a=x+t*dx,b=y+t*dy,z=eye+t*dz;
       let color=paint,shade=1,glow=0,sun=0,sky=0;
       const noise=frac(52.982*frac(i*.06711056+j*.00583715))-.5;
       for(const win of windows){
         const vx=a-win.x,vy=b-win.y,e=win.e;
         const lateral=(vx*e.dx+vy*e.dy)/e.len;
         const depth=abs(vx*e.dy-vy*e.dx)/e.len;
         sky+=min(1,win.w*(win.high-win.low))*1.28/(1+.38*(vx*vx+vy*vy+(z-1.6)**2));
         if(depth<.02||dz>0&&plane<=hit.t)continue;
         const side=abs(lateral-depth*.58),alt=z+depth*.65,blur=.018+.035*depth;
         const beam=soft(min(win.w-.075-side,alt-win.low-.08,win.high-alt-.08),blur)*soft(side-.032,blur);
         if(beam>0&&(s.edges.length<=4||intersect(s,a,b,win.x+lateral*e.dx/e.len-depth*.58*e.dx/e.len-a,win.y+lateral*e.dy/e.len-depth*.58*e.dy/e.len-b).t>=.999))sun+=beam;
       }
       sky=min(1.3,sky);
       if(hit.t<plane){
         const e=hit.wall,corner=min(hit.u,1-hit.u)*e.len,top=s.h-z;
         shade=.96+.095*(e.dx+.4*e.dy)/e.len+.055*z/s.h-.14*exp(-corner*3)-.14*exp(-corner*35)-.18*exp(-z*3)-.12*exp(-top*9)+noise*.014;
         if(!quick)for(const l of e.spill){
           const cross=hit.u*e.len-l.u;
           glow+=power*85*exp(-(cross*cross+l.dist*l.dist)/(.035+top*top*.55))/(.65+top*top*.45);
         }
         if(z<.085){color=trim;shade=z>.077?.68:.88}
         const profile=design?profiles[e.i]:strip?2:0;
         if(profile===2){
           glow=power*(128*exp(-top*5)+40*exp(-top*1.6));
           if(top<.042){color=[52,47,38];glow=power*470}
         }else if(top<(profile===3?.115:profile===1?.022:0))shade*=profile===3?.21:.3;
         if(!design&&lamps!==2){
           const along=abs(frac(hit.u*max(1,Math.round(e.len/1.6)))-.5);
           glow+=power*48*exp(-along*along*9-top*1.5);
         }
         for(const hole of byWall[e.i]||[]){
           const local=hit.u*e.len-hole.offset/1000,level=z-hole.sill/1000;
           const w=hole.width/1000,h=hole.height/1000;
           const jamb=min(local,w-local,h-level);
           if(hole.link||hole.door){
             if(jamb<-.085||level<0)continue;
             shade*=.98+.028*sin(270*local+sin(z*4))+.024*sin(103*local+z);
             color=jamb<-.074||abs(jamb)<.005?metal:jamb<0?trim:oak;
             if(local>w-.19&&local<w-.06&&abs(level-1)<.014)color=metal;
             if(abs(level-2*h/3)<.003||abs(level-h/3)<.003)shade*=.55;
           }else{
             // Pleats run continuously from the ceiling to the hem.
             const side=min(local,w-local),fold=side+.012*sin(6*side+z*1.6)+.018*z;
             if(decor!==2&&side<.115+.018*sin(z*3)&&side>-.41&&!byWall[e.i].some(o=>o!==hole&&hit.u*e.len*1000>=o.offset&&hit.u*e.len*1000<=o.offset+o.width)&&z>.025+.008*cos(fold*48)){
               const wave=sin(fold*47);
               color=linen;glow*=.46;
               shade=.86+.19*wave+.07*sin(fold*94+.4)+.04*sin(fold*212)+.26*exp(-abs(side-.11)*9)-.16*exp(-z*4)-.2*exp(-top*12)+.025*noise;
               sky*=.47;break;
             }
             if(decor!==2&&side>-.48&&side<-.4)shade*=.8+(-side-.4)*2.5;
             if(local<0||local>w||level<-.045||level>h)continue;
             const normal=max(.001,abs(dx*e.dy-dy*e.dx)/e.len);
             const rx=local+.17*(dx*e.dx+dy*e.dy)/(e.len*normal),ry=level+.17*dz/normal;
             const border=min(rx,w-rx,ry,h-ry),bar=abs(rx-w/2);
             color=trim;glow=0;sun=0;sky=.25;
             if(level<0)shade=.83;
             else if(border<0)shade=ry<0?1.32:.78+.23*exp(border*12);
             else if(border<.074||bar<.04){
               shade=1.04-.32*exp(-abs(min(border-.067,bar-.035))*340)-.12*exp(-border*70);
             }else{
               const horizon=ry-.54+.03*sin(rx*11);
               color=glass;sky=0;shade=1.32-.16*ry;
               if(horizon<.13+.065*sin(floor(rx*12)*13)){
                 color=[203,215,220];shade=1.11+.045*sin(floor(rx*12)*13);
                 if(frac(rx*42)<.46&&frac(ry*32)<.58)shade-=.05;
               }
               if(horizon<-.13+.08*sin(rx*16)+.035*sin(rx*65)+noise*.045){
                 color=[162,183,148];shade=1.15+.037*sin(rx*48+sin(ry*32)*3)+.09*noise;
               }
               glow=18+14*exp(-bar*9);
             }
           }
           break;
         }
       }else{
         const edge=clearance(s,a,b);
         if(dz>0){
           color=material;
           shade=1.04-.12*exp(-edge*4)-.14*exp(-edge*34)+.009*noise;sky*=.54;
           if(strip){
             let gap=design?Infinity:edge;
             for(const e of litEdges){
               const q=max(0,min(1,((a-e.x)*e.dx+(b-e.y)*e.dy)/(e.len*e.len)));
               gap=min(gap,hypot(a-e.x-q*e.dx,b-e.y-q*e.dy));
             }
             glow=power*85*exp(-gap*6);
           }
           const ox=(frac(a/s.sx)-.5)*s.sx,oy=(frac(b/s.sy)-.5)*s.sy;
           let r=design?Infinity:lamps===0?hypot(ox,oy):abs(ox);
           for(const f of cells[cell(b,s.d)*16+cell(a,s.w)]){
             const ax=a-f.x,ay=b-f.y,u=f.q?max(0,min(1,(ax*f.dx+ay*f.dy)/f.q)):0;
             const m=(ax-u*f.dx)**2+(ay-u*f.dy)**2;
             if(m>(f.r+.28)**2)continue;
             const distance=f.type===0&&f.variant===2?max(abs(ax),abs(ay)):Math.sqrt(m);
             if(f.type===1&&f.variant===1){if(distance<.047){color=metal;shade=1;break}continue}
             if(f.type===1&&f.variant===2&&distance<f.r-.035)continue;
             if(distance<=f.r+.012){
               color=f.type===3&&f.variant===2?[227,232,230]:[38,46,49];shade=1;glow=distance<=f.r&&f.type!==3?power*550:0;
               r=0;break;
             }
             if(f.type!==3)glow+=power*30*exp(-(distance-f.r)*14);
           }
           if(!design&&lamps!==2&&edge>.13){
             const size=lamps===0?.054:.024;
             glow+=power*40*exp(-r*8);
             if(r<size+.014){color=[40,43,42];shade=1;glow=r<size?power*550:0}
           }
           if(type===1)shade+=.12*(1-dz*dz/(1+up*up+right*right));
           if(type===2){
             // Mirror ray from the ceiling into the room.
             const wallZ=s.h-(hit.t-t)*dz;
             const reflectedWindow=windows.some(w=>w.e===hit.wall&&wallZ>w.low&&wallZ<w.high&&abs(hit.u*w.e.len-hypot(w.x-w.e.x,w.y-w.e.y))<w.w);
             const reflection=reflectedWindow?glass:wallZ>0?paint:floorColor;
             if(reflectedWindow&&r>.07)glow+=55;
             const weight=.24+.36*(1-min(1,dz));
             if(r>.07)color=material.map((v,q)=>v*(1-weight)+reflection[q]*weight);
             if(strip&&(!design||profiles[hit.wall?.i]===2))glow+=power*85*exp(-abs(s.h-wallZ)*5);
           }
         }else{
           color=floorColor;
           const row=floor(b/.185),board=a/1.48+row*.419,seed=row*47+floor(board)*34;
           const grain=b*330+seed+2*sin(3*a+seed)+.5*sin(9*a+seed);
           const seam=frac(b/.185)<.009||frac(board)<.0014;
           shade=(.96+.024*sin(grain)+.017*sin(2.4*grain)+.036*noise+.065*sin(seed)-.26*exp(-edge*6))*(seam?.8:1);
           sky*=.68;
         }
       }
       // Thin suspension cable and a frosted glass globe.
       let nearest=t;
       for(const f of pendants){
         const vx=f.x-x,vy=f.y-y,vz=s.h-min(.66,s.h*.27)-eye;
         const q=dx*dx+dy*dy,along=vx*dx+vy*dy;
         const line=along/q,dist=abs(vx*dy-vy*dx)/Math.sqrt(q);
         if(line>0&&line<nearest&&line*dz>vz&&dist<max(.002,line*.55/focal)){
           color=metal;shade=1;sky=sun=glow=0;nearest=line;
         }
         const center=(along+vz*dz)/(q+dz*dz);
         if(center<=0||center>nearest+.14)continue;
         const d2=(vx-center*dx)**2+(vy-center*dy)**2+(vz-center*dz)**2;
         const radius=max(.07,f.r);
         if(d2<radius*radius){
           nearest=center-Math.sqrt((radius*radius-d2)/(q+dz*dz));
           color=trim;shade=.92-.38*d2/(radius*radius);sky=sun=0;glow=power*153;
         }else if(center<t)glow+=power*42*exp(-d2*48);
       }
       const vignette=1/(1+.067*(right*right+up*up));
       for(let channel=0;channel<3;channel++){
         const daylight=day===2?.14:day===1?.62:1;
         const diffuse=.71*daylight+(ambient-.56)*.59*tone[channel]+daylight*(sky*(.38+.052*channel)+sun*(.94-.13*channel));
         const value=(color[channel]*shade*diffuse+glow*tone[channel])*vignette;
         pixels[k+channel]=value>222?222+33*(1-exp((222-value)/33)):value;
       }
       pixels[k+3]=255;
     }
   }
   ctx.putImageData(image,0,0);drawMap();
 }
 function schedule(){
   clearTimeout(timer);
   if(!frame)frame=requestAnimationFrame(()=>{frame=0;render(true)});
   timer=setTimeout(()=>render(),180);
 }
 function set(points,h,exact){
   const key=JSON.stringify([points,h]);
   if(key!==signature){
     signature=key;scene=points?build(points,h):null;
     if(scene)cam={...scene.home};
   }
   el('studio').hidden=!scene;
   if(!scene)return;
   el('strip').checked=el('light').checked;
   el('mode').textContent=(exact?'По размерам плана':'Эскиз · условные пропорции')+'   /   Высота '+h+' мм';
   schedule();
 }
 function look(yaw,pitch){
   cam.yaw=yaw;cam.pitch=min(1.55,max(-1.45,pitch));schedule();
 }
 function walk(forward,side){
   if(!scene)return;
   const dx=cos(cam.yaw)*forward-sin(cam.yaw)*side;
   const dy=sin(cam.yaw)*forward+cos(cam.yaw)*side;
   const hit=intersect(scene,cam.x,cam.y,dx,dy);
   if(hit.wall&&hit.t<.31){
     const pos=hit.u*hit.wall.len*1000;
     const door=flat.openings().find(o=>o.link&&o.wall===hit.wall.i&&pos>=o.offset&&pos<=o.offset+o.width);
     if(door){flat.pass(door);return}
   }
   const step=min(.24,hit.t-.07);
   if(step<=0)return;
   const x=cam.x+dx*step,y=cam.y+dy*step;
   if(inside(scene,x,y)&&clearance(scene,x,y)>.035){cam.x=x;cam.y=y;schedule()}
 }
 function enter(door){
   if(!scene)return;
   const edge=scene.edges.find(e=>e.i===door.wall);
   if(!edge)return;
   const u=(door.offset+door.width/2)/(1000*edge.len);
   for(const sign of [1,-1]){
     const yaw=Math.atan2(edge.dy,edge.dx)+sign*Math.PI/2;
     const x=edge.x+edge.dx*u+.19*cos(yaw),y=edge.y+edge.dy*u+.19*sin(yaw);
     if(inside(scene,x,y)){cam={x,y,yaw,pitch:.08};schedule();break}
   }
 }
 function init(){
   canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,cam.yaw,cam.pitch];canvas.setPointerCapture(e.pointerId)};
   canvas.onpointermove=e=>{if(drag)look(drag[2]+(drag[0]-e.clientX)*.007,drag[3]+(e.clientY-drag[1])*.006)};
   canvas.onlostpointercapture=()=>drag=null;
   canvas.onkeydown=e=>{
     const delta={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[e.key];
     if(delta){e.preventDefault();look(cam.yaw+delta[0],cam.pitch+delta[1])}
   };
   map.onclick=e=>{
     const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(map.getScreenCTM().inverse());
     const x=(p.x-90)/scene.scale+scene.w/2,y=(p.y-70)/scene.scale+scene.d/2;
     if(inside(scene,x,y)&&clearance(scene,x,y)>.04){cam.x=x;cam.y=y;schedule()}
   };
   el('resetCam').onclick=()=>{cam={...scene.home};el('fov').value=105;el('degrees').textContent='105°';schedule()};
   el('controls').oninput=()=>{el('degrees').textContent=el('fov').value+'°';schedule()};
   el('strip').onchange=()=>{el('light').checked=el('strip').checked;update()};
   el('saveImage').onclick=()=>{
     render(false,true);
     ctx.fillStyle='#102e3bd9';ctx.fillRect(0,canvas.height-56,canvas.width,56);
     ctx.fillStyle='white';ctx.font='24px system-ui';ctx.fillText(el('mode').textContent,22,canvas.height-19);
     const link=document.createElement('a');link.download='Kontur.png';link.href=canvas.toDataURL();link.click();schedule();
   };
   window.addEventListener('resize',schedule);
 }
 init();
 return {walk,enter,set,refresh:schedule};
})();

