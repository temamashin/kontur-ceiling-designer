"""Local project snapshots and printable estimates."""
import json
import sqlite3
import uuid
from pathlib import Path
from datetime import date
from contextlib import closing

DB = Path(__file__).parent / 'projects.sqlite3'


def store(request):
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, rev INTEGER, title TEXT, data TEXT)')
        action = request['action']
        if action == 'rooms':
            rows=[]
            for key,title,data in db.execute("SELECT id,title,data FROM projects ORDER BY rowid DESC"):
                project=json.loads(data)
                single=project.get('single')
                for i,room in enumerate(project['rooms']):
                    rows.append([key,i,title if single else title+' / '+room['name'],bool(single)])
            return {'rooms':rows}
        if action == 'list':
            return {'projects': db.execute('SELECT id,title FROM projects ORDER BY rowid DESC').fetchall()}
        key = request.get('id')
        if action == 'open':
            row = db.execute('SELECT rev,data FROM projects WHERE id=?', (key,)).fetchone()
            if not row:
                raise ValueError('Проект не найден')
            return {'id': key, 'rev': row[0], 'data': json.loads(row[1])}
        if action != 'save':
            raise ValueError('Неизвестная операция')
        project = request['data']
        title = project['title'] if project.get('single') else ' · '.join([project['client'], project['title']])
        payload = json.dumps(project, ensure_ascii=False, allow_nan=False)
        if not key:
            key = uuid.uuid4().hex
            db.execute('INSERT INTO projects VALUES(?,1,?,?)', (key,title,payload))
            return {'id':key,'rev':1}
        rev = int(request['rev'])
        changed = db.execute('UPDATE projects SET title=?,data=?,rev=rev+1 WHERE id=? AND rev=?',
                             (title,payload,key,rev))
        if changed.rowcount != 1:
            raise ValueError('Проект изменён в другой вкладке. Сохрани как копию.')
        return {'id':key,'rev':rev+1}


def estimate_pdf(data):
    import fitz
    font = fitz.Font(fontfile='C:/Windows/Fonts/arial.ttf')
    doc = fitz.open()
    teal = (.02,.42,.37)
    dark = (.07,.18,.23)

    def text(x,y,value,size=10,width=530,right=False,color=dark):
        value = ' '.join(str(value).split())[:160]
        while value and font.text_length(value,fontsize=size)>width:
            value = value[:-2]+'…' if len(value)>1 else ''
        if right:
            x -= font.text_length(value,fontsize=size)
        page.insert_text((x,y),value,fontname='ArialRu',fontsize=size,color=color)

    def price(cents):
        return f'{cents/100:,.2f}'.replace(',',' ').replace('.',',')

    def new_page():
        nonlocal page
        page=doc.new_page(width=595,height=842)
        page.insert_font(fontname='ArialRu',fontbuffer=font.buffer)
        text(36,48,'Смета на натяжные потолки',21,color=teal)
        text(36,76,data['client']+'  /  '+data['title'],12,width=520)
        text(36,97,'Предварительный расчёт   ·   '+date.today().strftime('%d.%m.%Y'),10)
        page.draw_rect((36,115,559,141),color=None,fill=dark)
        for x,title in [(43,'Материалы и работы'),(355,'Кол-во'),(397,'Ед.'),(469,'Цена, руб.'),(550,'Сумма, руб.')]:
            text(x,132,title,9,right=x>43,color=(1,1,1))
        text(36,813,'Контур   /   '+str(len(doc)),9,color=teal)
        return 164

    page=None
    y=new_page()
    total=0
    for zone in data['zones']:
        if y>710 or (y>164 and y+55+20*len(zone['rows'])>770):
            y=new_page()
        text(40,y,zone['name'],13,color=teal)
        y+=22
        subtotal=0
        for row in zone['rows']:
            if y>750:
                y=new_page()
                text(40,y,zone['name']+' · продолжение',12,color=teal)
                y+=22
            text(43,y,row['name'],10,251)
            for x,v,w in [(355,str(row['qty']).replace('.',','),58),(397,row['unit'],40),
                          (469,price(row['rate']),70),(550,price(row['sum']),80)]:
                text(x,y,v,9,w,True)
            subtotal+=row['sum']
            page.draw_line((36,y+6),(559,y+6),color=(.85,.89,.9),width=.5)
            y+=20
        text(550,y,'Итого по комнате   '+price(subtotal)+' руб.',11,510,True)
        total+=subtotal
        y+=33
    if y>763:
        y=new_page()
    text(550,y,'Итого   '+price(total)+' руб.',16,510,True,teal)
    doc.subset_fonts()
    return doc.tobytes(garbage=4,deflate=True)
