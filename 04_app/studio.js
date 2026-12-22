// Scene coordinates in metres, Z vertical. Shared world-space lighting for all surfaces.
const studioGL=(()=>{
 const T=THREE;
 let renderer,scene,camera,signature,failed=false;
 const vertexShader=`
 varying vec3 pos,N;
 void main(){
   vec4 p=modelMatrix*vec4(position,1.);
   pos=p.xyz;
   N=mat3(modelMatrix)*normal;
   gl_Position=projectionMatrix*viewMatrix*p;
 }`;
 const fragmentShader=`
 varying vec3 pos,N;
 uniform vec3 tint,lamp,bounce;
 uniform float kind,H,power,opacity;
 uniform int day;
 uniform vec4 edges[16],windows[4],axes[4],bulbs[12];
 uniform int ne,nw,nb;
 uniform vec4 couch;
 float hash(vec2 p){
   vec3 a=fract(vec3(p.xyx)*.1031);
   a+=dot(a,a.yzx+33.33);
   return fract((a.x+a.y)*a.z);
 }
 float noise(vec2 p){
   vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
 }
 void main(){
   vec3 P=pos,n=normalize(N);
   if(P.z>H+.001){P.z=2.*H-P.z;n.z=-n.z;}
   vec2 p=P.xy;
   float z=P.z;
   vec3 c=tint;
   float grain=hash(gl_FragCoord.xy)-.5;
   vec3 sky=day==0?vec3(1.,1.02,1.08):day==1?vec3(.87,.56,.4):vec3(.11,.15,.25);
   vec3 light=sky*.51+bounce;
   float ao=1.,gap=100.;
   for(int i=0;i<16;i++){
     if(i>=ne)break;
     vec2 v=p-edges[i].xy,d=edges[i].zw;
     float r=length(v-d*clamp(dot(v,d)/dot(d,d),0.,1.));
     if(r>.001||abs(n.z)>.8)gap=min(gap,r);
   }
   ao*=1.-.21*exp(-gap*6.)-.12*exp(-gap*40.);
   if(abs(n.z)<.9)ao*=1.-.23*exp(-z*5.)-.12*exp(-abs(H-z)*12.);
   if(kind==7.)light+=sky*.1*pow(1.-abs(normalize(cameraPosition-P).z),2.);
   if(kind==1.){
     float row=floor(p.y/.17);
     vec2 uv=vec2(p.x/1.45+hash(vec2(row,0.)),p.y/.17);
     float id=hash(floor(uv));
     vec2 g=p*vec2(2.,92.)+id*26.;
     g.y+=noise(g*.13)*3.;
     c*=.81+id*.16+.12*noise(g)+.07*noise(g*4.);
     c*=.88+.12*smoothstep(0.,.018,min(fract(uv.x)*8.,fract(uv.y)));
     if(couch.z>0.){
       vec2 q=abs(p-couch.xy)-couch.zw;
       ao*=1.-.76*exp(-length(max(q,0.))*9.);
     }
   }
   if(kind==2.){
     float y=z-.57;
     vec2 uv=vec2(p.x+p.y,z);
     vec3 outColor=mix(vec3(1.35,1.29,1.18),vec3(.55,.79,1.1),smoothstep(.75,2.7,z));
     if(y<.55+noise(uv*vec2(3.,.1))*.42)
       outColor=vec3(.45,.58,.32)*(.95+.4*noise(uv*16.)+.2*noise(uv*75.));
     gl_FragColor=vec4(outColor*sky,1.);return;
   }
   if(kind==3.)c*=.78+.22*noise(vec2((p.x+p.y)*140.,z*3.))+.07*grain;
   if(kind==4.)c*=(.92+.047*grain)*(.82+.18*abs(n.y+n.x));
   if(kind==5.){gl_FragColor=vec4(.18*c+lamp*power*1.72,1.);return;}
   if(kind==6.)c=mix(vec3(.79,.71,.59),vec3(.29,.33,.24),smoothstep(.03,.04,sin((p.x+p.y)*5.)+.46*cos(z*7.)));
   for(int i=0;i<4;i++){
     if(i>=nw)break;
     vec4 w=windows[i],a=axes[i];
     vec2 delta=p-w.xy;
     vec3 L=vec3(-delta,a.z-z);
     float dist=length(L);
     float face=max(0.,dot(n,L/max(dist,.001)));
     light+=sky*(.31+.63*face)*min(1.4,w.z*w.w*2.)/(.82+.31*dist*dist);
     float depth=abs(dot(delta,vec2(-a.y,a.x)));
     float lateral=abs(dot(delta,a.xy)-depth*.54);
     float alt=abs(z+depth*(day==1?.26:.64)-a.z);
     float blur=.014+.023*depth;
     float beam=smoothstep(-blur,blur,min(min(w.z-.08-lateral,w.w-.07-alt),lateral-.028));
     if(depth>.04&&day!=2&&z<H-.01)light+=beam*sky*vec3(.88,.7,.47)*smoothstep(0.,.3,face);
   }
   for(int i=0;i<12;i++){
     if(i>=nb)break;
     vec3 L=bulbs[i].xyz-P;
     float d=length(L);
     float face=max(.0,dot(n,L/max(.001,d)));
     float cone=smoothstep(.35,.91,L.z/max(d,.001));
     float strength=bulbs[i].w;
     light+=lamp*power*abs(strength)*(.068+face*.62)*(strength<0.?1.:.09+cone)/(d*d+.14);
   }
   light*=.94+.08*n.z+.04*n.x;
   vec3 v=c*light*ao;
   v=min(v,vec3(.72))+.28*(1.-exp(-max(v-.72,0.)*3.57));
   gl_FragColor=vec4(v+grain*.009,opacity);
 }`;
 function build(s,o){
   const {day,decor,type,material,paint,tone,power,fixtures,profiles,openings}=o;
   const H=s.h,root=new T.Group();
   scene=new T.Scene();scene.add(root);
   const vec=a=>new T.Vector3(...a.map(v=>v/255));
   const V=(x,y,z,w)=>new T.Vector4(x,y,z,w);
   const arr=n=>Array.from({length:n},()=>V(0,0,0,0));
   const edges=arr(16),windows=arr(4),axes=arr(4),bulbs=arr(12),couch=V(0,0,0,0);
   let nw=0,nb=0;
   const addLight=(x,y,z,p)=>{if(nb<12)bulbs[nb++].set(x,y,z,p)};
   const common={
     H:{value:H},day:{value:day},power:{value:power},lamp:{value:new T.Vector3(...tone)},
     bounce:{value:new T.Vector3()},edges:{value:edges},ne:{value:Math.min(16,s.edges.length)},
     windows:{value:windows},axes:{value:axes},bulbs:{value:bulbs},couch:{value:couch},
     nw:{value:0},nb:{value:0}
   };
   const mats=new Map();
   function mat(color,kind=0,opacity=1){
     const key=[color,kind,opacity].join('/');
     if(!mats.has(key))mats.set(key,new T.ShaderMaterial({vertexShader,fragmentShader,
       side:T.DoubleSide,transparent:opacity<1,uniforms:{...common,tint:{value:vec(color)},kind:{value:kind},opacity:{value:opacity}}}));
     return mats.get(key);
   }
   function mesh(parent,g,m,x,y,z){
     const obj=new T.Mesh(g,m);obj.position.set(x,y,z);parent.add(obj);return obj;
   }
   const cube=new T.BoxBufferGeometry(1,1,1);
   function box(parent,x,y,z,w,d,h,m){
     if(Math.min(w,d,h)<=0)return;
     const obj=mesh(parent,cube,m,x,y,z);obj.scale.set(w,d,h);return obj;
   }
   function rod(x,y,z,r,h,m){
     const obj=mesh(root,new T.CylinderGeometry(r,r,h,32),m,x,y,z);
     obj.rotation.x=Math.PI/2;return obj;
   }
   const white=mat([240,235,222]),black=mat([38,37,35]),oak=mat([187,143,102],3),glow=mat([255,250,230],5);
   const wall=mat(paint),cloth=mat([224,211,188],4),frame=mat([128,98,63]);
   const shape=new T.Shape(s.p.map(([x,y])=>new T.Vector2(x,y)));
   mesh(root,new T.ShapeGeometry(shape),mat([207,171,134],1),0,0,0);
   const winding=Math.sign(s.edges.reduce((v,e)=>v+e.x*e.dy-e.y*e.dx,0));
   for(const [index,e] of s.edges.entries()){
     if(index<16)edges[index].set(e.x,e.y,e.dx,e.dy);
     const g=new T.Group();root.add(g);g.position.set(e.x,e.y,0);
     g.rotation.z=Math.atan2(e.dy,e.dx);g.scale.y=winding;
     const B=(...a)=>box(g,...a);
     const holes=openings.filter(o=>o.wall===e.i).sort((a,b)=>a.offset-b.offset);
     const panel=(start,end,bottom,top)=>{
       B((start+end)/2,-.09,(bottom+top)/2,end-start,.18,top-bottom,wall);
       if(bottom===0)B((start+end)/2,.008,.043,end-start,.016,.086,white);
     };
     let at=0;
     for(const hole of holes){
       const left=hole.offset/1000,w=hole.width/1000,u=left+w/2,h=hole.height/1000,b=hole.sill/1000,z=b+h/2;
       panel(at,left,0,H);panel(left,left+w,0,b);panel(left,left+w,b+h,H);at=left+w;
       if(hole.door||hole.link){
         B(u,-.03,z,w,.055,h,oak);
         for(const side of [-1,1])B(u+side*w/2,.01,z,.068,.04,h,white);
         B(u,.01,b+h,w+.07,.04,.07,white);B(u+w/2-.14,.052,1,.15,.074,.022,black);
         continue;
       }
       if(nw<4){
         windows[nw].set(e.x+e.dx*u/e.len,e.y+e.dy*u/e.len,w/2,h/2);
         axes[nw++].set(e.dx/e.len,e.dy/e.len,z,0);
       }
       B(u,-.165,z,w,.01,h,mat([255,255,255],2));
       for(const dx of [-1,0,1])B(u+dx*(w/2-.035),-.105,z,.07,.092,h,white);
       for(const side of [-1,1]){
         B(u,-.1,z+side*(h/2-.035),w,.11,.07,white);
         if(decor!==2){
           const fabric=new T.PlaneGeometry(.54,H-.045,72,14);
           for(const v of fabric.vertices){
             const t=v.y/H+.5;
             v.z=.06*Math.sin(v.x*56+t*.45)+.012*Math.sin(v.x*112);
             v.x*=1.13-t*.24;
           }
           fabric.computeFaceNormals();fabric.computeVertexNormals();
           mesh(g,fabric,cloth,u+side*(w/2+.116),.19,H/2).rotation.x=Math.PI/2;
         }
       }
       B(u,-.04,b,w+.1,.3,.04,white);
     }
     panel(at,e.len,0,H);
     const profile=profiles[e.i];
     if(profile)B(e.len/2,.018,H-.018,e.len,.038,.036,profile===2?glow: black);
     if(profile===2)for(let k=.4;k<e.len;k+=.85)addLight(e.x+e.dx*k/e.len,e.y+e.dy*k/e.len,H-.06,-.12);
     // A compact lounge only on a free wall of a rectangular room.
     if(decor===0&&!couch.z&&!holes.length&&e.len>2.65&&H>2.12&&s.edges.length===4&&
        s.edges.every(a=>a.dx*a.dy===0&&a.len>2.6)){
       const u=e.len/2,linen=mat([181,171,150],4),sage=mat([90,108,87],4);
       couch.set(e.x+e.dx/2-winding*e.dy*.51/e.len,e.y+e.dy/2+winding*e.dx*.51/e.len,
         e.dx?1.06:.45,e.dx?.45:1.06);
       function cushion(x,y,z,w,d,h,m){
         const geo=new T.BoxGeometry(w,d,h,12,8,8);
         const r=.052;
         for(const v of geo.vertices){
           const inner=v.clone().clamp(new T.Vector3(-w/2+r,-d/2+r,-h/2+r),new T.Vector3(w/2-r,d/2-r,h/2-r));
           v.sub(inner).normalize().multiplyScalar(r).add(inner);
         }
         geo.computeFaceNormals();geo.computeVertexNormals();
         return mesh(g,geo,m,x,y,z);
       }
       B(u,.52,.13,1.98,.74,.15,black);
       cushion(u,.52,.25,2.18,.88,.22,linen);
       for(const side of [-1,1]){
         cushion(u+side*.995,.51,.47,.19,.89,.54,linen);
         cushion(u+side*.448,.59,.415,.89,.75,.16,cloth);
         cushion(u+side*.448,.22,.71,.89,.23,.61,linen).rotation.x=.12;
         cushion(u+side*.645,.405,.69,.43,.16,.41,side===1?sage:cloth).rotation.y=.22*side;
       }
       B(u,.032,1.61,1.27,.052,.82,frame);
       B(u,.062,1.61,1.23,.016,.78,white);
       B(u,.074,1.61,1.09,.01,.64,mat([190,150,110],6));
     }
   }
   for(const f of fixtures){
     const {x,y,r,variant:v}=f;
     if(f.type===0){
       const h=v===3?.135:.018;
       if(v===2){
         box(root,x,y,H-h/2,2*r,2*r,h,white);box(root,x,y,H-h,1.83*r,1.83*r,.004,glow);
       }else{
         rod(x,y,H-h/2,r,h,v===3||v===1?black:white);
         rod(x,y,H-h,r*.82,.006,glow);
       }
       addLight(x,y,H-h-.02,1.15);
     }else if(f.type===1){
       const drop=Math.min(H*.26,v===1?.66:.43);
       rod(x,y,H-.021,.063,.042,black);
       if(v===2){
         for(let j=0;j<3;j++){
           const a=j*2*Math.PI/3;
           const cable=rod(x+Math.cos(a)*r/2,y+Math.sin(a)*r/2,H-drop/2,.002,Math.hypot(drop,r),black);
           cable.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(Math.cos(a)*r,Math.sin(a)*r,-drop).normalize());
         }
         mesh(root,new T.TorusGeometry(r,.018,12,72),glow,x,y,H-drop);
       }else{
         rod(x,y,H-drop/2,.003,drop,black);
         rod(x,y,H-drop+r,.025,.065,frame);
         mesh(root,new T.SphereGeometry(r,36,24),glow,x,y,H-drop);
       }
       addLight(x,y,H-drop,-1.15);
     }else{
       const len=Math.sqrt(f.q),angle=Math.atan2(f.dy,f.dx);
       if(!len)continue;
       box(root,x+f.dx/2,y+f.dy/2,H-.015,len,2*r,.03,f.type===2?glow:v===2?white:black).rotation.z=angle;
       const count=Math.ceil(len/.85);
       for(let j=0;j<count;j++){
         const k=(j+.5)/count,a=x+k*f.dx,b=y+k*f.dy;
         if(f.type===3){
           rod(a,b,H-.081,.038,.115,v===2?white:black);rod(a,b,H-.139,.031,.004,glow);
         }
         addLight(a,b,H-.15,f.type===2?-.38:.86);
       }
     }
   }
   common.nw.value=nw;common.nb.value=nb;
   common.bounce.value.set(...tone).multiplyScalar(power*Math.min(.28,nb*.043));
   // Mirrored geometry viewed through a translucent ceiling.
   if(type===2){
     const mirror=root.clone();mirror.position.z=2*H;mirror.scale.z=-1;scene.add(mirror);
   }
   mesh(scene,new T.ShapeGeometry(shape),mat(material,type===1?7:0,type===2?.62:1),0,0,H);
 }
 function draw(ctx,w,h,s,cam,eye,focal,opts){
   if(failed)return false;
   try{
     if(!renderer){
       renderer=new T.WebGLRenderer({antialias:true,alpha:false});
       camera=new T.PerspectiveCamera(60,1,.012,250);
       camera.up.set(0,0,1);
     }
     if(renderer.getContext().isContextLost())return false;
     const key=JSON.stringify([s.p,s.h,opts]);
     if(key!==signature){
       if(scene){
         const used=new Set();
         scene.traverse(m=>{if(m.geometry){used.add(m.geometry);used.add(m.material)}});
         used.forEach(item=>item.dispose());
       }
       build(s,opts);signature=key;
     }
     renderer.setSize(w,h,false);
     camera.position.set(cam.x,cam.y,eye);
     camera.lookAt(new T.Vector3(cam.x+Math.cos(cam.yaw),cam.y+Math.sin(cam.yaw),eye+Math.tan(cam.pitch)));
     camera.aspect=w/h;camera.fov=360/Math.PI*Math.atan(h/(2*focal));camera.updateProjectionMatrix();
     // Floor-plan Y increases down the screen. Reverse the camera X axis.
     camera.projectionMatrix.elements[0]*=-1;
     renderer.render(scene,camera);
     if(renderer.info.programs?.some(p=>p.diagnostics&& !p.diagnostics.runnable))throw Error('Shader compilation failed');
     ctx.drawImage(renderer.domElement,0,0);
     document.getElementById('engineState').textContent='1.6 · Three.js · '+(opts.decor===0?'Мебель для примера на свободной стене прямоугольной комнаты':'Вид по замерам');
     return true;
   }catch(error){failed=true;console.warn('WebGL fallback',error);return false}
 }
 return {draw};
})();

