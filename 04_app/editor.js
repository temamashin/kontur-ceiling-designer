// All project coordinates are millimetres from the upper left of the plan bounds.
const layout=(()=>{
 const profiles=['Стандартный','Теневой','Парящий','Скрытый карниз'];
 const colors=['#8ce8d7','#9ea8ff','#ffc359','#f396b4'];
 const names=['Светильник','Люстра','Световая линия','Трек'];
 const catalog=[
  [['Встраиваемый GX53',54],['Спот GU10',40],['LED квадратный',65],['Накладной цилиндр',45],['Встроенный BH20',54]],
  [['Люстра · круглая',160],['Подвес · капля',72],['Люстра · кольцо',260]],
  [['Световая линия 48 мм',24],['Световая линия 20 мм',10],['Световая линия 70 мм',35]],
  [['Трек · накладной',18],['Трек · магнитный встроенный',13],['Трек · белый',18]]
 ];
 const choices=[0,0,0,0];
 const spec=o=>catalog[o.type][o.variant||0];
 const tape=[];
 function foot(q,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const u=Math.min(1,Math.max(0,((q[0]-a[0])*dx+(q[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
  return [a[0]+u*dx,a[1]+u*dy];
 }
 function snap(q,from,tolerance,objectIndex,wallIndex){
  let best=tolerance,result=null;
  const consider=(p,name)=>{
   const d=dist(q,p);
   if(d<=best){best=d;result={p,name}}
  };
  room.items.forEach((o,i)=>{
   const name=names[o.type]+' №'+(i+1);
   consider(o.a,name+(o.b?' · начало':' · центр'));
   if(o.b)consider(o.b,name+' · конец');
  });
  room.points.forEach((p,i)=>consider(p,'Угол '+(i+1)));
  if(result)return result;
  const segment=(a,b,name,force)=>{
   const cursor=foot(q,a,b),distance=dist(cursor,q);
   if(!force&&distance>best)return;
   best=force?-1:distance;
   const p=from?foot(from,a,b):cursor;
   result={p,name:name+(from?' · ближайшая точка':'')};
  };
  room.items.forEach((o,i)=>{
   if(o.b)segment(o.a,o.b,names[o.type]+' №'+(i+1),objectIndex===i);
   else if(objectIndex===i){best=-1;result={p:o.a,name:names[o.type]+' №'+(i+1)+' · центр'}}
  });
  room.points.forEach((p,i)=>segment(p,next(room.points,i),'Стена '+(i+1),wallIndex===i));
  return result||{p:q,name:'Свободная точка'};
 }
 function ruler(){
  const fmt=d=>(room.exact?'':'≈ ')+d.toLocaleString('ru-RU',{maximumFractionDigits:1})+' мм';
  let html='<g pointer-events="none">';
  for(const p of room.points){
   const [x,y]=project(p);
   html+='<circle cx="'+x+'" cy="'+y+'" r="7" stroke="#ffd076" stroke-width="2" fill="#163544"/>';
  }
  if(!tape.length)say('Рулетка · выбери первую точку на плане.');
  else if(tape.length===1)say(tape[0].name+' → выбери второй объект, угол или стену.');
  else{
   const [{p:a,name:first},{p:b,name:last}]=tape;
   const [x,y]=project(a),[u,v]=project(b),value=fmt(dist(a,b));
   const cx=Math.max(90,Math.min(630,(x+u)/2)),cy=Math.max(24,(y+v)/2-24);
   html+='<path d="M'+x+' '+y+' L'+u+' '+v+'" stroke="#ffce65" stroke-width="3" stroke-dasharray="7 4"/>'+
    '<rect x="'+(cx-88)+'" y="'+(cy-19)+'" width="176" height="38" rx="8" fill="#ffda88"/>'+label(cx,cy,value,'#153343',19);
   say(first+' → '+last+' · '+value+'. Нажми ещё раз для нового замера.');
  }
  for(const {p} of tape){
   const [x,y]=project(p);
   html+='<circle cx="'+x+'" cy="'+y+'" r="7" fill="#ffce65" stroke="#182e3c" stroke-width="2"/>';
  }
  return html+'</g>';
 }
 const room={points:[],items:[],walls:[],valid:false};
 const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const next=(p,i)=>p[(i+1)%p.length];
 function contains(p,q,pad=0){
  let inside=false;
  for(let i=0;i<p.length;i++){
   const [x,y]=p[i],[u,v]=next(p,i),dx=u-x,dy=v-y;
   const t=Math.max(0,Math.min(1,((q[0]-x)*dx+(q[1]-y)*dy)/(dx*dx+dy*dy||1)));
   if(Math.hypot(q[0]-x-t*dx,q[1]-y-t*dy)<=pad)return false;
   if((y>q[1])!==(v>q[1])&&q[0]<x+(q[1]-y)*dx/dy)inside=!inside;
  }
  return inside;
 }
 function allowed(p,item){
  const {a,b,type}=item,radius=spec(item)[1];
  if(!contains(p,a,radius))return false;
  if(!b)return type<2;
  if(!contains(p,b,radius)||dist(a,b)<50)return false;
  const cross=(u,v,q)=>(v[0]-u[0])*(q[1]-u[1])-(v[1]-u[1])*(q[0]-u[0]);
  return p.every((c,i)=>{
   const d=next(p,i);
   if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0&&
      [0,1].every(k=>Math.max(Math.min(a[k],b[k]),Math.min(c[k],d[k]))<=Math.min(Math.max(a[k],b[k]),Math.max(c[k],d[k]))))return false;
   const t=((c[0]-a[0])*(b[0]-a[0])+(c[1]-a[1])*(b[1]-a[1]))/dist(a,b)**2;
   return t<0||t>1||Math.abs(cross(a,b,c))/dist(a,b)>radius;
  });
 }
 function totals(p,items,walls){
  const lengths=[0,0,0,0],qty=[0,0,0,0];
  let area=0;
  p.forEach(([x,y],i)=>{
   const [u,v]=next(p,i);
   area+=x*v-y*u;
   lengths[walls[i]]+=dist(p[i],[u,v])/1000;
  });
  for(const item of items)qty[item.type]+=item.b?dist(item.a,item.b)/1000:1;
  return {area:Math.abs(area)/2e6,lengths,qty};
 }
 let tool=-1,active=-1,start=null,move=null,history=[],source=null,view='plan',scale,origin;
 const get=id=>document.getElementById(id);
 const say=t=>get('tip').textContent=t;
 let part='both',step=10;
 function shiftItem(item,dx,dy,handle){
  const shift=(point,key)=>!point?null:point.map((v,k)=>
   !item.b||handle==='both'||handle===key?v+(k?dy:dx):v);
  return {...item,a:shift(item.a,'a'),b:shift(item.b,'b')};
 }
 function nudge(dx,dy){
  const item=room.items[active];
  if(!item||view!=='plan')return;
  const candidate=shiftItem(item,dx*step,dy*step,part);
  if(!allowed(room.points,candidate))return say('Дальше двигать нельзя. Проверь границы комнаты и длину отрезка.');
  snapshot();room.items[active]=candidate;update();
 }
 function snapshot(){
  if(typeof flat!=='undefined')flat.change();
  history.push(JSON.stringify([room.items,room.walls,typeof flat==='undefined'?null:flat.placements()]));
  if(history.length>60)history.shift();
 }
 function tab(id){
  view=id;
  for(const x of ['plan','source','volume','studio','materials'])get(x+'Pane').hidden=x!==id;
  for(const b of get('tabs').children)b.classList.toggle('chosen',b.dataset.id===id);
  get('editTools').hidden=id!=='plan';
  if(id==='studio')interior.refresh();
 }
 function reset(){
  tape.length=0;
  source=null;active=-1;start=move=null;history=[];
  Object.assign(room,{points:[],items:[],walls:[],valid:false});
  get('materialsPane').textContent='Загрузи замеры';
  get('properties').replaceChildren();get('wallOptions').hidden=true;
  say('');tab('source');
 }
 function apply(points,exact){
  if(source!==model||room.exact!==exact||JSON.stringify(points)!==room.last)tape.length=0;
  room.last=JSON.stringify(points);
  if(model!==source){
   source=model;room.items=[];room.walls=points.map(()=>0);history=[];active=-1;start=null;
   tool=-1;tab(exact?'plan':'source');
  }
  const min=[0,1].map(k=>Math.min(...points.map(p=>p[k])));
  const span=[0,1].map(k=>Math.max(...points.map(p=>p[k]))-min[k]);
  // Preserve relative positions when a sketch acquires a scale, including undo states.
  if(room.span&&(!exact||!room.exact)&&span.some((n,k)=>Math.abs(n-room.span[k])>.001)){
   const mapPoint=p=>p.map((v,k)=>v*span[k]/(room.span[k]||1));
   const resize=items=>items.forEach(item=>{item.a=mapPoint(item.a);if(item.b)item.b=mapPoint(item.b)});
   resize(room.items);
   if(start)start=mapPoint(start);
   history=history.map(entry=>{const state=JSON.parse(entry);resize(state[0]);return JSON.stringify(state)});
  }
  room.span=span;room.exact=exact;
  room.points=points.map(p=>p.map((v,k)=>v-min[k]));
  room.valid=points.length>=3&&span.every(n=>n>0);
  const fitted=fit(points,460,340);
  origin=[0,1].map(k=>Math.min(...fitted.map(p=>p[k])));
  scale=Math.min(460/Math.max(1,span[0]),340/Math.max(1,span[1]));
  paint();
 }
 const project=p=>p.map((v,i)=>origin[i]+v*scale);
 const coord=e=>{
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(get('plan').getScreenCTM().inverse());
  return [pt.x,pt.y].map((v,i)=>Math.round((v-origin[i])/scale));
 };
 function output(){
  const pane=get('materialsPane');if(pane.hasAttribute?.('hidden')&&typeof flat!=='undefined'&&flat.single)return;
  if(!room.exact){
   pane.textContent='Предварительная расстановка. Для ведомости нужны все длины и проверенная форма комнаты.';
   return;
  }
  if(!room.valid||room.items.some(item=>!allowed(room.points,item))){
   pane.textContent='Уточни геометрию и проверь расположение всех элементов.';return;
  }
  const t=totals(room.points,room.items,room.walls);
  const row=(name,n,unit)=>n?'<div class="bill"><span>'+name+'</span><b>'+n.toLocaleString('ru-RU',{maximumFractionDigits:3})+' '+unit+'</b></div>':'';
  pane.innerHTML='<h2>Материалы по плану</h2>'+row('Полотно · '+get('finishType').selectedOptions[0].text,t.area,'м²')+
    profiles.map((n,i)=>row(i===3?n:n+' профиль',t.lengths[i],'м')).join('')+
    row('Лента парящего профиля',t.lengths[2],'м')+
    catalog.map((list,i)=>list.map(([name],v)=>row(name,room.items.filter(o=>o.type===i&&(o.variant||0)===v).reduce((sum,o)=>sum+(o.b?dist(o.a,o.b)/1000:1),0),i<2?'шт.':'м')).join('')).join('')+
    '<p>Чистые размеры без запаса. Скрытый карниз заменяет профиль на выбранной стене. Стоимость и комплектующие здесь не рассчитываются.</p>';
 }
 function paint(){
  const svg=get('plan');svg.querySelector('#overlay')?.remove();
  get('properties').replaceChildren();
  get('wallOptions').hidden=selected<0;
  if(selected>=0){get('wallNum').textContent='Стена '+(selected+1);get('wallType').value=room.walls[selected]}
  for(const b of get('tools').children)b.classList.toggle('chosen',+b.dataset.tool===tool);
  get('back').disabled=!history.length;
  get('panel').hidden=!room.valid;
  get('catalogLabel').hidden=tool<0||tool===4;
  if(catalog[tool]){
   get('catalog').innerHTML=catalog[tool].map(([n],i)=>'<option value="'+i+'">'+n+'</option>').join('');
   get('catalog').value=choices[tool];
  }
  get('guide').textContent=tool===4?'Нажми на центр светильника, затем на стену, угол или другой светильник. До стены измеряется кратчайшее расстояние. В черновике значения примерные.':
   tool===1?'Выбери форму люстры или подвеса и нажми на план.':tool>=0?'Выбранный вариант применяется к новым объектам.':'';
  get('draftInfo').hidden=room.exact||!room.valid;

  output();
  if(!room.valid){say('Для расстановки нужен план по подтверждённым размерам.');return}
  const [ox,oy]=origin;
  let html='<g id="overlay"><g pointer-events="none" transform="translate('+ox+' '+oy+')" font-size="17" font-weight="700" stroke-linecap="round">'+
    '<path d="M0 0 H68 l-8 -5 M68 0 l-8 5" stroke="#ffad8b" stroke-width="3" fill="none"/>'+
    '<path d="M0 0 V68 l-5 -8 M0 68 l5 -8" stroke="#9acaff" stroke-width="3" fill="none"/>'+
    '<circle r="5" fill="#fff"/><text x="-41" y="-10" fill="white">0,0</text>'+
    '<text x="74" y="6" fill="#ffad8b">X</text><text x="-17" y="82" fill="#9acaff">Y</text></g>';
  room.points.forEach((p,i)=>{
   if(room.walls[i])html+='<path data-wall="'+i+'" d="M'+project(p)+' L'+project(next(room.points,i))+'" stroke="'+colors[room.walls[i]]+'" stroke-width="6"/>';
  });
  let invalid=false;
  room.items.forEach((item,i)=>{
   const [x,y]=project(item.a),ok=allowed(room.points,item);
   if(!ok)invalid=true;
   const color=!ok?'#ff5252':i===active?'#ffbd50':'#fffad3';
   html+='<g data-item="'+i+'">';
   if(item.b){
    const path='M'+[x,y]+' L'+project(item.b);
    html+='<path d="'+path+'" stroke="transparent" stroke-width="19"/><path d="'+path+'" stroke="'+color+'" stroke-width="6"/>';
    if(item.type===3)html+='<path d="'+path+'" stroke="'+(item.variant===2?'white':'#203441')+'" stroke-width="3" '+(item.variant===1?'stroke-dasharray="9 3"':'')+'/>';
    if(item.type===2&&item.variant)html+='<path d="'+path+'" stroke="#ffc363" stroke-width="'+(item.variant===1?2:9)+'"/>';
    if(active===i)for(const key of ['a','b']){
     const [u,v]=project(item[key]);
     html+='<g data-handle="'+key+'" transform="translate('+u+' '+v+')"><circle r="12" stroke="white" stroke-width="2" fill="'+(part===key?'#ffbf52':'#bdebe6')+'"/><text text-anchor="middle" y="5" font-size="15" font-weight="700" fill="#163544">'+(key==='a'?1:2)+'</text></g>';
    }
   }else{
    html+='<circle cx="'+x+'" cy="'+y+'" r="'+(item.type?14:8)+'" stroke="'+color+'" stroke-width="3" fill="#163544"/><circle cx="'+x+'" cy="'+y+'" r="4" fill="'+color+'"/>';
    if(item.type===1&&item.variant===1)html+='<path transform="translate('+x+' '+y+')" d="M0 -13 Q-15 9 0 11 Q15 9 0 -13" fill="'+color+'"/>';
    else if(item.type===1&&!item.variant)html+='<path d="M'+(x-12)+' '+y+'h24 M'+x+' '+(y-12)+'v24" stroke="'+color+'"/>';
    else if(item.type===0&&item.variant===2)html+='<rect x="'+(x-9)+'" y="'+(y-9)+'" width="18" height="18" stroke="'+color+'" stroke-width="3" fill="#193647"/>';
   }
   html+='</g>';
  });
  if(start)html+='<circle cx="'+project(start)[0]+'" cy="'+project(start)[1]+'" r="7" fill="#ffbf52"/>';
  svg.insertAdjacentHTML('beforeend',html+'</g>');
  if(typeof flat!=='undefined')flat.draw?.();
  say(invalid?'Красным отмечены элементы вне плана. Исправь координаты или удали их.':start?'Укажи конец отрезка.':tool===-1?'Нажми на стену, чтобы выбрать профиль, окно или дверь. Голубая полоса — окно, жёлтая — дверь.':tool<2?'Укажи место на плане.':'Укажи начало отрезка.');
  if(tool===4){svg.querySelector('#overlay')?.insertAdjacentHTML('beforeend',ruler());return}
  const item=room.items[active];
  if(item){
   const box=get('properties');
   const options=(data,key)=>data.map(([v,name])=>'<option value="'+v+'" '+(v===key?'selected':'')+'>'+name+'</option>').join('');
   box.innerHTML='<b>'+names[item.type]+'</b>'+
    '<p><select aria-label="Модель объекта" data-variant>'+options(catalog[item.type].map(([name],i)=>[i,name]),item.variant||0)+'</select></p>'+
    (item.b?'<p><select aria-label="Что двигать" data-part>'+options([['both','Весь отрезок'],['a','Начало · 1'],['b','Конец · 2']],part)+'</select></p>':'')+
    '<div class="pad"><button data-delta="0,-1" aria-label="Вверх">↑</button><button data-delta="-1,0" aria-label="Влево">←</button><select aria-label="Шаг" data-step>'+options([[1,'1 мм'],[10,'1 см'],[50,'5 см'],[100,'10 см']],step)+'</select><button data-delta="1,0" aria-label="Вправо">→</button><button data-delta="0,1" aria-label="Вниз">↓</button></div>'+
    '<small>Шаг стрелок и перетаскивания. Точный ввод в мм от точки 0,0.</small>'+
    (item.b?['a','b']:['a']).map(key=>'<div class="pair">'+item[key].map((v,k)=>'<label>'+('XY'[k])+(item.b?key==='a'?1:2:'')+'<input type="number" step="1" value="'+Math.round(v)+'"></label>').join('')+'</div>').join('')+
    '<button id="place">Применить</button> <button id="removeItem">Удалить</button>';
   get('place').onclick=()=>{
    const v=Array.from(box.querySelectorAll('input'),e=>e.valueAsNumber);
    const candidate={...item,a:v.slice(0,2),b:item.b?v.slice(2):null};
    if(!v.every(Number.isInteger)||!allowed(room.points,candidate))return say('Проверь координаты и отступ от стен.');
    snapshot();room.items[active]=candidate;update();
   };
   get('removeItem').onclick=()=>{snapshot();room.items.splice(active,1);active=-1;update()};
  }
 }
 function init(){
  const plan=get('plan');
  get('catalog').onchange=e=>{choices[tool]=+e.target.value};
  get('properties').onchange=e=>{
   if(e.target.dataset.variant!==undefined){
    const obj={...room.items[active],variant:+e.target.value};
    if(!allowed(room.points,obj)){paint();return say('Для этой модели недостаточно места у стены.')}
    snapshot();room.items[active]=obj;update();
   }
   if(e.target.dataset.part!==undefined){part=e.target.value;paint()}
   if(e.target.dataset.step!==undefined)step=Number(e.target.value);
  };
  get('properties').onclick=e=>{
   if(e.target.dataset.delta)nudge(...e.target.dataset.delta.split(',').map(Number));
  };
  document.addEventListener?.('keydown',e=>{
   if(view!=='plan'||active<0||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.ctrlKey||e.altKey||e.metaKey)return;
   const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(d){e.preventDefault();nudge(...d)}
  });
  get('tabs').onclick=e=>{if(e.target.dataset.id)tab(e.target.dataset.id)};
  get('tools').onclick=e=>{if(e.target.dataset.tool!==undefined){tool=+e.target.dataset.tool;tape.length=0;start=null;active=selected=-1;update()}};
  plan.onpointerdown=e=>{
   if(!model||e.button!==0)return;
   const target=e.target.closest('[data-item]'),wall=e.target.closest('[data-wall]');
   if(tool===4&&room.valid){
    if(tape.length===2)tape.length=0;
    tape.push(snap(coord(e),tape[0]?.p,13/scale,Number(target?.dataset.item),Number(wall?.dataset.wall)));
    paint();return;
   }
   const hole=e.target.closest('[data-opening]');
   if(hole&&typeof flat!=='undefined'){
    active=-1;selected=+hole.dataset.wall;start=null;flat.grab(+hole.dataset.opening,coord(e));
    plan.setPointerCapture(e.pointerId);update();return;
   }
   if(target){
    active=+target.dataset.item;selected=-1;start=null;
    part=e.target.closest('[data-handle]')?.dataset.handle||'both';
    move={p:coord(e),item:room.items[active],changed:false};
    plan.setPointerCapture(e.pointerId);paint();return;
   }
   if(wall&&(tool<0||wall.tagName.toLowerCase()==='g'||!room.valid)){
    active=-1;selected=+wall.dataset.wall;start=null;update();
    const input=get('fields').querySelectorAll('input')[selected];input.focus({preventScroll:true});input.select();return;
   }
   if(!room.valid)return;
   const a=coord(e);
   if(tool<0){active=selected=-1;update();return}
   if(tool>1&&!start){
    if(!contains(room.points,a,24))return say('Выбери начало внутри комнаты.');
    start=a;paint();return;
   }
   const item=start?{type:tool,a:start,b:a}:{type:tool,a};
   item.variant=choices[tool];
   if(!allowed(room.points,item))return say('Объект должен помещаться внутри контура.');
   snapshot();room.items.push(item);active=room.items.length-1;selected=-1;start=null;part='both';update();
  };
  plan.onpointermove=e=>{
   if(typeof flat!=='undefined'&&flat.slide(coord(e))){paint();return}
   if(!move)return;
   const delta=coord(e).map((v,k)=>Math.round((v-move.p[k])/step)*step);
   const item=shiftItem(move.item,...delta,part);
   if(!allowed(room.points,item))return;
   if(!move.changed){snapshot();move.changed=true}
   room.items[active]=item;paint();
  };
  plan.onlostpointercapture=()=>{if(typeof flat!=='undefined'&&flat.drop())return;if(move){move=null;update()}};
  get('back').onclick=()=>{if(history.length){if(typeof flat!=='undefined')flat.change();tape.length=0;const restored=JSON.parse(history.pop());[room.items,room.walls]=restored;if(typeof flat!=='undefined')flat.restore(restored[2]);start=null;active=-1;update()}};
  get('wallType').onchange=e=>{snapshot();room.walls[selected]=+e.target.value;update()};
  get('finishType').addEventListener('change',output);
  get('fields').addEventListener('focusin',()=>{active=-1;paint()});
  reset();
 }
 function canReplace(){
  return !(room.items.length||room.walls.some(Boolean))||
   confirm('Новый контур заменит расстановку и профили. Продолжить?');
 }
 return {room,snapshot,apply,init,reset,tab,allowed,foot,snap,spec,catalog,totals,project,canReplace};
})();

