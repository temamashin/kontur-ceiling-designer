"""Local orthogonal sketch reader. Distances are in millimetres."""
import json
import webbrowser
from projects import store, estimate_pdf
from pathlib import Path
from http.server import BaseHTTPRequestHandler, HTTPServer
import cv2 as cv
import numpy as np
from PIL import Image, ImageFont, ImageDraw

from examples import ensure_examples
ROOT = Path(__file__).parent
ensure_examples(ROOT)

def feature(mask):
    x,y,w,h = cv.boundingRect(mask)
    return cv.resize(mask[y:y+h,x:x+w],(18,26),interpolation=cv.INTER_AREA).flatten()/255

def templates():
    samples,labels = [],[]
    for font in ['comic.ttf','segoepr.ttf','Inkfree.ttf','arial.ttf','mvboli.ttf','BRADHITC.TTF','segoeprb.ttf','calibri.ttf']:
        for size in (32,43,54):
            try:
                face = ImageFont.truetype(str(Path('C:/Windows/Fonts')/font),size)
            except OSError:
                continue
            for d in range(10):
                img = Image.new('L',(90,100))
                ImageDraw.Draw(img).text((10,0),str(d),font=face,fill=255)
                a = cv.threshold(np.array(img),100,255,cv.THRESH_BINARY)[1]
                for k in (1,2,3):
                    samples.append(feature(cv.dilate(a,np.ones((k,k),np.uint8))))
                    labels.append(str(d))
    for d in range(10):
        for thickness in (3,6,9):
            canvas=np.zeros((90,80),np.uint8)
            cv.putText(canvas,str(d),(8,70),cv.FONT_HERSHEY_SIMPLEX,2,255,thickness)
            samples.append(feature(canvas))
            labels.append(str(d))
    return np.array(samples,dtype=np.float32),labels

SAMPLES,LABELS = templates()

def read(data):
    image = cv.imdecode(np.frombuffer(data,np.uint8),cv.IMREAD_COLOR)
    if image is None:
        raise ValueError('Нужен снимок JPG или PNG')
    gray = cv.cvtColor(image,cv.COLOR_BGR2GRAY)
    # Separate saturated pen strokes from printed grayscale text.
    chroma = cv.cvtColor(image,cv.COLOR_BGR2HSV)[:,:,1]
    color = (chroma>110).astype(np.uint8)*255
    outlines,_=cv.findContours(color,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)
    if 0.002<cv.countNonZero(color)/gray.size<0.24 and any(cv.contourArea(c)>gray.size*.06 for c in outlines):
        gray=255-color
    scale = 1200/max(gray.shape)
    gray = cv.resize(gray,None,fx=scale,fy=scale,interpolation=cv.INTER_AREA)
    ink = cv.adaptiveThreshold(gray,255,cv.ADAPTIVE_THRESH_GAUSSIAN_C,cv.THRESH_BINARY_INV,41,17)
    _,ids,stats,_ = cv.connectedComponentsWithStats(cv.morphologyEx(ink,cv.MORPH_CLOSE,np.ones((4,4),np.uint8)))
    if len(stats)<2:
        raise ValueError('Контур не найден')
    # Prefer a broad outline rather than a thick handwritten numeral.
    main = 1+np.argmax(stats[1:,2]*stats[1:,3])
    contours,_ = cv.findContours((ids==main).astype('uint8'),cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)
    shape = max(contours,key=cv.contourArea)
    points = cv.approxPolyDP(shape,0.009*cv.arcLength(shape,True),True).reshape(-1,2)
    if not 3<=len(points)<=80 or cv.contourArea(shape)<5000:
        raise ValueError('Нужен один крупный замкнутый контур без разрывов')
    if cv.contourArea(points,oriented=True)<0:
        points=points[::-1]
    points=np.roll(points,-np.argmin(points.sum(axis=1)),axis=0)
    ends=np.roll(points,-1,axis=0)
    mids=(points+ends)/2
    dirs=[]
    for dx,dy in ends-points:
        if min(abs(dx),abs(dy))>0.12*max(abs(dx),abs(dy)):
            dirs.append('X')
            continue
        dirs.append(('R' if dx>0 else 'L') if abs(dx)>abs(dy) else ('D' if dy>0 else 'U'))
    # Separate adjacent thick digits without eroding the outline itself.
    area=stats[main,4]
    text=ink.copy()
    text[ids==main]=0
    if area/cv.arcLength(shape,True)>7:
        text=cv.erode(text,np.ones((6,6),np.uint8))
        _,ids,stats,_=cv.connectedComponentsWithStats(text)
        main=0
    digits=[]
    for i,(x,y,w,h,area) in enumerate(stats):
        if i in (0,main) or not (13<=h<=100 and 2<=w<=h*1.25 and area>25):
            continue
        mask=(ids[y:y+h,x:x+w]==i).astype('uint8')*255
        dist=np.mean((SAMPLES-feature(mask).astype('float32'))**2,axis=1)
        digits.append((x+w/2,y+h/2,h,LABELS[dist.argmin()] if dist.min()<0.20 else '?'))
    clusters=[]
    for x,y,h,d in sorted(digits):
        for c in clusters:
            if abs(y-c[-1][1])<h*0.42 and x-c[-1][0]<1.45*h:
                c.append((x,y,d))
                break
        else:
            clusters.append([(x,y,d)])
    values=['']*len(points)
    used=set()
    for c in clusters:
        if not 2<=len(c)<=5:
            continue
        center=np.mean([p[:2] for p in c],axis=0)
        distances=np.linalg.norm(mids-center,axis=1)
        j=int(np.argmin(distances))
        if distances[j]>245:
            continue
        number=''.join(p[2] for p in c)
        values[j]=number if j not in used and number.isdigit() else ''
        used.add(j)
    return dict(dirs=dirs,values=values,points=points.tolist(),size=list(gray.shape[::-1]))

