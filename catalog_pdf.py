"""Compose the verified TeX content with searchable Japanese captions."""
from pathlib import Path
from io import BytesIO
import json
import os
import re
import sys

import pdfplumber
from pypdf import PdfReader, PdfWriter, Transformation
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

fonts = Path(os.environ.get('WINDIR', 'C:/Windows')) / 'Fonts'
for key, font in [('jp','YuGothM.ttc'), ('bold','YuGothB.ttc'),('sans','arial.ttf'),('sansB','arialbd.ttf')]:
    pdfmetrics.registerFont(TTFont(key, str(fonts / font), subfontIndex=0))

blue, dark, gray, line, pale = map(HexColor, ['#2255CB','#142541','#54657F','#D8E1F0','#F2F6FF'])
sub = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")
replace = str.maketrans({'⁻':'−', '⁺':'+', '·':'・'})
def clean(text):
    return text.translate(replace)

def momentum(value):
    value = re.sub(r'\\ell', 'ℓ', value)
    return re.sub(r'_\{(\d+)\}', lambda m:m[1].translate(sub),value).replace('+',' + ').replace('-',' − ').strip()

def text(c,x,y,message,size=10,face='jp',color=dark,align='left',limit=None):
    message=clean(message)
    if face in ('jp','bold','sans','sansB'):
        missing=set(ch for ch in message if ord(ch) not in pdfmetrics.getFont(face).face.charWidths)
        if missing:
            raise ValueError((message,missing))
    if limit:
        size=min(size,size*limit/max(1,pdfmetrics.stringWidth(message,face,size)))
    if size<8:
        raise ValueError((message,size))
    c.setFont(face,size)
    c.setFillColor(color)
    methods={'right':c.drawRightString,'left':c.drawString,'center':c.drawCentredString}
    methods[align](x,y,message)

def wrap(message,width,size):
    row=''
    for ch in clean(message):
        if pdfmetrics.stringWidth(row+ch,'jp',size)>width and ch not in '。、）」':
            yield row
            row=''
        row+=ch
    if row:
        yield row

def overlay(c,w,h,d,sign):
    left,right=49,w-49
    value='Mostly minus    (+ - - -)' if sign=='minus' else 'Mostly plus    (- + + +)'
    c.setFillColor(blue)
    c.roundRect(left,h-55,38,19,4,fill=1,stroke=0)
    text(c,left+19,h-49.5,f"{d['number']:03}",11,'sansB',HexColor('#FFFFFF'),'center')
    text(c,left+49,h-49.5,'FEYNMAN  STUDIO',10,'sansB',blue)
    text(c,left+163,h-49,d['group'],10,'bold',gray)
    text(c,right,h-49,value,11,'sansB',blue,'right')
    text(c,left,h-86,d['title'],18,'bold',dark,limit=300)
    text(c,right,h-84,d['note'],10.5,'jp',gray,'right',165)
    c.setLineWidth(.7)
    c.setStrokeColor(line)
    c.line(left,h-100,right,h-100)
    c.setFillColor(pale)
    c.roundRect(left,67,right-left,78,7,fill=1,stroke=0)
    text(c,left+13,126,'見どころ',10,'bold',blue)
    factors='対称因子 1/S = '+('1' if d['symmetry']==1 else '1/'+str(d['symmetry']))
    level='ツリー図' if not d['loops'] else str(d['loops'])+' ループ'
    text(c,right-14,126,level+'     /     '+factors,9,'jp',gray,'right')
    caption=list(wrap(d['tip'],right-left-31,10))
    assert len(caption)<=2, caption
    for j,row in enumerate(caption):
        text(c,left+13,108-14*j,row,10)
    q='     '.join('q'+str(i+1).translate(sub)+' = '+momentum(val) for i,val in enumerate(d['q']))
    text(c,left+13,78,('内部運動量    '+q) if q else '頂点1個で内部線はありません。',9,'jp',gray,limit=right-left-29)
    text(c,left,41,'Feynman Studio   /   1.2',9,'sans',gray)
    text(c,right,41,f"{d['number']:03}    /    100",9,'sans',gray,'right')
    c.showPage()
def compose(folder,output,data,sign):
    source=folder/f'all-mostly-{sign}.pdf'
    reader=PdfWriter(clone_from=source)
    assert len(reader.pages)==len(data)==100
    w,h=tuple(map(float,reader.pages[0].mediabox[2:]))
    stream=BytesIO()
    layer=canvas.Canvas(stream,pagesize=(w,h),pageCompression=1,initialFontName='sans')
    for d in data:
        overlay(layer,w,h,d,sign)
    layer.save()
    stream.seek(0)
    frames=PdfReader(stream)
    writer=PdfWriter()
    writer.add_metadata({'/Title':f'Feynman Studio 1.2 | 作例100選 | Mostly {sign}', '/Author':'Feynman Studio'})
    with pdfplumber.open(source) as book:
        for i,d in enumerate(data):
            p=book.pages[i]
            shapes=[z for z in p.chars+p.lines+p.curves+p.rects if z['top']>69]
            top=min(z['top'] for z in shapes)
            bottom=max(z['bottom'] for z in shapes)
            side=max(max(w/2-z['x0'],z['x1']-w/2) for z in shapes)
            scale=min(1.43,(w/2-47)/side,551/(bottom-top))
            actual_top=120+max(0,551-scale*(bottom-top))*.35
            assert actual_top>110 and actual_top+scale*(bottom-top)<675
            # Drop the original running head through its ruled line before
            # inserting a Japanese heading, leaving every TeX object below it.
            body=reader.pages[i]
            content=body.get_contents()
            assert b'Studio' in content.get_data()[:500]
            cut=next(j for j,(_,op) in enumerate(content.operations) if op==b'Q')
            assert any(op==b'S' for _,op in content.operations[:cut])
            content.operations=content.operations[cut+1:]
            body.replace_contents(content)
            transform=Transformation().scale(scale).translate((1-scale)*w/2,(h-actual_top)-scale*(h-top))
            page=writer.add_page(frames.pages[i])
            page.merge_transformed_page(body,transform,expand=False)
            label=f"{i+1:03}  {d['title']}   {d['note']}"
            writer.add_outline_item(clean(label),i)
            page.compress_content_streams()
    dest=output/f'Feynman-Studio-mostly-{sign}.pdf'
    with dest.open('wb') as fp:
        writer.write(fp)
    check=PdfReader(dest)
    assert len(check.pages)==len(check.outline)==100
    # pdfplumber keeps the document's font cache across pages. Each page has
    # both Japanese TrueType subsets and the math fonts emitted by pdfTeX.
    with pdfplumber.open(dest) as verification:
        for i,d in enumerate(data):
            page=verification.pages[i]
            actual=page.extract_text().replace(' ','')
            assert clean(d['title']).replace(' ','') in actual,(i,actual[:100])
            assert '見どころ' in actual
            assert all(0 < c['x0'] < c['x1'] < w and 0 < c['top'] < c['bottom'] < h
                       for c in page.chars if c['x0']!=c['x1']),i
    print(sign, 'validated all 100 pages, Japanese titles and bookmarks',flush=True)

if __name__=='__main__':
    folder,metadata,output=map(Path,sys.argv[1:])
    output.mkdir(parents=True,exist_ok=True)
    rows=json.loads(metadata.read_text(encoding='utf8'))
    for sign in ['minus','plus']:
        compose(folder,output,rows,sign)
