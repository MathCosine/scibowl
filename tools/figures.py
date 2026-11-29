import sys, os, json, io, pymupdf
from PIL import Image
spec=json.load(open(sys.argv[1])); pdfdir=sys.argv[2]; out=sys.argv[3]
os.makedirs(out, exist_ok=True)
tot=0
for name,(pdf,pno,rect) in spec.items():
    doc=pymupdf.open(os.path.join(pdfdir,pdf)); page=doc[pno]
    pix=page.get_pixmap(clip=pymupdf.Rect(rect), dpi=220)
    im=Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")
    p=os.path.join(out,name+".webp"); im.save(p,"WEBP",quality=88,method=6)
    s=os.path.getsize(p); tot+=s
    print(name, im.size, s//1024,"KB")
print("total",tot//1024,"KB")
