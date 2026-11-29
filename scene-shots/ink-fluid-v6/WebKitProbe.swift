import AppKit
import WebKit

let output = URL(fileURLWithPath: "/tmp/ink-v6-webkit/report.jsonl")
FileManager.default.createFile(atPath: output.path, contents: nil)
func report(_ body: Any) {
    let line: String
    if let s = body as? String { line = s } else { line = String(describing: body) }
    if let handle = try? FileHandle(forWritingTo: output) {
        handle.seekToEndOfFile()
        handle.write((line + "\n").data(using: .utf8)!)
        try? handle.close()
    }
    print(line)
    fflush(stdout)
}
let probe = #"""
(() => {
 const send=o=>window.webkit.messageHandlers.probe.postMessage(JSON.stringify(o));
 window.__fluidProbe={draws:{},contexts:0};
 const shaders=new WeakMap(),programs=new WeakMap(),names=new WeakMap(),states=new WeakMap(),uniformNames=new WeakMap(); let trace=true;
 for(const kind of ['error','warn']){
   const original=console[kind]; console[kind]=function(...a){send({kind,text:a.map(String).join(' ')});original.apply(this,a);};
 }
 addEventListener('error',e=>send({kind:'exception',text:e.message,source:e.filename,line:e.lineno}));
 addEventListener('unhandledrejection',e=>send({kind:'rejection',text:String(e.reason)}));
 const proto=WebGL2RenderingContext.prototype;
 const shaderSource=proto.shaderSource;proto.shaderSource=function(s,src){shaders.set(s,src);return shaderSource.call(this,s,src);};
 const attach=proto.attachShader;proto.attachShader=function(p,s){const a=programs.get(p)||[];a.push(s);programs.set(p,a);return attach.call(this,p,s);};
 const use=proto.useProgram;proto.useProgram=function(p){
  if(p&&!names.has(p)){
    const src=(programs.get(p)||[]).map(s=>shaders.get(s)||'').join('\n');
    const label=src.includes('uWettingStride')?'wet':src.includes('uOccFrame')?'pieces':src.includes('uConfinement')?'forces':src.includes('uRear')&&src.includes('uDye')?'dye':src.includes('uForward')&&src.includes('uDissipation')?'correct':src.includes('uSeedOnly')?'bake':null;
    names.set(p,label);
  }
  states.set(this,p?names.get(p):null);return use.call(this,p);
 };
 const getError=proto.getError;
 const glError=(gl,command,detail='')=>{const error=getError.call(gl);if(error)send({kind:'glError',error,command,program:states.get(gl),detail,stack:new Error().stack});};
 const uniformLocation=proto.getUniformLocation;proto.getUniformLocation=function(p,n){const loc=uniformLocation.call(this,p,n);if(loc)uniformNames.set(loc,n);return loc;};
 for(const key of Object.getOwnPropertyNames(proto).filter(n=>/^uniform/.test(n))){const original=proto[key];if(typeof original!=='function')continue;proto[key]=function(...a){const result=original.apply(this,a);if(trace)glError(this,key,uniformNames.get(a[0])||'null');return result;};}
 for(const key of ['drawArrays','drawArraysInstanced']){
  const original=proto[key];proto[key]=function(...args){const label=states.get(this);if(label&&key==='drawArrays')window.__fluidProbe.draws[label]=(window.__fluidProbe.draws[label]||0)+1;
   if(trace)glError(this,'before '+key);const result=original.apply(this,args);glError(this,key);return result;};
 }

 const getContext=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...a){const gl=getContext.apply(this,a);if(a[0]==='webgl2'&&gl){window.__probeGL=gl;window.__fluidProbe.contexts++;send({kind:'gl',extensions:gl.getSupportedExtensions()});}return gl;};
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 let running=false;
 const timer=setInterval(async()=>{
  if(running||!document.body||document.documentElement.classList.contains('site-loading'))return;
  running=true;
  try{
   const L=await import(location.origin+'/static/site/lerp.js'),S=await import(location.origin+'/static/site/scene/scene.js');
   if(!S.getScene()?.inkReady?.()){running=false;return;}
   clearInterval(timer);glError(window.__probeGL,'loader-ready');trace=false;send({kind:'ready',classes:document.documentElement.className,at:performance.now(),agent:navigator.userAgent});
   const seek=P=>{
    const el=document.querySelector('.seam-hold[data-to="ink"]'),wrap=el.parentElement.classList.contains('seam-wrap')?el.parentElement:null;
    const band=wrap?.querySelector('.band'),shift=band?parseFloat(band.style.getPropertyValue('--held-shift'))||0:0;
    const pin=matchMedia('(pointer: coarse)').matches||innerWidth<700?L.HOLD.pinTouch:L.HOLD.pin;
    const hold=L.holdFor('ink',pin),ease=L.easeFor('ink',pin),T=(wrap||el).getBoundingClientRect().top+scrollY;
    const R=wrap?el.offsetHeight+shift:Math.max(1,el.offsetHeight-innerHeight),a=hold.leadIn*innerHeight,b=hold.leadOut*innerHeight;
    let lo=0,hi=1;for(let i=0;i<50;i++){const m=(lo+hi)/2;if(L.transitP(ease(m))<P)lo=m;else hi=m;}
    scrollTo({top:T-a+lo*(R+a+b),behavior:'instant'});
   };
   for(const [P,wait] of [[.59,900],[.65,1000],[.755,1000],[.755,2500],[.84,900],[.91,1000],[.91,2500],[.98,900],[1.08,900],[1.20,900],[1.15,900],[.98,900],[.91,1000],[.84,900],[.755,1500],[.65,1000]]){
    seek(P);await sleep(wait);
    send({kind:'stage',P,wait,classes:document.documentElement.className,counters:{...window.__fluidProbe.draws},glError:window.__probeGL?.getError(),ready:S.getScene()?.inkReady?.(),state:S.getScene()?.inkState?.(),y:scrollY});
   }
   send({kind:'end',counters:window.__fluidProbe.draws,at:performance.now()});
  }catch(e){clearInterval(timer);send({kind:'fatal',text:String(e)+' '+(e.stack||'')});}
 },200);
})();
"""#
final class Delegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    func applicationDidFinishLaunching(_ notification: Notification) {
        let controller = WKUserContentController()
        controller.add(self, name: "probe")
        controller.addUserScript(WKUserScript(source: probe, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let config = WKWebViewConfiguration()
        config.userContentController = controller
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1000, height: 760), configuration: config)
        web.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1000, height: 760), styleMask: [.titled, .closable, .resizable], backing: .buffered, defer: false)
        window.title = "Live ink WebKit compatibility"
        window.contentView = web
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        web.load(URLRequest(url: URL(string: "http://localhost:8100/")!))
        DispatchQueue.main.asyncAfter(deadline: .now() + 170) { report(["kind":"timeout"]);NSApp.terminate(nil) }
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        report(message.body)
        if let text = message.body as? String, text.contains("\"kind\":\"end\"") || text.contains("\"kind\":\"fatal\"") {
            let snap = WKSnapshotConfiguration()
            web.takeSnapshot(with: snap) { image, error in
                if let image = image, let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff), let png = bitmap.representation(using: .png, properties: [:]) {
                    try? png.write(to: URL(fileURLWithPath: "/tmp/ink-v6-webkit/final.png"))
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 1) { NSApp.terminate(nil) }
            }
        }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { report(["kind":"navigationError","error":error.localizedDescription]) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { report(["kind":"navigationError","error":error.localizedDescription]) }
}
let app = NSApplication.shared
let delegate = Delegate()
app.setActivationPolicy(.regular)
app.delegate = delegate
app.run()
