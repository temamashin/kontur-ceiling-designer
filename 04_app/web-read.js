// Extract the largest enclosed region and classify nearby digits entirely on device.
function rasterPlan({width:w,height:h,data},templates){
 const n=w*h,ink=new Uint8Array(n),labels=new Int32Array(n),queue=new Int32Array(n);
 const grey=new Uint8Array(n),integral=new Uint32Array((w+1)*(h+1));
 for(let y=0;y<h;y++){
  let sum=0;
  for(let x=0;x<w;x++){
   const k=y*w+x,i=k*4;
   grey[k]=(data[i]*3+data[i+1]*6+data[i+2])/10;
   sum+=grey[k];integral[(y+1)*(w+1)+x+1]=sum+integral[y*(w+1)+x+1];
  }
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const l=Math.max(0,x-18),r=Math.min(w,x+19),a=Math.max(0,y-18),b=Math.min(h,y+19);
  const s=w+1,avg=(integral[b*s+r]-integral[a*s+r]-integral[b*s+l]+integral[a*s+l])/((r-l)*(b-a));
  ink[y*w+x]=grey[y*w+x]<avg-18?1:0;
 }
 function groups(mask,value){
  labels.fill(0);const list=[];let seq=0;
  for(let k=0;k<n;k++){
   if(mask[k]!==value||labels[k])continue;
   let size=1,l=w,r=0,t=h,b=0;
   queue[0]=k;labels[k]=++seq;
   for(let j=0;j<size;j++){
    const p=queue[j],x=p%w,y=(p/w)|0;
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    for(let d=0;d<4;d++){
     if((d===0&&!x)||(d===1&&x===w-1))continue;
     const q=p+(d===0?-1:d===1?1:d===2?w:-w);
     if(mask[q]===value&&!labels[q]){labels[q]=seq;queue[size++]=q}
    }
   }
   if(size>24)list.push({l,r,t,b,size,k,id:seq});
  }
  return list;
 }
 const fat=new Uint8Array(n);
 for(let i=w+1;i<n-w-1;i++)if(ink[i])for(const offset of [-w,0,w])fat.fill(1,i+offset-1,i+offset+2);
 const region=groups(fat,0).filter(o=>o.l>0&&o.r<w-1&&o.t>0&&o.b<h-1&&o.size>5000).sort((a,b)=>b.size-a.size)[0];
 const fail=()=>{throw Error('Контур не распознан. Нажми «Обвести вручную» и отметь углы.')};
 if(!region)fail();
 const path=[],steps=[1,w,-1,-w];
 let pos=region.k,dir=0;
 do{
  path.push([pos%w,Math.floor(pos/w)]);
  dir=(dir+3)%4;
  let tries=0;
  while(labels[pos+steps[dir]]!==region.id){dir=(dir+1)%4;if(++tries>3)fail()}
  pos+=steps[dir];
  if(path.length>40000)fail();
 }while(pos!==region.k);
 const eps=Math.max(5,path.length*.0055);
 function simplify(a,b,depth=0){
  if(depth>70)fail();
  const [x,y]=path[a],[u,v]=path[b],dx=u-x,dy=v-y,len=Math.hypot(dx,dy)||1;
  let best=eps,split=-1;
  for(let i=a+1;i<b;i++){
   const d=Math.abs((path[i][0]-x)*dy-(path[i][1]-y)*dx)/len;
   if(d>best){best=d;split=i}
  }
  return split<0?[path[a]]:simplify(a,split,depth+1).concat(simplify(split,b,depth+1));
 }
 const extreme=sign=>path.reduce((j,p,i)=>sign*(p[0]+p[1]-path[j][0]-path[j][1])>0?i:j,0);
 const start=extreme(-1);
 path.push(...path.splice(0,start));const end=extreme(1);path.push(path[0]);
 const points=simplify(0,end).concat(simplify(end,path.length-1));
 // Merge near-collinear samples and small ripples without losing short returns.
 for(let i=0;i<points.length&&points.length>3;){
  const [a,b]=points[(i+points.length-1)%points.length],[x,y]=points[i],[c,d]=points[(i+1)%points.length];
  const u=x-a,v=y-b,s=c-x,t=d-y;
  if(u*s+v*t>0&&Math.abs(u*t-v*s)<.21*Math.hypot(u,v)*Math.hypot(s,t)){
   points.splice(i,1);i=Math.max(0,i-1);
  }else i++;
 }
 if(points.length<3||points.length>80)fail();
 const mid=[],dirs=points.map(([x,y],i)=>{
   const [u,v]=points[(i+1)%points.length],dx=u-x,dy=v-y;
   mid.push([(x+u)/2,(y+v)/2]);
   return Math.abs(dx)<.12*Math.abs(dy)?(dy>0?'D':'U'):Math.abs(dy)<.12*Math.abs(dx)?(dx>0?'R':'L'):'X';
 });
 const clusters=[];
 const digits=groups(ink,1).filter(o=>o.b-o.t>=12&&o.b-o.t<100&&o.r-o.l<1.25*(o.b-o.t)).sort((a,b)=>a.l-b.l);
 for(const o of digits.slice(0,160)){
  const x=(o.l+o.r)/2,y=(o.t+o.b)/2,H=o.b-o.t+1,W=o.r-o.l+1;
  const vector=new Uint8Array(468);
  for(let j=0;j<26;j++)for(let i=0;i<18;i++){
   const pixel=(o.t+Math.floor((j+.5)*H/26))*w+o.l+Math.floor((i+.5)*W/18);
   vector[j*18+i]=labels[pixel]===o.id?1:0;
  }
  let digit='?',best=100;
  for(const sample of templates){
   let diff=0;
   for(let j=0;j<468&&diff<best;j++)diff+=sample[j]^vector[j];
   if(diff<best){best=diff;digit=sample[468]}
  }
  let c=clusters.find(c=>Math.abs(c.y-y)<.42*H&&x-c.end<1.45*H);
  if(!c){c={x,y,str:''};clusters.push(c)}
  c.end=x;c.str+=digit;
 }
 const values=points.map(()=>''),seen=new Set();
 for(const c of clusters){
  if(!/^\d{2,5}$/.test(c.str))continue;
  const ds=mid.map(([x,y])=>Math.hypot((c.x+c.end)/2-x,c.y-y)),d=Math.min(...ds),i=ds.indexOf(d);
  if(d<245){values[i]=seen.has(i)?'':c.str;seen.add(i)}
 }
 return {points,dirs,values,size:[w,h],version:'1.2'};
}
function readWebPhoto(image){
 const canvas=document.createElement('canvas'),s=1200/Math.max(image.width,image.height);
 canvas.width=Math.round(image.width*s);canvas.height=Math.round(image.height*s);
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(image,0,0,canvas.width,canvas.height);
 return rasterPlan(ctx.getImageData(0,0,canvas.width,canvas.height),digitTemplates());
}

