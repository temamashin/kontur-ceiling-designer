const flat=(()=>{
 const copy=o=>JSON.parse(JSON.stringify(o));
 const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const opt=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
 const number=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:3});
 const money=n=>number(n/100)+' ₽';
 const settings=['finishType','paint','kelvin','fov','power'];
 let project,index=0,id=null,rev=0,dirty=false,busy=false,serial=0;
 const current=()=>project.rooms[index];
 function message(text,error=false){
   $('msg').textContent=text;$('msg').classList.toggle('bad',error);
 }
 function change(){dirty=true;serial++;message('Есть несохранённые изменения')}
 function modal(title,html){
   $('sheetTitle').textContent=title;$('sheetBody').innerHTML=html;
   if(!$('sheet').open)$('sheet').showModal();
 }
 async function request(body,path='/project'){
   const r=await fetch(path,{method:'POST',headers:{'X-Sketch':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
   if(!r.ok)throw Error('Сервер недоступен. Проверь окно Start.bat.');
   if(r.headers.get('content-type').includes('application/pdf'))return r.blob();
   const data=await r.json();if(data.error)throw Error(data.error);
   return data;
 }
 function rectangle(name,w=4200,d=3500){
   return {name,height:2700,rect:true,settings:{},items:[],walls:[0,0,0,0],holes:[],extras:{},
    points:[[0,0],[w,0],[w,d],[0,d]],exact:true,
    model:{size:[600,440],points:[[90,45],[510,45],[510,395],[90,395]],dirs:['R','D','L','U'],values:[w,d,w,d]}};
 }
 function rates(){
   const list=[];
   function add(key,name,unit,price=null){list.push({key,name,unit,price,enabled:true})}
   ['Белое матовое','Сатин','Глянец','Графит'].forEach((name,i)=>add('sheet'+i,'Полотно · '+name,'м²',i===0?600:null));
   add('sheetWork','Монтаж полотна','м²',350);
   ['ПВХ премиум','Теневой профиль','Парящий Альтеза','Скрытый карниз'].forEach((name,i)=>{
     add('wall'+i,name,'м',[120,null,1600,null][i]);
     add('work'+i,'Монтаж · '+name,'м',[200,null,850,null][i]);
   });
   add('tape','Лента Lumistar','м',670);
   add('insert','Вставка ПВХ','м',70);add('insertWork','Монтаж вставки','м',80);
   layout.catalog.forEach((group,i)=>group.forEach(([name],v)=>add('item'+i+'_'+v,name,i<2?'шт.':'м',(i===2&&v===0)||(i===0&&v===4)?1800:null)));
   add('lineWork','Монтаж световой линии','м',1500);
   add('lineTape','Лента 24 В, 17 Вт','м',750);
   add('extra0','Блок питания Lumistar','шт.',1650);add('extra1','Блок 24 В, 100 Вт','шт.',2100);
   add('extra2','Проводка кабеля','ед.',3000);add('extra3','Установка выключателя','шт.',500);
   add('extra4','Карниз AM в ванную','ед.',3500);
   return list;
 }
 function fresh(demo=false){
   const p={client:demo?'Пример':'',title:demo?'Квартира · демо':'Новый объект',rooms:[rectangle('Гостиная')],rates:rates()};
   if(demo){
     const a=p.rooms[0],b=rectangle('Спальня',3600,3200),c=rectangle('Кухня',3200,3000);
     p.rooms.push(b,c);
     a.holes=[{wall:0,offset:1150,width:1900,height:1450,sill:850},
       {wall:1,offset:1300,width:900,height:2100,sill:0,link:'A'},
       {wall:2,offset:1600,width:900,height:2100,sill:0,link:'B'}];
     b.holes=[{wall:3,offset:1100,width:900,height:2100,sill:0,link:'A'},{wall:0,offset:1050,width:1500,height:1400,sill:900}];
     c.holes=[{wall:0,offset:1100,width:900,height:2100,sill:0,link:'B'},{wall:1,offset:700,width:1500,height:1400,sill:900}];
     a.items=[{type:2,variant:0,a:[600,800],b:[3600,800]}];a.walls[0]=2;
     b.settings.paint=1;c.settings.paint=3;
     for(const r of [b,c])r.items=[{type:2,variant:0,a:[800,700],b:[800,2400]}];
   }
   return p;
 }
 function capture(){
   if(!model)return false;
   const room=current();
   project.title=$('flatName').value.trim()||'Объект';project.client=$('clientName').value.trim()||'Без имени';
   room.name=$('roomName').value.trim()||'Комната '+(index+1);
   room.model=copy(model);room.model.values=Array.from($('fields').querySelectorAll('input'),i=>i.value);
   room.height=$('height').value;room.rect=$('rect').checked;
   for(const k of settings)room.settings[k]=$(k).tagName==='SELECT'?$(k).selectedIndex:$(k).value;
   const state=layout.room;
   Object.assign(room,copy({points:state.points,items:state.items,walls:state.walls,exact:state.exact}));
   return true;
 }
 function roomMenu(){
   $('roomList').innerHTML=project.rooms.map((r,i)=>opt(i,r.name)).join('');
   $('roomList').value=index;$('removeRoom').disabled=project.rooms.length===1;
 }
 function show(i,tab='plan'){
   index=i;version++;tracing(false);
   const r=current();
   roomMenu();$('roomName').value=r.name;$('height').value=r.height;
   $('readError').textContent='';$('degrees').textContent=(r.settings.fov??105)+'°';
   for(const k of settings){
     if($(k).tagName==='SELECT')$(k).selectedIndex=r.settings[k]??0;
     else $(k).value=r.settings[k]??(k==='fov'?105:75);
   }
   if(url?.startsWith('blob:'))URL.revokeObjectURL(url);
   url=r.photo||'';
   const [w,h]=r.model.size;
   base=url?'<image href="'+esc(url)+'" width="'+w+'" height="'+h+'"/>':
    '<polygon points="'+r.model.points.join(' ')+'" fill="#d2eee9" stroke="#14685f" stroke-width="4"/>';
   layout.reset();interior.set(null);
   render(copy(r.model),r.rect);
   layout.room.items=copy(r.items);layout.room.walls=copy(r.walls);
   update();layout.tab(tab);
 }
 function openData(data,key=null,revision=0){
   project=data;id=key;rev=revision;dirty=false;serial++;
   $('clientName').value=data.client;$('flatName').value=data.title;
   show(0);message(key?'Проект загружен':'Сохрани проект перед закрытием. Фото и замеры хранятся на этом компьютере.');
 }
 async function list(){
   const result=await request({action:'list'});
   $('projects').innerHTML=opt('','Мои проекты')+result.projects.map(([k,t])=>opt(k,t)).join('');
   $('projects').value=id||'';
 }
 async function save(asCopy){
   if(busy||!capture())return message('Дождись завершения загрузки или обведи контур.',true);
   busy=true;const stamp=serial;
   try{
     const r=await request({action:'save',id:asCopy?null:id,rev,data:project});
     id=r.id;rev=r.rev;dirty=stamp!==serial;
     await list();roomMenu();message(dirty?'Снимок сохранён. Остались новые изменения.':'Сохранено на компьютере · '+new Date().toLocaleTimeString('ru-RU'));
   }catch(e){message(e.message,true)}finally{busy=false}
 }
 function peer(h){
   if(!h.link)return null;
   for(const [i,r] of project.rooms.entries()){
     if(i===index)continue;
     const match=r.holes.find(o=>o.link===h.link);
     if(match)return {i,door:match};
   }
 }
 function removeLinks(links){
   for(const r of project.rooms)r.holes=r.holes.filter(o=>!o.link||!links.includes(o.link));
 }
 function replace(){
   if(current().holes.length&&!confirm('Заменить контур и убрать его окна и связанные двери?'))return false;
   removeLinks(current().holes.map(o=>o.link).filter(Boolean));current().holes=[];delete current().photo;
   change();return true;
 }
 async function photo(blob,stamp){
   const src=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(blob)});
   if(stamp===version)current().photo=src;
 }
 function length(p,i){
   if(!p[i])return 0;
   const [x,y]=p[i],[u,v]=p[(i+1)%p.length];return Math.hypot(u-x,v-y);
 }
 function fits(p,height,o,holes){
   return o.offset>=0&&o.sill>=0&&o.width>0&&o.height>0&&o.offset+o.width<=length(p,o.wall)+.001&&
    o.sill+o.height<=Number(height)&&!holes.some(v=>v!==o&&v.wall===o.wall&&o.offset<v.offset+v.width&&v.offset<o.offset+o.width);
 }
 function openings(){
   return current().holes.filter(o=>fits(layout.room.points,$('height').value,o,current().holes));
 }
 function pass(door){
   const other=peer(door);if(!other||!capture())return;
   const dest=project.rooms[other.i];
   if(!fits(dest.points,dest.height,other.door,dest.holes))return message('Исправь размеры двери в соседней комнате.',true);
   show(other.i,'studio');interior.enter(other.door);
 }
 function draw(){
   const p=layout.room.points,usable=openings();
   const svg=$('plan').querySelector('#overlay');
   $('portals').innerHTML='<b>'+esc(current().name)+'</b>';
   current().holes.forEach((o,j)=>{
     if(!usable.includes(o))return;
     const a=p[o.wall],b=p[(o.wall+1)%p.length];
     const at=d=>layout.project(a.map((x,k)=>x+(b[k]-x)*d/length(p,o.wall)));
     const u=at(o.offset),v=at(o.offset+o.width);
     svg?.insertAdjacentHTML('beforeend','<g pointer-events="none"><path d="M'+u+' L'+v+'" stroke="'+(o.link?'#ffcd79':'#66caff')+'" stroke-width="10"/><path d="M'+u+' L'+v+'" stroke="#12394b" stroke-width="3"/>'+label((u[0]+v[0])/2,(u[1]+v[1])/2+18,(o.link?'Д':'О')+(j+1),'#fff',14)+'</g>');
     const other=peer(o);
     if(other){
       const btn=document.createElement('button');btn.textContent='→ '+project.rooms[other.i].name;btn.onclick=()=>pass(o);$('portals').append(btn);
     }
   });
   $('holes').textContent='Окна и двери · '+current().holes.length+(usable.length!==current().holes.length?' ⚠':'');
 }
 function holeForm(edit=-1){
   if(!capture())return;
   const r=current(),old=r.holes[edit],other=old&&peer(old);
   const wallList=zone=>zone.points.map((_,i)=>opt(i,'Стена '+(i+1)+' · '+Math.round(length(zone.points,i))+' мм')).join('');
   const input=(key,title,val)=>'<label>'+title+'<input id="'+key+'" type="number" min="0" step="1" value="'+val+'"></label>';
   modal('Окна и двери · '+r.name,`<p>Размеры в мм. Отступ измеряй от начала стены по стрелке обхода. Окно не меняет длину потолочного профиля.</p>
   <div id="openList">${r.holes.map((o,i)=>'<p>'+(fits(r.points,r.height,o,r.holes)?'':'⚠ ')+(o.link?'Дверь → '+esc(project.rooms[peer(o)?.i]?.name||'?'):'Окно')+' · стена '+(o.wall+1)+' · '+o.width+' × '+o.height+' · отступ '+o.offset+' <button data-edit="'+i+'">Изменить</button><button data-del="'+i+'">Убрать</button></p>').join('')}</div>
   <h3>${old?'Изменить проём':'Добавить проём'}</h3>
   <div class="bar" id="holeForm"><label>Тип<select id="kind" ${old?'disabled':''}><option>Окно</option><option>Дверь</option></select></label>
   <label>Стена<select id="side">${wallList(r)}</select></label>
   ${input('offset','Отступ',old?.offset??600)}${input('wide','Ширина',old?.width??1400)}${input('high','Высота',old?.height??1400)}${input('sill','От пола',old?.sill??900)}</div>
   <div class="bar" id="destination"><select id="targetRoom">${project.rooms.map((v,i)=>i===index?'':opt(i,v.name)).join('')}</select><select id="targetWall"></select>${input('otherOffset','Отступ с другой стороны',other?.door.offset??600)}</div>
   <p id="holeError" class="bad"></p><button class="primary" id="putHole">${old?'Сохранить изменения':'Добавить'}</button>`);
   $('kind').selectedIndex=old?.link?1:0;$('side').value=old?.wall??Math.max(0,selected);
   if(other)$('targetRoom').value=other.i;
   function destinations(){
     const target=project.rooms[$('targetRoom').value];
     $('targetWall').innerHTML=target?wallList(target):'';
     if(other&&target===project.rooms[other.i])$('targetWall').value=other.door.wall;
   }
   function kind(){
     const door=$('kind').selectedIndex===1;
     $('destination').hidden=!door;$('sill').disabled=door;
     if(!old){$('wide').value=door?900:1400;$('high').value=door?2100:1400;$('sill').value=door?0:900}
   }
   $('targetRoom').onchange=destinations;$('kind').onchange=kind;kind();destinations();
   $('openList').onclick=e=>{
     const d=e.target.dataset;
     if(d.edit!==undefined)return holeForm(+d.edit);
     if(d.del!==undefined){
       const [removed]=r.holes.splice(+d.del,1);if(removed.link)removeLinks([removed.link]);
       change();update();holeForm();
     }
   };
   $('putHole').onclick=()=>{
     const num=k=>$(k).valueAsNumber,door=$('kind').selectedIndex===1;
     const error=t=>$('holeError').textContent=t;
     if(!r.exact||!Number(r.height))return error('Подтверди план и укажи высоту потолка.');
     const o={wall:+$('side').value,offset:num('offset'),width:num('wide'),height:num('high'),sill:num('sill')};
     if(!Object.values(o).every(Number.isInteger)||!fits(r.points,r.height,o,r.holes.filter(x=>x!==old)))return error('Проём выходит за стену, пересекает другой проём или размер задан не в целых мм.');
     let dest,back;
     if(door){
       dest=project.rooms[$('targetRoom').value];
       if(!dest?.exact)return error('Добавь вторую комнату с подтверждённым планом.');
       o.link=old?.link||crypto.randomUUID();
       back={...o,wall:+$('targetWall').value,offset:num('otherOffset')};
       if(!Number.isInteger(back.offset)||!fits(dest.points,dest.height,back,dest.holes.filter(x=>x!==other?.door)))return error('Проверь отступ, высоту и свободное место во второй комнате.');
     }
     if(old)r.holes.splice(edit,1);
     if(old?.link)removeLinks([old.link]);
     r.holes.push(o);if(dest)dest.holes.push(back);
     change();update();holeForm();
   };
 }
 function calculate(p){
   const issues=[],zones=[];
   for(const r of p.rooms){
     if(!r.exact||r.items.some(o=>!layout.allowed(r.points,o))){
       issues.push(r.name+' — проверь размеры комнаты и положение объектов');continue;
     }
     if(r.holes.some(o=>!fits(r.points,r.height,o,r.holes)))issues.push(r.name+' — проверь проёмы');
     const t=layout.totals(r.points,r.items,r.walls);
     const quantities={...r.extras,sheetWork:t.area,tape:t.lengths[2],insert:t.lengths[0],insertWork:t.lengths[0],lineWork:t.qty[2],lineTape:t.qty[2]};
     quantities['sheet'+(r.settings.finishType||0)]=t.area;
     t.lengths.forEach((v,i)=>quantities['wall'+i]=quantities['work'+i]=v);
     for(const o of r.items){
       const key='item'+o.type+'_'+(o.variant||0);
       quantities[key]=(quantities[key]||0)+(o.b?Math.hypot(o.b[0]-o.a[0],o.b[1]-o.a[1])/1000:1);
     }
     const rows=[];
     for(const rate of p.rates){
       const qty=Math.round((quantities[rate.key]||0)*1000)/1000;
       if(!qty||!rate.enabled)continue;
       if(!rate.name.trim()||rate.price===null||rate.price<0||!Number.isFinite(rate.price)){
         issues.push(r.name+' — заполни цену и название: '+rate.name);continue;
       }
       const cents=Math.round(rate.price*100);
       rows.push({name:rate.name,unit:rate.unit,qty,rate:cents,sum:Math.round(Math.round(qty*1000)*cents/1000)});
     }
     if(!rows.length)issues.push(r.name+' — нет оплачиваемых позиций');
     zones.push({name:r.name,rows,total:rows.reduce((n,row)=>n+row.sum,0)});
   }
   return {zones,issues,total:zones.reduce((n,z)=>n+z.total,0),client:p.client,title:p.title};
 }
 function prices(){
   if(!capture())return;
   const r=current();
   modal('Прайс проекта',`<p>Начальные цены взяты из одной сметы. Проверь их перед отправкой. Пустая цена требует уточнения. Галочка включает позицию во всей квартире.</p>
    <p>Количество дополнительных позиций указывай для комнаты «${esc(r.name)}». Остальные рассчитываются по плану.</p>
    <div class="bar"><button id="extra">＋ Добавить позицию</button><button id="toBill" class="primary">Проверить смету</button></div>
    <div class="flow"><table><thead><tr><th>Вкл.</th><th>Материал или работа</th><th>Ед.</th><th>Цена, ₽</th><th>Количество</th></tr></thead><tbody id="rateRows">
    ${project.rates.map((o,i)=>'<tr data-index="'+i+'"><td><input type="checkbox" data-field="enabled" '+(o.enabled?'checked':'')+'></td><td><input type="text" data-field="name" maxlength="70" value="'+esc(o.name)+'"></td><td>'+
      (o.key.startsWith('extra')?'<select data-field="unit">'+['шт.','м','м²','ед.'].map(v=>'<option '+(o.unit===v?'selected':'')+'>'+v+'</option>').join('')+'</select>':o.unit)+
      '</td><td><input data-field="price" type="number" step=".01" min="0" placeholder="Уточни" value="'+(o.price??'')+'"></td><td>'+
      (o.key.startsWith('extra')?'<input type="number" min="0" step=".001" data-field="qty" value="'+(r.extras[o.key]||0)+'">':'По плану')+'</td></tr>').join('')}
    </tbody></table></div><p>Для замены модели можно изменить название и цену. Геометрия обозначения останется прежней.</p>`);
   $('rateRows').onchange=e=>{
     const t=e.target,k=t.dataset.field,o=project.rates[t.closest('tr').dataset.index];
     if(k==='enabled')o.enabled=t.checked;
     else if(k==='qty')r.extras[o.key]=Number.isFinite(t.valueAsNumber)&&t.valueAsNumber>=0?t.valueAsNumber:0;
     else if(k==='price')o.price=t.value===''||t.valueAsNumber<0?null:Math.round(t.valueAsNumber*100)/100;
     else if(k==='unit'||k==='name')o[k]=t.value;
     change();
   };
   $('extra').onclick=()=>{
     project.rates.unshift({key:'extra'+crypto.randomUUID(),name:'Новая позиция',price:null,unit:'шт.',enabled:true});
     change();prices();$('rateRows').querySelector('input[type=text]').select();
   };
   $('toBill').onclick=estimate;
 }
 function estimate(){
   if(!capture())return;
   const b=calculate(project);
   modal('Смета · '+b.title,`<div class="bar"><button id="toPrices">Изменить прайс</button>
    <button class="primary" id="pdf" ${b.issues.length?'disabled':''}>Скачать PDF</button></div>
    <div id="issues" class="bad">${b.issues.map(esc).join('<br>')}</div>
    <h3>${b.issues.length?'Только заполненные строки':'Итого по квартире'} · ${money(b.total)}</h3>
    <p>Проверь монтаж, расходники и дополнительные работы. Запас материалов не включён.</p>
    ${b.zones.map(z=>'<h3>'+esc(z.name)+' · '+money(z.total)+'</h3><div class="flow"><table><tr><th>Позиция</th><th>Количество</th><th>Цена</th><th>Сумма</th></tr>'+
       z.rows.map(row=>'<tr><td>'+esc(row.name)+'</td><td>'+number(row.qty)+' '+esc(row.unit)+'</td><td>'+money(row.rate)+'</td><td>'+money(row.sum)+'</td></tr>').join('')+'</table></div>').join('')}`);
   $('toPrices').onclick=prices;
   $('pdf').onclick=async()=>{
     try{
       const pdf=await request(b,'/pdf'),a=document.createElement('a');
       a.href=URL.createObjectURL(pdf);a.download='Смета_'+project.title+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
     }catch(e){$('issues').textContent=e.message}
   };
 }
 function init(){
   const leave=()=>!busy&&(!dirty||confirm('Продолжить без сохранения текущих изменений?'));
   function addRectangle(newFile){
     const title=newFile?'Новый проект · первая комната':'Добавить комнату';
     modal(title,'<p>Для прямоугольной комнаты введи размеры в мм. Для сложного контура выбери «По эскизу», затем загрузи фото.</p>'+
       '<div class="bar"><input id="newName" placeholder="Название комнаты" maxlength="50" value="Комната '+(newFile?1:project.rooms.length+1)+'">'+
       '<input type="number" id="newW" placeholder="Ширина, мм"><input type="number" id="newD" placeholder="Длина, мм"><input type="number" id="newH" placeholder="Высота, мм"></div>'+
       '<p class="bad" id="newError"></p><div class="bar"><button id="newRect" class="primary">Построить прямоугольник</button><button id="newSketch">По эскизу</button></div>');
     function create(sketch){
       const [w,d,h]=['newW','newD','newH'].map(k=>$(k).valueAsNumber);
       if(!sketch&&![w,d,h].every(n=>Number.isInteger(n)&&n>0&&n<=99999)){
         $('newError').textContent='Заполни три размера в целых мм.';return;
       }
       const r=rectangle($('newName').value.trim()||'Комната',sketch?4200:w,sketch?3500:d);
       r.height=Number.isInteger(h)&&h>0?h:'';
       if(sketch){r.rect=r.exact=false;r.model.values=['','','','']}
       $('sheet').close();
       if(newFile){const p=fresh();p.rooms=[r];openData(p)}
       else{project.rooms.push(r);show(project.rooms.length-1)}
       change();
       if(sketch){layout.tab('source');$('photo').click()}
     }
     $('newRect').onclick=()=>create(false);$('newSketch').onclick=()=>create(true);
   }
   $('newProject').onclick=()=>{if(leave())addRectangle(true)};
   $('demoFlat').onclick=()=>{if(leave())openData(fresh(true))};
   $('saveProject').onclick=()=>save(false);$('copyProject').onclick=()=>save(true);
   $('openProject').onclick=async()=>{
     if(!$('projects').value||!leave())return;
     busy=true;
     try{const r=await request({action:'open',id:$('projects').value});openData(r.data,r.id,r.rev)}
     catch(e){message(e.message,true)}finally{busy=false}
   };
   $('roomList').onchange=e=>{const target=+e.target.value;if(capture())show(target);else e.target.value=index};
   $('addRoom').onclick=()=>{
     if(!capture())return;
     addRectangle(false);
   };
   $('removeRoom').onclick=()=>{
     if(project.rooms.length<2||!confirm('Удалить комнату и связанные с ней двери?'))return;
     capture();removeLinks(current().holes.map(o=>o.link).filter(Boolean));project.rooms.splice(index,1);show(0);change();
   };
   $('roomName').onchange=()=>{if(capture()){roomMenu();draw()}};
   $('holes').onclick=()=>holeForm();$('closeSheet').onclick=()=>$('sheet').close();
   $('prices').onclick=prices;$('estimate').onclick=estimate;
   $('walk').onclick=e=>{if(e.target.dataset.w)interior.walk(...e.target.dataset.w.split(',').map(Number))};
   document.addEventListener('keydown',e=>{
     if($('studioPane').hidden||$('sheet').open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey)return;
     const dir={KeyW:[1,0],KeyA:[0,-1],KeyS:[-1,0],KeyD:[0,1]}[e.code];
     if(dir){e.preventDefault();interior.walk(...dir)}
   });
   document.addEventListener('input',e=>{if(!['projects','roomList','angle'].includes(e.target.id))change()});
   window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
   openData(fresh(true));list().catch(e=>message(e.message,true));
 }
 return {init,pass,draw,openings,photo,replace,change,calculate,fresh,fits};
})();
flat.init();
