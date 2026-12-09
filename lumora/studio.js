'use strict';
const $=id=>document.getElementById(id);
const video=$('source'), canvas=$('canvas'), fileInput=$('file');
const keys=['sharp','denoise','bright','contrast','sat'];
const presets={natural:[20,10,0,3,4],clear:[35,18,2,6,6],cinema:[20,8,-2,10,-3]};
let file=null,sourceURL='',resultURL='',resultFile=null,run=null;
const status=t=>{$('status').textContent=t};
const change=()=>keys.forEach(k=>$(k+'Out').value=$(k).value+'%');
keys.forEach(k=>$(k).addEventListener('input',()=>{change();document.querySelectorAll('.preset').forEach(b=>b.classList.remove('selected'))}));
document.querySelectorAll('.preset').forEach(b=>b.addEventListener('click',()=>{presets[b.dataset.preset].forEach((v,i)=>$(keys[i]).value=v);change();document.querySelectorAll('.preset').forEach(x=>x.classList.toggle('selected',x===b))}));
function clearResult(){if(resultURL)URL.revokeObjectURL(resultURL);resultURL='';resultFile=null;$('finished').removeAttribute('src');$('result').hidden=true}
fileInput.addEventListener('change',()=>{
 if(run)return;file=fileInput.files[0];if(!file)return;
 if(sourceURL)URL.revokeObjectURL(sourceURL);clearResult();
 $('start').disabled=true;$('proof').disabled=true;$('details').textContent=file.name;
 sourceURL=URL.createObjectURL(file);video.src=sourceURL;video.load();$('preview').hidden=false;status('Po lexohet videoja…');
});
video.addEventListener('loadedmetadata',()=>{
 if(!Number.isFinite(video.duration)||!video.videoWidth){status('Formati nuk mund të lexohet. Provo MP4.');return}
 $('details').textContent=file.name+' • '+video.videoWidth+' × '+video.videoHeight+' • '+video.duration.toFixed(1)+' s';
 $('start').disabled=false;$('proof').disabled=false;
 status(video.duration<60?'Videoja është nën 60 sekonda. Mund ta përpunosh gjithsesi.':'Videoja është gati për përpunim.');
});
video.addEventListener('error',()=>{if(!run){status('Videoja nuk hapet në këtë shfletues. Provo MP4 H.264.');$('start').disabled=true}});
function setupGL(w,h){
 canvas.width=w;canvas.height=h;
 const gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL nuk është i disponueshëm.');
 const vs='attribute vec2 p; varying vec2 uv; void main(){gl_Position=vec4(p,0.,1.);uv=(p+1.)*.5;}';
 const fs='precision mediump float; varying vec2 uv; uniform sampler2D tex; uniform vec2 px; uniform float sharp,denoise,bright,contrast,sat; void main(){vec3 c=texture2D(tex,uv).rgb;vec3 a=(texture2D(tex,uv+vec2(px.x,0.)).rgb+texture2D(tex,uv-vec2(px.x,0.)).rgb+texture2D(tex,uv+vec2(0.,px.y)).rgb+texture2D(tex,uv-vec2(0.,px.y)).rgb)*.25;vec3 v=mix(c,a,denoise)+sharp*(c-a);v=(v-.5)*(1.+contrast)+.5+bright;float l=dot(v,vec3(.2126,.7152,.0722));v=mix(vec3(l),v,1.+sat);gl_FragColor=vec4(clamp(v,0.,1.),1.);}';
 function shader(t,s){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o}
 const prog=gl.createProgram(),vert=shader(gl.VERTEX_SHADER,vs),frag=shader(gl.FRAGMENT_SHADER,fs);
 gl.attachShader(prog,vert);gl.attachShader(prog,frag);gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error('Filtrat nuk hapen.');gl.useProgram(prog);
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const a=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.viewport(0,0,w,h);gl.uniform2f(gl.getUniformLocation(prog,'px'),1/video.videoWidth,1/video.videoHeight);
 keys.forEach(k=>gl.uniform1f(gl.getUniformLocation(prog,k),Number($(k).value)/100));
 return {draw(){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)},dispose(){gl.deleteTexture(tex);gl.deleteBuffer(b);gl.deleteProgram(prog);gl.deleteShader(vert);gl.deleteShader(frag)}};
}
let audioCtx=null,audioSource=null;
function seek(t){return new Promise((resolve,reject)=>{if(Math.abs(video.currentTime-t)<.01&&video.readyState>=2){resolve();return}let timer;const clean=()=>{clearTimeout(timer);video.removeEventListener('seeked',done)};const done=()=>{clean();resolve()};video.addEventListener('seeked',done,{once:true});timer=setTimeout(()=>{clean();reject(Error('Videoja nuk arriti të kthehet në fillim.'))},6000);video.currentTime=t})}
function lock(on){fileInput.disabled=on;$('start').disabled=on||!file;$('cancel').hidden=!on;document.querySelectorAll('.preset,input[type=range],#resolution,#audio').forEach(el=>el.disabled=on);video.controls=!on}
$('start').addEventListener('click',async()=>{
 if(run||!file)return;clearResult();video.pause();
 const r={cancelled:false,frame:0,rec:null,stream:null,renderer:null,ended:null,error:null,output:null,destination:null};run=r;lock(true);
 $('progress').hidden=false;$('progress').value=0;$('canvasBox').hidden=false;
 try{
  if(!canvas.captureStream||!window.MediaRecorder)throw Error('Ky shfletues nuk mbështet eksportin. Hape në Safari të përditësuar.');
  const wantAudio=$('audio').checked;
  if(wantAudio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Audioja nuk mbështetet në këtë shfletues.');if(!audioCtx){audioCtx=new AC();audioSource=audioCtx.createMediaElementSource(video);audioSource.connect(audioCtx.destination)}await audioCtx.resume()}
  await seek(0);if(r.cancelled)throw Error('Anuluar.');
  const limit=Number($('resolution').value),scale=Math.min(1,limit/Math.min(video.videoWidth,video.videoHeight),1920/Math.max(video.videoWidth,video.videoHeight));
  const w=Math.max(2,Math.floor(video.videoWidth*scale/2)*2),h=Math.max(2,Math.floor(video.videoHeight*scale/2)*2);
  r.renderer=setupGL(w,h);r.renderer.draw();
  r.stream=canvas.captureStream(30);
  if(wantAudio){r.destination=audioCtx.createMediaStreamDestination();audioSource.connect(r.destination);r.destination.stream.getAudioTracks().forEach(t=>r.stream.addTrack(t))}
  const formats=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'];
  const type=formats.find(x=>MediaRecorder.isTypeSupported(x));
  const options={videoBitsPerSecond:Math.max(3000000,Math.round(w*h*4)),audioBitsPerSecond:160000};if(type)options.mimeType=type;
  r.rec=new MediaRecorder(r.stream,options);const chunks=[];
  const done=new Promise((resolve,reject)=>{r.rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};r.rec.onstop=()=>resolve(new Blob(chunks,{type:r.rec.mimeType||type||'video/mp4'}));r.rec.onerror=()=>reject(Error('Regjistrimi dështoi. Provo 720p.'))});done.catch(()=>{});
  const stop=()=>{if(r.rec.state!=='inactive')r.rec.stop()};
  r.ended=stop;r.error=()=>{r.cancelled=true;stop()};video.addEventListener('ended',r.ended);video.addEventListener('error',r.error);
  const tick=()=>{if(r.cancelled)return;try{if(video.readyState>=2)r.renderer.draw();$('progress').value=Math.min(99,video.currentTime/video.duration*100);status('Po përpunohet… '+Math.round($('progress').value)+'%');if(!video.ended)r.frame=requestAnimationFrame(tick)}catch(e){r.cancelled=true;stop()}};
  r.rec.start(1000);await video.play();tick();
  const blob=await done;if(r.cancelled||!blob.size)throw Error(r.cancelled?'Përpunimi u anulua.':'Nuk u krijua video.');
  const ext=blob.type.includes('webm')?'webm':'mp4';resultFile=new File([blob],'LUMORA-'+Date.now()+'.'+ext,{type:blob.type.split(';')[0]});resultURL=URL.createObjectURL(resultFile);
  $('finished').src=resultURL;$('download').href=resultURL;$('download').download=resultFile.name;$('result').hidden=false;$('progress').value=100;
  status('Videoja është gati: '+w+' × '+h+' • '+ext.toUpperCase()+'. Kontrollo figurën dhe audion para publikimit.');
 }catch(e){status(e.message||'Përpunimi dështoi.')}
 finally{cancelAnimationFrame(r.frame);video.pause();if(r.rec&&r.rec.state!=='inactive')r.rec.stop();if(r.ended)video.removeEventListener('ended',r.ended);if(r.error)video.removeEventListener('error',r.error);if(r.destination){try{audioSource.disconnect(r.destination)}catch{}r.destination.stream.getTracks().forEach(t=>t.stop())}if(r.stream)r.stream.getTracks().forEach(t=>t.stop());if(r.renderer)r.renderer.dispose();run=null;lock(false);$('canvasBox').hidden=true}
});
$('cancel').addEventListener('click',()=>{if(!run)return;run.cancelled=true;video.pause();if(run.rec&&run.rec.state!=='inactive')run.rec.stop();status('Po ndalet…')});
$('share').addEventListener('click',async()=>{if(!resultFile)return;try{if(navigator.canShare&&navigator.canShare({files:[resultFile]})){await navigator.share({files:[resultFile],title:'LUMORA Video Studio'})}else{$('download').click()}}catch(e){if(e.name!=='AbortError')status('Përdor butonin Shkarko skedarin.')}});
$('proof').addEventListener('click',()=>{if(!file)return;const data={titulli:$('title').value,shenime:$('notes').value,skedari:file.name,madhesia_bytes:file.size,modifikuar:new Date(file.lastModified).toISOString(),kohezgjatja_sek:video.duration,rezolucioni:[video.videoWidth,video.videoHeight],data:new Date().toISOString(),burimi_AI:'Sipas deklarimit të autorit',shenim:'Dokumentim personal, jo verifikim i pavarur.'};const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='LUMORA-autoresia.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000)});
change();

