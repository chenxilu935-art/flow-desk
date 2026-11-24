from pathlib import Path
import base64,json,time,requests,websocket
ROOT=Path(__file__).resolve().parents[1]/'atlas-v1-evidence'
page=next(p for p in requests.get('http://127.0.0.1:9336/json/list',timeout=5).json() if p['type']=='page' and p['url'].startswith('app://obsidian.md'))
ws=websocket.create_connection(page['webSocketDebuggerUrl'],timeout=30,suppress_origin=True)
seq=0
def rpc(method,params=None):
 global seq
 seq+=1;ws.send(json.dumps({'id':seq,'method':method,'params':params or {}}))
 while True:
  r=json.loads(ws.recv())
  if r.get('id')==seq:
   if 'error' in r:raise RuntimeError(r['error'])
   return r.get('result',{})
def js(expr):
 r=rpc('Runtime.evaluate',{'expression':expr,'returnByValue':True,'awaitPromise':True,'userGesture':True})
 if r.get('exceptionDetails'):raise RuntimeError(r)
 return r.get('result',{}).get('value')
if __name__=='__main__':
 print(json.dumps(js('({title:document.title,path:app.vault.adapter.basePath,plugins:Object.keys(app.plugins.plugins),view:!!document.querySelector(".flow-desk"),leaves:app.workspace.getLeavesOfType("program-office-flow-desk").map(l=>({state:l.getViewState(),html:l.containerEl.outerHTML.slice(0,1000),view:l.view.constructor.name,content:!!l.view.contentEl})),notices:[...document.querySelectorAll(".notice")].map(e=>e.innerText),text:document.body.innerText.slice(-1800)})'),ensure_ascii=True))
