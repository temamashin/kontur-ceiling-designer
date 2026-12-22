from random import Random
from PIL import Image, ImageDraw, ImageFont

def ensure_examples(root):
    random = Random(8)
    for i,(pts,lengths) in enumerate([
     ([(230,140),(970,140),(970,680),(230,680)],[4200,3500,4200,3500]),
     ([(220,130),(980,130),(980,410),(630,410),(630,700),(220,700)],[6000,2200,2700,2300,3300,4500]),
     ([(200,130),(1000,130),(1000,700),(790,700),(790,440),(410,440),(410,700),(200,700)],[6400,4500,2200,2000,2000,2000,2200,4500]),
     ([(230,140),(970,140),(970,680),(230,680)],[4200,3500,None,3500])],1):
        im=Image.new('RGB',(1200,820),'#fffdf5')
        pen=ImageDraw.Draw(im)
        try:
            font=ImageFont.truetype('C:/Windows/Fonts/'+['comic.ttf','segoepr.ttf','mvboli.ttf','comic.ttf'][i-1],43)
        except OSError:
            font=ImageFont.truetype('DejaVuSans.ttf',43)
        for (x,y),(u,v),n in zip(pts,pts[1:]+pts[:1],lengths):
            line=[(x+(u-x)*j/20+random.randint(-2,2),y+(v-y)*j/20+random.randint(-2,2)) for j in range(21)]
            pen.line(line,fill='#143b78',width=6)
            if n:
                a=(x+u)/2+(85 if v>y else -85 if v<y else 0)
                b=(y+v)/2+(-48 if u>x else 48 if u<x else 0)
                for k,d in enumerate(str(n)):
                    pen.text((a+(k-1.5)*34,b+random.randint(-2,2)),d,anchor='mm',font=font,fill='#143b78')
        path=root/f'{i}.jpg'
        if not path.exists(): im.save(path,quality=87)

    path=root/'5.png'
    if not path.exists():
        im=Image.new('RGB',(960,720),'white')
        pen=ImageDraw.Draw(im)
        pen.line([(140,110),(760,110),(810,560),(535,560),(470,300),(360,300),(280,560),(140,560),(140,110)],fill='#6321a8',width=9)
        for xy,label in [((430,60),'5000'),((880,320),'3000'),((670,620),'2000')]:
            pen.text(xy,label,anchor='mm',font=font,fill='#6321a8')
        im.save(path)
