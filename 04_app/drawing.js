// Coordinates in mm for verified plans, image pixels for previews.
function triangle(lengths){
 const [a,b,c]=lengths.map(Number);
 if(![a,b,c].every(x=>Number.isInteger(x)&&x>0&&x<=99999))
   return {error:'Введи длины всех трёх сторон в мм.'};
 if(a+b<=c||a+c<=b||b+c<=a)return {error:'Эти длины не образуют треугольник.'};
 const x=(a*a+c*c-b*b)/(2*a),y=Math.sqrt(c*c-x*x);
 return {points:[[0,0],[a,0],[x,y]],area:a*y/2e6,perimeter:(a+b+c)/1000};
}

function fit(points,w,h){
 const bounds=[0,1].map(k=>{
  const a=points.map(p=>p[k]);return [Math.min(...a),Math.max(...a)];
 });
 const scale=Math.min(...bounds.map(([a,b],k)=>(k?h:w)/Math.max(1,b-a)));
 return points.map(p=>p.map((v,k)=>(k?245:360)+scale*(v-(bounds[k][0]+bounds[k][1])/2)));
}

// Keep dimension badges apart, with a leader to each wall midpoint.
function dimensions(points){
 const placed=[];
 return points.map(([x,y],i)=>{
  const [u,v]=points[(i+1)%points.length],dx=u-x,dy=v-y,len=Math.hypot(dx,dy)||1;
  const a=(x+u)/2,b=(y+v)/2;
  let best=Infinity,box;
  for(let offset of [38,62,90,120,160,210,270,350]){
   for(let j=0;j<20;j++){
    const theta=Math.atan2(-dx,dy)+j*Math.PI/10;
    const cx=Math.max(59,Math.min(661,a+offset*Math.cos(theta)));
    const cy=Math.max(23,Math.min(467,b+offset*Math.sin(theta)));
    const hits=placed.filter(p=>Math.abs(p.cx-cx)<116&&Math.abs(p.cy-cy)<46).length;
    const score=hits*10000+offset+80*(1-Math.cos(j*Math.PI/10));
    if(score<best){box={cx,cy,a,b};best=score}
   }
  }
  placed.push(box);return box;
 });
}
let selected=-1,rotation=-.56;
function planView(points,values){
 const p=fit(points,460,340);
 let out='<polygon points="'+p.join(' ')+'" fill="#214c5e" stroke="#88e9d7" stroke-width="4"/>';
 const badges=[];
 dimensions(p).forEach(({cx,cy,a,b},i)=>{
  const [x,y]=p[i],[u,v]=p[(i+1)%p.length];
  const ink=selected===i?'#ffcd79':values[i]?'#aaf4e5':'#ffd89d';
  out+='<path d="M'+a+' '+b+' L'+cx+' '+cy+'" stroke="'+ink+'" stroke-dasharray="4 3" stroke-width="2"/>';
  out+='<path data-wall="'+i+'" d="M'+x+' '+y+' L'+u+' '+v+'" stroke="'+(selected===i?ink:'transparent')+'" stroke-width="'+(selected===i?7:18)+'"/>';
  out+='<circle cx="'+x+'" cy="'+y+'" r="5" fill="white"/>';
  badges.push('<g data-wall="'+i+'" transform="translate('+cx+' '+cy+')"><rect x="-55" y="-20" width="110" height="40" rx="10" fill="'+ink+'"/>'+
    label(-36,0,i+1,'#47636a',17)+label(12,0,Number(values[i])||'?','#0e3544',21)+'</g>');
 });
 $('plan').innerHTML=out+badges.join('');
}
function roomView(points,h){
 const c=Math.cos(rotation),s=Math.sin(rotation);
 const rotated=points.map(([x,y])=>[x*c-y*s,x*s+y*c]);
 const floor=rotated.map(([x,y])=>[x,y*.55]);
 const all=fit([...floor,...floor.map(([x,y])=>[x,y-h*.835])],596,394);
 const n=points.length,base=all.slice(0,n),top=all.slice(n);
 const poly=(ps,fill,stroke,width=1)=>'<polygon points="'+ps.join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" stroke-linejoin="round"/>';
 let out='<defs><linearGradient id="wood" x2="1" y2="1"><stop stop-color="#ad805a"/><stop offset="1" stop-color="#f0d7b4"/></linearGradient><pattern id="boards" width="80" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-16)"><path d="M0 0 H80 M0 0 V14" stroke="#634428" opacity=".25"/></pattern><filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5"/></filter></defs>';
 out+=poly(base,'url(#wood)','#f0dbc1',3)+poly(base,'url(#boards)','none');
 const walls=base.map((p,i)=>({i,j:(i+1)%n})).sort((a,b)=>base[a.i][1]+base[a.j][1]-base[b.i][1]-base[b.j][1]);
 for(const {i,j} of walls){
   const dx=base[j][0]-base[i][0];
   if(dx<=0)continue;
   const fill=base[j][1]>base[i][1]?'#f3ede3':'#c6d1d1';
   out+=poly([base[i],base[j],top[j],top[i]],fill,'#a5b4b8');
   out+='<path d="M'+base[i]+' L'+base[j]+'" stroke="#fff9ed" stroke-width="5"/>';
 }
 const design=typeof layout!=='undefined'&&layout.room.valid?layout.room:null;
 const lit=!design&&$('light').checked;
 out+=poly(top,lit?'#fff3cfda':'#e5eff3bd',lit?'#ffda88':'#d7e6ea',3);
 if(lit)out+='<polygon points="'+top.join(' ')+'" fill="none" stroke="#ffcd69" stroke-width="10" filter="url(#glow)"/>'+poly(top,'none','#fffce8',4);
 const k=base.reduce((m,p,i)=>p[0]<base[m][0]?i:m,0),x=base[k][0]-20;
 const mid=(base[k][1]+top[k][1])/2;
 out+='<path d="M'+x+' '+top[k][1]+' V'+base[k][1]+'" stroke="#9de4d8" stroke-width="2"/><g transform="translate('+(x-16)+' '+mid+') rotate(-90)">'+label(0,0,h+' мм','#fff',19)+'</g>';
 if(design){
   const basePoint=design.points[0];
   const screen=([x,y])=>{
    const dx=x-basePoint[0],dy=y-basePoint[1];
    const factor=(base[0][1]-top[0][1])/(h*.835);
    return [top[0][0]+factor*(dx*c-dy*s),top[0][1]+factor*.55*(dx*s+dy*c)];
   };
   design.walls.forEach((v,i)=>{
    if(v)out+='<path d="M'+top[i]+' L'+top[(i+1)%n]+'" stroke="'+['','#566189','#ffca53','#e775aa'][v]+'" stroke-width="5"/>';
   });
   for(const item of design.items){
    if(!layout.allowed(design.points,item))continue;
    const a=screen(item.a);
    if(item.b)out+='<path d="M'+a+' L'+screen(item.b)+'" stroke="'+(item.type===2?'#ffbf35':'#243845')+'" stroke-width="5"/>';
    else out+='<ellipse cx="'+a[0]+'" cy="'+a[1]+'" rx="'+(item.type?11:6)+'" ry="'+(item.type?6:3)+'" stroke="#394a54" stroke-width="2" fill="#fff1bc"/>';
   }
 }
 $('volume').innerHTML=out;
}
function update(){
 if(!model)return;
 const values=Array.from($('fields').querySelectorAll('input'),e=>e.value);
 const g=values.length===3?triangle(values):model.dirs.includes('X')?
  {error:'Для наклонных стен нужны углы или диагонали. Доступен только эскиз.'}:geometry(model.dirs,values);
 const exact=!g.error&&(values.length===3||$('rect').checked);
 let p=exact?g.points:model.points;
 if(exact&&values.length===3){
   const [[x,y],[u,v]]=model.points,angle=Math.atan2(v-y,u-x);
   const c=Math.cos(angle),s=Math.sin(angle);
   p=p.map(([a,b])=>[a*c-b*s,a*s+b*c]);
 }
 planView(p,values);
 const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:4});
 $('result').textContent=exact?fmt(g.area)+' м²  ·  '+fmt(g.perimeter)+' м': 'Эскиз без масштаба';
 $('status').textContent=g.error||(exact?'Сверь размеры с замерами.':'Для расчёта подтверди прямые углы.');
 const h=$('height').valueAsNumber, valid=Number.isInteger(h)&&h>0&&h<=99999;
 let mm=p;
 if(!exact){
   const ratios=p.map(([x,y],i)=>{const [u,v]=p[(i+1)%p.length];return Number(values[i])/Math.hypot(u-x,v-y)}).filter(v=>v>0&&Number.isFinite(v)).sort((a,b)=>a-b);
   const span=Math.max(1,...[0,1].map(k=>Math.max(...p.map(q=>q[k]))-Math.min(...p.map(q=>q[k]))));
   const estimate=ratios[Math.floor(ratios.length/2)];
   const scale=estimate*span>=500&&estimate*span<=100000?estimate:4500/span;
   mm=p.map(q=>q.map(v=>v*scale));
 }
 layout.apply(mm,exact);
 $('note').textContent=!valid?'Укажи высоту потолка в мм.':exact?'Размеры модели взяты из плана. Ближние стены скрыты.':'Условный объём по эскизу. Пропорции приблизительные.';
 if(valid)roomView(mm,h);else $('volume').innerHTML=label(360,245,'Введи высоту потолка','#fff',25);
 interior.set(valid?mm:null,h,exact);
 $('needHeight').hidden=valid;
}