class Handler(BaseHTTPRequestHandler):
    def reply(self,data,mime):
        self.send_response(200)
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path in ('/three.js','/studio.js','/drawing.js','/interior.js','/editor.js','/single.js'):
            return self.reply((ROOT/self.path[1:]).read_bytes(),'text/javascript; charset=utf-8')
        if self.path=='/5.png':
            return self.reply((ROOT/'5.png').read_bytes(),'image/png')
        if self.path=='/':
            return self.reply((ROOT/'measure.html').read_bytes(),'text/html; charset=utf-8')
        if self.path in ['/1.jpg','/2.jpg','/3.jpg','/4.jpg']:
            return self.reply((ROOT/self.path[1:]).read_bytes(),'image/jpeg')
        self.send_error(404)

    def do_POST(self):
        if self.path not in ('/read','/project','/pdf') or self.headers.get('Host')!=f'127.0.0.1:{self.server.server_port}' or self.headers.get('X-Sketch')!='1':
            return self.send_error(403)
        if self.path!='/read':
            try:
                length=int(self.headers.get('Content-Length',0))
                if not 0<length<=64*1024*1024:
                    raise ValueError('Размер проекта ограничен 64 МБ')
                body=json.loads(self.rfile.read(length))
                if self.path=='/pdf':
                    return self.reply(estimate_pdf(body),'application/pdf')
                response=store(body)
            except ValueError as exc:
                response={'error':str(exc)}
            except Exception:
                response={'error':'Не удалось выполнить операцию. Проверь доступ к базе и наличие PyMuPDF.'}
            return self.reply(json.dumps(response).encode(),'application/json')
        try:
            n=int(self.headers.get('Content-Length',0))
            if not 0<n<=15000000:
                raise ValueError('Размер файла до 15 МБ')
            result=read(self.rfile.read(n))
        except ValueError as e:
            result={'error':str(e)}
        except Exception:
            result={'error':'Не удалось разобрать фото. Попробуй другой снимок.'}
        result['version']='1.2'
        self.reply(json.dumps(result).encode(),'application/json')

if __name__=='__main__':
    with HTTPServer(('127.0.0.1',0),Handler) as server:
        url=f'http://127.0.0.1:{server.server_port}/'
        print('Kontur 1.2',url,flush=True)
        webbrowser.open(url)
        server.serve_forever()




