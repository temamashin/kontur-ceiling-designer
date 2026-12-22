// Single-room workspace. Legacy apartments can only be imported as copies.
globalThis.flat=(()=>{
 const copy=o=>JSON.parse(JSON.stringify(o));
 const settings=['finishType','paint','kelvin','fov','power','daylight','decor','engine'];
 let id=null,rev=0,dirty=false,serial=0,busy=false,photoData='',entries=[];
 function message(text,error=false){
   $('msg').textContent=text;$('saveProject').textContent=id?'Сохранить изменения':'Сохранить';$('msg').classList.toggle('bad',error);
 }
 function change(){dirty=true;serial++;message('Есть несохранённые изменения')}
 function leave(){return !busy&&(!dirty||confirm('Продолжить без сохранения изменений?'))}
 async function request(body){
   const r=await fetch('/project',{method:'POST',headers:{'X-Sketch':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
   if(!r.ok)throw Error('Сервер недоступен. Проверь Start.bat.');
   const data=await r.json();if(data.error)throw Error(data.error);
   return data;
 }
 function rectangle(w,d,height){
   const k=Math.min(440/w,340/d);
   return {name:'Комната',height,rect:true,settings:{},items:[],walls:[0,0,0,0],
    model:{size:[600,440],points:[[80,50],[80+w*k,50],[80+w*k,50+d*k],[80,50+d*k]],dirs:['R','D','L','U'],values:[w,d,w,d]}};
 }
 function capture(){
   const state=layout.room;
   const name=$('title').value.trim()||'Комната';
   const room={name,height:$('height').value,rect:$('rect').checked,settings:{},photo:photoData,placements:custom,
    model:copy(model),items:state.items,walls:state.walls};
   room.model.values=Array.from($('fields').querySelectorAll('input'),i=>i.value);
   for(const k of settings)room.settings[k]=$(k).tagName==='SELECT'?$(k).selectedIndex:$(k).value;
   return {single:true,title:name,rooms:[room]};
 }
 function show(r,key=null,revision=0){
   custom=copy(r.placements??null);dragHole=null;id=key;rev=revision;dirty=false;serial++;version++;tracing(false);
   $('title').value=r.name;$('height').value=r.height||2700;
   $('readError').textContent='';$('degrees').textContent=(r.settings.fov??105)+'°';
   for(const k of settings){
     if($(k).tagName==='SELECT')$(k).selectedIndex=r.settings[k]??0;
     else $(k).value=r.settings[k]??(k==='fov'?105:75);
   }
   if(url?.startsWith('blob:'))URL.revokeObjectURL(url);
   photoData=r.photo||'';
   const [w,h]=r.model.size;
   base=photoData?'<image href="'+photoData+'" width="'+w+'" height="'+h+'"/>':
    '<polygon points="'+r.model.points.join(' ')+'" fill="#d2eee9" stroke="#14685f" stroke-width="4"/>';
   layout.reset();interior.set(null);
   render(copy(r.model),r.rect);
   layout.room.items=copy(r.items);layout.room.walls=copy(r.walls);
   update();layout.tab('plan');message('');
 }
 async function menu(){
   $('fileError').textContent='';$('sheet').showModal();$('projects').replaceChildren();$('openProject').disabled=true;
   $('legacyNote').textContent='Загрузка…';
   try{
     entries=(await request({action:'rooms'})).rooms;
     entries.forEach(([key,i,title,single],n)=>$('projects').add(new Option(title+(single?'':' · из квартиры')+' · '+key.slice(0,5),n,false,key===id)));
     $('openProject').disabled=!entries.length;
     $('legacyNote').textContent=!entries.length?'Сохранённых комнат пока нет.':entries.some(e=>!e[3])?
      'Комнаты старых квартир открываются как отдельные копии. Оригиналы останутся без изменений.':'';
   }catch(e){$('legacyNote').textContent=e.message}
 }
 async function save(asCopy){
   if(busy||!model)return message('Сначала загрузи эскиз или замкни контур.',true);
   busy=true;const stamp=serial;
   try{
     const r=await request({action:'save',id:asCopy?null:id,rev,data:capture()});
     id=r.id;rev=r.rev;dirty=stamp!==serial;
     message(dirty?'Есть новые изменения':'Сохранено в «Проекты» · '+$('title').value+' · '+id.slice(0,5));
   }catch(e){message(e.message,true)}finally{busy=false}
 }
 async function photo(blob,stamp){
   const src=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(blob)});
   if(stamp===version)photoData=src;
 }
 function defaults(){
   const p=layout.room.points,h=Number($('height').value);
   const sides=p.map(([x,y],wall)=>{
     const [a,b]=p[(wall+1)%p.length];
     return {wall,len:Math.hypot(a-x,b-y)};
   }).sort((a,b)=>b.len-a.len);
   const result=[];
   function add(side,width,height,sill,door){
     if(!side||side.len<width+200||h<height+sill+50)return;
     result.push({wall:side.wall,offset:Math.round((side.len-width)/2),width,height,sill,door});
   }
   add(sides[0],1400,1400,900,false);
   const opposite=(sides[0]?.wall+Math.floor(p.length/2))%p.length;
   add(sides.find(s=>s.wall===opposite&&s.len>=1100)||sides[1],900,2100,0,true);
   return result;
 }
 let custom=null,dragHole=null;
 function side(i){
   const p=layout.room.points,a=p[i],b=p[(i+1)%p.length];
   const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
   return {len,at:t=>[a[0]+t*dx/len,a[1]+t*dy/len],along:q=>((q[0]-a[0])*dx+(q[1]-a[1])*dy)/len};
 }
 function definitions(){return custom??defaults().map(({wall,door})=>({wall,door,center:.5}))}
 function place(o,others){
   const {wall,door}=o,len=side(wall).len;
   const width=door?900:1400,height=door?2100:1400,sill=door?0:900;
   if(Number($('height').value)<height+sill+50||len<width+200)return null;
   const wanted=Math.round(o.center*len-width/2);
   const offsets=[Math.max(100,Math.min(Math.floor(len-width-100),wanted)),100,Math.floor(len-width-100)];
   for(const v of others)if(v.wall===wall)offsets.push(v.offset-width-100,v.offset+v.width+100);
   const offset=offsets.filter(d=>d>=100&&d+width+100<=len&&others.every(v=>v.wall!==wall||
     d+width+100<=v.offset||v.offset+v.width+100<=d)).sort((a,b)=>Math.abs(a-wanted)-Math.abs(b-wanted))[0];
   return offset===undefined?null:{wall,door,width,height,sill,offset};
 }
 function openings(){
   const list=[];
   definitions().forEach((o,i)=>{
     const v=place(o,list);if(v)list.push({...v,i});
   });
   return list;
 }
 function toggle(door,checked){
   if(selected<0)return;
   const entries=copy(definitions().filter(o=>o.wall!==selected||o.door!==door));
   if(checked){
     const o={wall:selected,door,center:.5};
     let placed=place(o,openings());
     const neighbor=entries.find(x=>x.wall===selected);
     if(!placed&&neighbor&&side(selected).len>=2600){
       const first=place({...neighbor,center:0},[]);
       if(first){
         placed=place(o,[first]);
         neighbor.center=(first.offset+first.width/2)/side(selected).len;
       }
     }
     if(!placed){
       drawControls();$('openingTip').textContent='Недостаточно места. Проверь длину стены, высоту и соседний проём.';return;
     }
     o.center=(placed.offset+placed.width/2)/side(selected).len;entries.push(o);
   }
   layout.snapshot();custom=entries;update();
 }
 function drawControls(){
   const items=definitions().filter(o=>o.wall===selected);
   $('hasWindow').checked=items.some(o=>!o.door);
   $('hasDoor').checked=items.some(o=>o.door);
   const placed=openings().filter(o=>o.wall===selected);
   $('openingTip').textContent=items.length!==placed.length?'Проём не помещается. Сними галочку или исправь размеры.':
    placed.length?placed.map(o=>(o.door?'Дверь':'Окно')+' · отступ '+o.offset+' мм').join(' / ')+' от начала стены. Перетащи цветную полосу.':'Отметь нужный проём.';
 }
 function draw(){
   if(selected>=0)drawControls();
   const svg=$('plan').querySelector('#overlay');
   if(!svg)return;
   openings().forEach(o=>{
     const s=side(o.wall),a=layout.project(s.at(o.offset)),b=layout.project(s.at(o.offset+o.width));
     const color=o.door?'#ffc478':'#77d6ff';
     const path='M'+a+' L'+b;
     svg.insertAdjacentHTML('beforeend','<g data-opening="'+o.i+'" data-wall="'+o.wall+'"><path d="'+path+'" stroke="transparent" stroke-width="24"/><path d="'+path+'" stroke="'+color+'" stroke-width="12"/><path d="'+path+'" stroke="#12394b" stroke-width="3"/><g transform="translate('+((a[0]+b[0])/2)+' '+((a[1]+b[1])/2)+')"><circle r="11" fill="'+color+'"/>'+label(0,0,o.door?'Д':'О','#12394b',14)+'</g></g>');
   });
 }
 function grab(i,q){
   const list=definitions(),o=list[i],s=side(o.wall),v=openings().find(x=>x.i===i);
   dragHole={i,list,start:s.along(q),center:v.offset+v.width/2,changed:false};
 }
 function slide(q){
   if(!dragHole)return false;
   const d=dragHole,o=d.list[d.i],s=side(o.wall);
   const candidate={...o,center:(d.center+s.along(q)-d.start)/s.len};
   const pos=place(candidate,openings().filter(v=>v.i!==d.i));
   if(pos){
     if(!d.changed){layout.snapshot();d.changed=true}
     custom=copy(d.list);custom[d.i].center=(pos.offset+pos.width/2)/s.len;
   }
   return true;
 }
 function drop(){if(!dragHole)return false;dragHole=null;update();return true}
 function portable(){
   return {format:'kontur',version:1,room:capture().rooms[0]};
 }
 function validate(file){
   const r=file?.room,m=r?.model;
   const pair=p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<1e7);
   const whole=(v,n)=>Number.isInteger(v)&&v>=0&&v<n;
   const check=b=>{if(!b)throw Error('Файл не подходит. Выбери проект .kontur.json, созданный в «Контуре».')};
   check(file?.format==='kontur'&&file.version===1&&typeof r?.name==='string'&&pair(m?.size)&&m.size.every(v=>v>0));
   check(Array.isArray(m.points)&&m.points.length>=3&&m.points.length<=200&&m.points.every(pair));
   const n=m.points.length;
   check([m.dirs,m.values,r.walls].every(a=>Array.isArray(a)&&a.length===n));
   check(m.dirs.every(d=>['R','D','L','U','X'].includes(d))&&r.walls.every(w=>whole(w,4)));
   check(m.values.every(x=>typeof x==='string'||Number.isFinite(x))&&typeof r.rect==='boolean');
   check(Array.isArray(r.items)&&r.items.length<=3000&&r.items.every(i=>i&&whole(i.type,4)&&whole(i.variant??0,layout.catalog[i.type].length)&&pair(i.a)&&(i.type>=2?pair(i.b):!i.b)));
   check(r.placements===null||Array.isArray(r.placements)&&r.placements.length<=2*n&&r.placements.every(o=>o&&whole(o.wall,n)&&typeof o.door==='boolean'&&Number.isFinite(o.center)&&o.center>=0&&o.center<=1));
   check(typeof r.photo==='string'&&(!r.photo||/^data:image\/(?:png|jpeg|webp|bmp|gif|avif);base64,[a-zA-Z0-9+/]+=*$/.test(r.photo)));
   check(r.settings&&[4,4,3].every((len,i)=>whole(r.settings[settings[i]],len)));
   check(Number(r.settings.fov)>=48&&Number(r.settings.fov)<=135&&Number(r.settings.power)>=0&&Number(r.settings.power)<=100);
   return r;
 }
 function download(){
   if(!model){$('fileError').textContent='Сначала замкни контур.';return}
   const data=portable(),a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
   a.download=data.room.name.replace(/[^\p{L}\p{N} _-]/gu,'_')+'.kontur.json';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 async function importProject(e){
   const file=e.target.files[0];e.target.value='';
   if(!file||!leave())return;
   busy=true;
   try{
     if(file.size>64*1024*1024)throw Error('Файл больше 64 МБ');
     const r=validate(JSON.parse(await file.text()));
     show(r);$('sheet').close();change();message('Открыта копия из файла. Нажми «Сохранить», чтобы добавить её в проекты.');
   }catch(err){$('fileError').textContent=err instanceof SyntaxError?'Не удалось прочитать JSON. Проверь файл.':err.message}
   finally{busy=false}
 }

 function init(){
   $('hasWindow').onchange=e=>toggle(false,e.target.checked);
   $('hasDoor').onchange=e=>toggle(true,e.target.checked);
   $('exportFile').onclick=download;
   $('importFile').onclick=()=>$('projectFile').click();
   $('projectFile').onchange=importProject;
   $('manage').onclick=menu;$('closeSheet').onclick=()=>$('sheet').close();
   $('newForm').onsubmit=e=>{
     e.preventDefault();if(!leave())return;
     $('sheet').close();show(rectangle(...['newW','newD','newH'].map(k=>$(k).valueAsNumber)));change();
   };
   $('saveProject').onclick=()=>save(false);
   $('copyProject').onclick=()=>{$('sheet').close();save(true)};
   $('openProject').onclick=async()=>{
     if(!leave())return;
     const [key,i]=entries[+$('projects').value];
     busy=true;
     try{
       const r=await request({action:'open',id:key}),single=r.data.single;
       const room=r.data.rooms[i];
       if(!single)room.name=r.data.title+' · '+room.name;
       show(room,single?key:null,single?r.rev:0);
       $('sheet').close();if(!single)message('Копия комнаты. Исходная квартира сохранена отдельно.');
     }catch(e){$('legacyNote').textContent=e.message}finally{busy=false}
   };
   $('walk').onclick=e=>{if(e.target.dataset.w)interior.walk(...e.target.dataset.w.split(',').map(Number))};
   document.addEventListener('keydown',e=>{
     if($('studioPane').hidden||$('sheet').open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey)return;
     const dir={KeyW:[1,0],KeyA:[0,-1],KeyS:[-1,0],KeyD:[0,1]}[e.code];
     if(dir){e.preventDefault();interior.walk(...dir)}
   });
   document.addEventListener('input',e=>{if(!e.target.closest('dialog')&&e.target.id!=='angle')change()});
   window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
   show(rectangle(4200,3500,2700));
 }
 return {init,openings,photo,change,draw,grab,slide,drop,portable,validate,single:true,
  placements:()=>custom,restore:v=>custom=v??null,replace(){custom=null;change();return true}};
})();
flat.init();

