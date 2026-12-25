"""Compare the verified 0.1 and signed candidate 0.2; structural check, not a device install."""
import sys,json,re,hashlib,subprocess
from pathlib import Path
from zipfile import ZipFile
bt,old,new=map(Path,sys.argv[1:4])
def get(a):
 run=lambda *cmd:subprocess.check_output([str(bt/cmd[0]),*map(str,cmd[1:])],text=True)
 sig=run('apksigner','verify','--verbose','--print-certs',a)
 bad=run('aapt','dump','badging',a);perm=run('aapt','dump','permissions',a)
 with ZipFile(a) as z:
  assert not z.testzip()
  html=z.read('assets/index.html');dex=z.read('classes.dex')
  return dict(apk=a.name,sha=hashlib.sha256(a.read_bytes()).hexdigest(),pkg=re.search("package: name='([^']+)'",bad)[1],version=int(re.search("versionCode='(\\d+)'",bad)[1]),name=re.search("versionName='([^']+)'",bad)[1],signer=re.search(r"certificate SHA-256 digest: ([a-f0-9]+)",sig)[1],permissions=sorted(set(re.findall("uses-permission: name='([^']+)'",perm))),dexSha=hashlib.sha256(dex).hexdigest(),assetSHA=hashlib.sha256(html).hexdigest(),storageKeys=sorted(set(q.decode() for q in re.findall(rb"mudtrails\.mobile\.[a-z]+\.\d+",html))))
o,n=get(old),get(new)
assert o['pkg']==n['pkg']=='org.mudtrails.mobile'
assert o['signer']==n['signer']
assert (o['version'],n['version'])==(1,2) and n['name']=='0.2'
assert o['permissions']==n['permissions']==[]
assert o['dexSha']==n['dexSha'] # same local URL, dom storage and lifecycle policy
assert o['storageKeys'] and set(o['storageKeys']).issubset(n['storageKeys']), (o,n)
print(json.dumps({'old':o,'new':n,'structurallyCompatibleForInPlaceUpdate':True,'deviceInstallTested':False},indent=2))
