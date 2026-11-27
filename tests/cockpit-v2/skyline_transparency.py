"""Visual surface regression only; never writes business records."""
from driver import *
from PIL import Image
import hashlib
E=ROOT/'skyline-transparent';E.mkdir(exist_ok=True)
vault=ROOT.parent/'atlas-v1-vault'
assert Path(js('app.vault.adapter.basePath')).resolve()==vault
before={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in vault.rglob('*.md')}
asset=vault.parents[1]/'design-assets/aviation-skyline-alpha-v4.png'
image=Image.open(asset)
assert image.mode=='RGBA' and image.getchannel('A').getextrema()==(0,255)
checks=[]
try:
    for width in [2054,1600,760]:
        rpc('Emulation.setDeviceMetricsOverride',{'width':width,'height':1250,'deviceScaleFactor':1,'mobile':False});time.sleep(.4)
        (E/f'full-{width}.png').write_bytes(base64.b64decode(rpc('Page.captureScreenshot',{'format':'png'})['data']))
        clip=js('(()=>{const r=document.querySelector(".fd-v2 .fd-skyline").getBoundingClientRect();return {x:r.x-15,y:r.y-10,width:r.width+30,height:r.height+20,scale:1};})()')
        (E/f'skyline-{width}.png').write_bytes(base64.b64decode(rpc('Page.captureScreenshot',{'format':'png','clip':clip})['data']))
        check=js('''(()=>{const s=document.querySelector('.fd-v2 .fd-skyline'),v=app.workspace.getLeavesOfType('program-office-flow-desk')[0].view,r=document.querySelector('.fd-v2'),p=getComputedStyle(s,'::before');return {
         transparent:getComputedStyle(s).backgroundColor==='rgba(0, 0, 0, 0)',alphaAsset:p.backgroundImage.includes('alpha-v4'),noTransform:p.transform==='none',passThrough:p.pointerEvents==='none',
         oldSceneMasked:getComputedStyle(v.scenery).maskComposite.split(',').every(x=>x.trim()==='intersect'),
         bandAccurate:Math.abs(parseFloat(v.scenery.style.getPropertyValue('--fd-skyline-top'))-(s.offsetTop-v.scenery.offsetTop))<1,noOverflow:r.scrollWidth<=r.clientWidth+1};})()''')
        assert all(check.values()),check;checks.append({'width':width,**check})
    assert before=={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in vault.rglob('*.md')}
    assert js('''(()=>{const v=app.workspace.getLeavesOfType('program-office-flow-desk')[0].view,old=v.skyChart.style.height;try{v.skyChart.style.height='460px';v.updateSkylineScenery();const top=parseFloat(v.scenery.style.getPropertyValue('--fd-skyline-top')),bottom=parseFloat(v.scenery.style.getPropertyValue('--fd-skyline-bottom'));return Math.abs(bottom-top-v.skyline.offsetHeight)<1;}finally{v.skyChart.style.height=old;v.updateSkylineScenery();}})()''')
    (E/'result.json').write_text(json.dumps({'result':'PASS','checks':checks,'markdown_unchanged':len(before),'real_alpha':True},indent=2),encoding='utf8')
    print('PASS: real alpha, transparent surface, responsive mask across gutters, no overflow; Markdown unchanged.')
finally:rpc('Emulation.clearDeviceMetricsOverride')
