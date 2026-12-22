// Static edition. No client data is uploaded or placed in shared server storage.
const webStore=(()=>{
 let opened;
 function database(){
  if(!opened)opened=new Promise((resolve,reject)=>{
   const req=indexedDB.open('kontur-rooms-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('rooms',{keyPath:'id'});
   req.onerror=()=>reject(Error('Браузер заблокировал хранилище. Скачай проект через меню «Проекты».'));
   req.onsuccess=()=>resolve(req.result);
  });
  return opened;
 }
 return async body=>{
  const db=await database();
  return new Promise((resolve,reject)=>{
   const save=body.action==='save',tx=db.transaction('rooms',save?'readwrite':'readonly');
   const table=tx.objectStore('rooms');
   let answer;
   tx.onabort=()=>reject(Error('Не удалось сохранить данные браузера. Скачай копию в файл.'));
   tx.oncomplete=()=>answer?.error?reject(Error(answer.error)):resolve(answer);
   if(body.action==='rooms'){
    const rooms=[];answer={rooms};
    table.openCursor().onsuccess=e=>{
     const cursor=e.target.result;if(!cursor)return;
     const {id,data}=cursor.value;rooms.push([id,0,data.title,true]);cursor.continue();
    };
    return;
   }
   const id=body.id||crypto.randomUUID();
   table.get(id).onsuccess=e=>{
    const prior=e.target.result;
    if(!save){answer=prior||{error:'Проект не найден'};return}
    if(body.id&&(!prior||prior.rev!==body.rev)){answer={error:'Проект изменён. Сохрани отдельную копию.'};return}
    const rev=(prior?.rev||0)+1;
    table.put({id,rev,data:body.data});answer={id,rev};
   };
  });
 };
})();
