"""Resize approved original launcher artwork for Android; not an illustration generator."""
import json,hashlib,sys
from io import BytesIO
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw
src,dst=map(Path,sys.argv[1:3])
orig=ImageOps.exif_transpose(Image.open(src)).convert('RGB')
assert min(orig.size)>=192,"Use image source >=192px"
square=ImageOps.fit(orig,(864,864),method=Image.Resampling.LANCZOS,centering=(.5,.5))
def out(folder,name):
 d=dst/folder;d.mkdir(parents=True,exist_ok=True);return d/name
for density,size in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
 img=square.resize((size*3,)*2,Image.Resampling.LANCZOS).convert('RGBA')
 a=Image.new('L',img.size);ImageDraw.Draw(a).rounded_rectangle((0,0,img.width-1,img.height-1),radius=round(img.width*.19),fill=255);img.putalpha(a)
 img.resize((size,)*2,Image.Resampling.LANCZOS).save(out('mipmap-'+density,'trail_icon.png'),optimize=True)
# 108-dp adaptive canvas. Artwork is fitted in central 78dp and outer pixels are
# reflect-extended so mask/parallax do not introduce bars or trim the original heavily.
n=432;inner=312;ofs=(n-inner)//2
art=square.resize((inner,inner),Image.Resampling.LANCZOS);canvas=Image.new('RGB',(n,n));canvas.paste(art,(ofs,ofs))
canvas.paste(ImageOps.mirror(art.crop((0,0,ofs,inner))),(0,ofs))
canvas.paste(ImageOps.mirror(art.crop((inner-ofs,0,inner,inner))),(ofs+inner,ofs))
canvas.paste(ImageOps.flip(canvas.crop((0,ofs,n,2*ofs))),(0,0))
canvas.paste(ImageOps.flip(canvas.crop((0,ofs+inner-ofs,n,ofs+inner))),(0,ofs+inner))
canvas.save(out('drawable-nodpi','trail_photo_fg.webp'),format='WEBP',quality=92,method=6)
out('mipmap-anydpi-v26','trail_icon.xml').write_text('<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/trail_back"/><foreground android:drawable="@drawable/trail_photo_fg"/></adaptive-icon>\n')
rgb=art.resize((1,1),Image.Resampling.BOX).getpixel((0,0));out('values','trail-colors.xml').write_text('<resources><color name="trail_back">#%02x%02x%02x</color></resources>\n'%rgb)
print(json.dumps(dict(originalSize=orig.size,artSHA256=hashlib.sha256(src.read_bytes()).hexdigest(),legacyDp=[48,72,96,144,192],adaptivePx=n,iconResource='@mipmap/trail_icon'),indent=2))
