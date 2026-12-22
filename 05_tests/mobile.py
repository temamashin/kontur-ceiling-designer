import cv2 as cv
from pathlib import Path
import numpy as np
import subprocess, json,base64,hashlib,re
page=Path('06_releases/kontur/index.html').read_text(encoding='utf8')
scripts=re.findall('<script>(.*?)</script>',page,re.S)
assert len(scripts)==8
for code in scripts:
 assert base64.b64encode(hashlib.sha256(code.encode()).digest()).decode() in page
 subprocess.run(['node','--check'],input=code.encode(),check=True)
for f in ['1.jpg','2.jpg','3.jpg','4.jpg','5.png']:
 img=cv.imdecode(np.frombuffer((Path('04_app')/f).read_bytes(),dtype=np.uint8),1)
 data=cv.cvtColor(img,cv.COLOR_BGR2RGBA)
 h,w=img.shape[:2]
 code=scripts[0]+f"\nconsole.log(JSON.stringify(rasterPlan({{width:{w},height:{h},data:Buffer.from('{base64.b64encode(data).decode()}','base64')}},digitTemplates())));"
 r=subprocess.run(['node'],input=code.encode(),capture_output=True)
 print(f,r.stdout[:260],r.stderr[-360:])
