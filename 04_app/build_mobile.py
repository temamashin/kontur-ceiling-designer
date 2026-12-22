"""Build a standalone index.html for a static HTTPS directory."""
import re, json, base64, hashlib
import numpy as np
from measure import SAMPLES, LABELS, ROOT

def build():
    def src(name):
        return (ROOT/name).read_text(encoding='utf-8-sig')
    def b64(data):
        return base64.b64encode(data).decode('ascii')
    page=src('measure.html')
    single=src('single.js')
    single=single[:single.index(' async function request(')]+' const request=webStore;\n'+single[single.index(' function rectangle('):]
    single=single.replace('Сохранено в «Проекты»','Сохранено в этом браузере')
    page=page.replace('На этом компьютере','В этом браузере').replace('Фото сохраняется на компьютере вместе с проектом.', 'Фото и проекты остаются в браузере на этом устройстве. Для резервной копии скачай файл проекта.')
    page=page.replace('Файл содержит план','Данные не синхронизируются. При очистке браузера сохранения могут исчезнуть. Файл содержит план')
    page=page.replace('const blob=typeof file', 'let blob=typeof file').replace('await fetch(file)','await fetch(examples[file])')
    page=page.replace('  URL.revokeObjectURL(url);url=URL.createObjectURL(blob);', '''
  if(typeof file!=='string'){
   const tmp=URL.createObjectURL(blob),im=new Image();
   try{
    im.src=tmp;await im.decode();
    const c=document.createElement('canvas'),s=Math.min(1,1920/Math.max(im.width,im.height));
    c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);
    const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);
    blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.91));
   }finally{URL.revokeObjectURL(tmp)}
   if(current!==version)return;
  }
  URL.revokeObjectURL(url);url=URL.createObjectURL(blob);''')
    page=re.sub(r"  const data=await .*fetch\('/read'.*","  const data=readWebPhoto(image);",page)
    page=re.sub(r"  if\(data.version!==.*","",page)
    page=page.replace('<title>', '''<meta name="theme-color" content="#086f62"><meta name="robots" content="noindex,nofollow">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Контур"><title>''')
    page=page.replace('</style>', '''
@media(max-width:850px){
 html{overflow-x:hidden}body{margin:0}main{padding:10px 10px max(24px,env(safe-area-inset-bottom))}
 #desk{gap:0}#desk>aside{width:100%}#desk #tabs{flex-wrap:nowrap;position:sticky;top:0;background:#eff3f5;padding:6px 0;z-index:3}
 #desk #tabs button{padding:8px 3px;white-space:nowrap;font-size:13px;min-height:42px}
 #desk #tools button,#desk #walk button,#actions>*{min-height:44px}
 #desk #tools{grid-template-columns:repeat(2,minmax(0,1fr))}
 #desk #tools button:first-child{grid-column:auto}
 #desk #planPane{padding:8px}#desk #planPane h2{display:none}
 #plan{aspect-ratio:1.35}#result{font-size:16px}#tip,#status{font-size:13px;margin:6px 0}
 #desk #room{max-height:58vh}#controls{grid-template-columns:repeat(2,minmax(0,1fr))}
 input,select,#controls select,#desk select{font-size:16px;max-width:100%;min-width:0}
 #sheet{padding:14px;max-height:88dvh}#sheet .bar{align-items:flex-end}
 #sheet #projects{flex-basis:100%}#newForm label{flex:1}#newForm input{max-width:135px}
 #topbar strong{font-size:19px}#actions{gap:5px}#actions>*{font-size:13px}
 #desk #tools button{font-size:14px;padding:8px 3px}
}
</style>''')
    images={}
    for name in ['1.jpg','2.jpg','3.jpg','4.jpg','5.png']:
        mime='png' if name.endswith('png') else 'jpeg'
        images['/'+name]='data:image/'+mime+';base64,'+b64((ROOT/name).read_bytes())
    raw=np.column_stack([np.packbits(SAMPLES>.5,axis=1),np.array(LABELS,dtype=np.uint8)]).astype(np.uint8)
    decoder="""function digitTemplates(){
 const raw=atob('%s'),out=[];
 for(let i=0;i<raw.length;i+=60){
  const mask=new Uint8Array(469);
  for(let k=0;k<468;k++)mask[k]=(raw.charCodeAt(i+(k>>3))>>(7-k%%8))&1;
  mask[468]=raw.charCodeAt(i+59);out.push(mask);
 }
 return out;
}"""%b64(raw.tobytes())
    helpers='const examples='+json.dumps(images)+';\n'+decoder+'\n'+src('web-read.js')+'\n'+src('web-store.js')
    page=page.replace('<script src="/editor.js">','<script>'+helpers+'</script><script src="/editor.js">')
    for name in ['three.js','studio.js','editor.js','drawing.js','interior.js','single.js']:
        page=page.replace('<script src="/'+name+'"></script>','<script>'+(single if name=='single.js' else src(name))+'</script>')
    scripts=re.findall(r'<script>(.*?)</script>',page,re.S)
    hashes=' '.join("'sha256-"+b64(hashlib.sha256(code.encode()).digest())+"'" for code in scripts)
    policy="default-src 'none'; script-src "+hashes+"; style-src 'unsafe-inline'; img-src data: blob:; connect-src data:; base-uri 'none'; form-action 'none'"
    page=page.replace('<title>', '<meta http-equiv="Content-Security-Policy" content="'+policy+'"><title>')
    assert not any(token in page for token in ["fetch('/read'", "fetch('/project'",'<script src=', 'projects.sqlite3'])
    out=ROOT.parent/'06_releases'/'kontur'
    out.mkdir(parents=True,exist_ok=True)
    (out/'index.html').write_bytes(page.encode())
    print(len(page.encode()),'bytes')

if __name__=='__main__':
    build()
