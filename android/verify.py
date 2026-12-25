from html.parser import HTMLParser
from pathlib import Path
from zipfile import ZipFile
import sys, subprocess, hashlib, json
bt,apk,page=map(Path,sys.argv[1:4]);expected=sys.argv[4].lower()
def run(*parts):return subprocess.check_output([str(bt/parts[0]),*map(str,parts[1:])],text=True)
def sha(b):return hashlib.sha256(b).hexdigest()
sig=run('apksigner','verify','--verbose','--print-certs',apk)
for n in ('v1','v2','v3'):assert any(n+' scheme' in l and l.endswith(': true') for l in sig.splitlines()),sig
assert 'Number of signers: 1' in sig and expected in sig
run('zipalign','-c','-P','16','4',apk)
badging=run('aapt','dump','badging',apk)
perms=run('aapt','dump','permissions',apk)
xml=run('aapt','dump','xmltree',apk,'AndroidManifest.xml')
for item in ["name='org.mudtrails.mobile'", "versionCode='2'", "versionName='0.2'", "sdkVersion:'23'", "targetSdkVersion:'35'", "name='org.mudtrails.mobile.TrailActivity'", "uses-gl-es: '0x30000'"]:assert item in badging,(item,badging)
assert 'uses-permission' not in perms and 'uses-permission' not in xml
assert 'sensorLandscape' in xml or any('screenOrientation' in l and '0x6' in l for l in xml.splitlines()),xml
assert any('hardwareAccelerated' in l and '0xffffffff' in l for l in xml.splitlines())
with ZipFile(apk) as z:
 assert z.testzip() is None
 assert [n for n in z.namelist() if n.startswith('assets/')]==['assets/index.html']
 icons=[n for n in z.namelist() if ('/mipmap' in n and 'trail_icon' in n or 'trail_photo_fg' in n)]
 assert any(n.endswith('trail_icon.xml') for n in icons) and sum(n.endswith('trail_icon.png') for n in icons)>=5 and any(n.endswith('trail_photo_fg.webp') for n in icons), icons
 html=z.read('assets/index.html');assert html==page.read_bytes()
 dex=z.read('classes.dex')
 for line in [b'file:///android_asset/index.html',b'mudtrails:pause',b'mudtrails:resume',b'mudTrailsBack',b'setBlockNetworkLoads',b'setDomStorageEnabled']:assert line in dex,line
 assert not any(n.lower().endswith(('.p12','.keystore','.jks','.so')) for n in z.namelist())
class Check(HTMLParser):
 def handle_starttag(self,tag,attrs):
  d=dict(attrs); url=d.get('src') if tag in ('script','img','audio','video','iframe','source') else d.get('href') if tag=='link' and d.get('rel','').lower() not in ('license','author','canonical') else None
  if url: assert url.startswith(('data:','blob:','#')),('not self-contained',tag,url[:150])
c=Check();c.feed(html.decode());c.close()
print(json.dumps(dict(package='org.mudtrails.mobile',version='0.2',versionCode=2,minSdk=23,targetSdk=35,gles='3.0',landscape=True,hardwareAccelerated=True,permissions=[],launcherIconResources=icons,offlineAsset='assets/index.html',embeddedHtmlSHA256=sha(html),apkSHA256=sha(apk.read_bytes()),apkBytes=apk.stat().st_size,signerSHA256=expected,schemes=['v1','v2','v3'],zipAlign='16KiB pages / 4Byte entries',nativeLibraries=[],emulatorTested=False),indent=2))
