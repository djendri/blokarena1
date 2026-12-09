'use strict';
const $=id=>document.getElementById(id);
const video=$('source'), canvas=$('canvas'), fileInput=$('file');
const keys=['sharp','denoise','bright','contrast','sat'];
const presets={natural:[20,10,0,3,4],clear:[55,18,2,7,8],cinema:[30,8,-2,12,-3]};
const fmtMB=n=>(n/1e6).toFixed(2)+' MB';
function targetBitrate(bytes,duration,w,h,quality){const source=bytes*8/Math.max(duration,0.1);const floor=Math.max(5000000,Math.round(w*h*6));const factor=quality==='max'?2.5:1.6;return Math.min(50000000,Math.max(floor*(quality==='max'?1.5:1),Math.ceil(source*factor)));}
function outputSize(w,h,choice){const scale=choice==='original'?1:Math.min(1,Number(choice)/Math.min(w,h),(Number(choice)*16/9)/Math.max(w,h));return [Math.max(2,Math.floor(w*scale/2)*2),Math.max(2,Math.floor(h*scale/2)*2)];}
let file=null,sourceURL='',resultURL='',resultFile=null,run=null;
const status=t=>{$('status').textContent=t};
const change=()=>keys.forEach(k=>$(k+'Out').value=$(k).value+'%');
keys.forEach(k=>$(k).addEventListener('input',()=>{change();document.querySelectorAll('.preset').forEach(b=>b.classList.remove('selected'))}));
document.querySelectorAll('.preset').forEach(b=>b.addEventListener('click',()=>{presets[b.dataset.preset].forEach((v,i)=>$(keys[i]).value=v);change();document.querySelectorAll('.preset').forEach(x=>x.classList.toggle('selected',x===b))}));
function clearResult(){if(resultURL)URL.revokeObjectURL(resultURL);resultURL='';resultFile=null;$('finished').removeAttribute('src');$('result').hidden=true}
fileInput.addEventListener('change',()=>{
 if(run)return;file=fileInput.files[0];if(!file)return;
 if(sourceURL)URL.revokeObjectURL(sourceURL);clearResult();$('comparison').hidden=true;$('compare').disabled=true;
 $('start').disabled=true;$('proof').disabled=true;$('details').textContent=file.name;
 sourceURL=URL.createObjectURL(file);video.src=sourceURL;video.load();$('preview').hidden=false;status('Po lexohet videoja…');
});
video.addEventListener('loadedmetadata',()=>{
 if(!Number.isFinite(video.duration)||!video.videoWidth){status('Formati nuk mund të lexohet. Provo MP4.');return}
 $('details').textContent=file.name+' • '+video.videoWidth+' × '+video.videoHeight+' • '+video.duration.toFixed(1)+' s • '+fmtMB(file.size)+' • ~'+(file.size*8/video.duration/1e6).toFixed(2)+' Mb/s gjithsej';
 $('start').disabled=false;$('proof').disabled=false;$('compare').disabled=false;
 status(video.duration<60?'Videoja është nën 60 sekonda. Mund ta përpunosh gjithsesi.':'Videoja është gati për përpunim.');
});
video.addEventListener('error',()=>{if(!run){status('Videoja nuk hapet në këtë shfletues. Provo MP4 H.264.');$('start').disabled=true}});
function setupGL(w,h,target=canvas){
 target.width=w;target.height=h;
 const gl=target.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL nuk është i disponueshëm.');
 const vs='attribute vec2 p; varying vec2 uv; void main(){gl_Position=vec4(p,0.,1.);uv=(p+1.)*.5;}';
 const fs='precision mediump float; varying vec2 uv; uniform sampler2D tex; uniform vec2 px; uniform float sharp,denoise,bright,contrast,sat; float wt(vec3 a,vec3 b){return 1.0-smoothstep(0.025,0.16,length(a-b));} void main(){vec3 c=texture2D(tex,uv).rgb;vec3 p=texture2D(tex,uv+vec2(px.x,0.)).rgb;vec3 q=texture2D(tex,uv-vec2(px.x,0.)).rgb;vec3 r=texture2D(tex,uv+vec2(0.,px.y)).rgb;vec3 s=texture2D(tex,uv-vec2(0.,px.y)).rgb;float a=wt(c,p),b=wt(c,q),d=wt(c,r),e=wt(c,s);vec3 smooth=(c+a*p+b*q+d*r+e*s)/(1.+a+b+d+e);vec3 blur=(p+q+r+s)*.25;vec3 edge=c-blur;float gate=smoothstep(.018,.10,length(edge));vec3 v=mix(c,smooth,denoise)+sharp*gate*edge;v=(v-.5)*(1.+contrast)+.5+bright;float l=dot(v,vec3(.2126,.7152,.0722));v=mix(vec3(l),v,1.+sat);gl_FragColor=vec4(clamp(v,0.,1.),1.);}';
 function shader(t,s){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o}
 const prog=gl.createProgram(),vert=shader(gl.VERTEX_SHADER,vs),frag=shader(gl.FRAGMENT_SHADER,fs);
 gl.attachShader(prog,vert);gl.attachShader(prog,frag);gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error('Filtrat nuk hapen.');gl.useProgram(prog);
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const a=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 if(w>gl.getParameter(gl.MAX_TEXTURE_SIZE)||h>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error('Rezolucioni është tepër i madh për pajisjen. Zgjidh Full HD.');gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.viewport(0,0,w,h);gl.uniform2f(gl.getUniformLocation(prog,'px'),1/video.videoWidth,1/video.videoHeight);
 keys.forEach(k=>gl.uniform1f(gl.getUniformLocation(prog,k),Number($(k).value)/100));
 return {draw(){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)},dispose(){gl.deleteTexture(tex);gl.deleteBuffer(b);gl.deleteProgram(prog);gl.deleteShader(vert);gl.deleteShader(frag)}};
}
let audioCtx=null,audioSource=null;
function seek(t){return new Promise((resolve,reject)=>{if(Math.abs(video.currentTime-t)<.01&&video.readyState>=2){resolve();return}let timer;const clean=()=>{clearTimeout(timer);video.removeEventListener('seeked',done)};const done=()=>{clean();resolve()};video.addEventListener('seeked',done,{once:true});timer=setTimeout(()=>{clean();reject(Error('Videoja nuk arriti të kthehet në fillim.'))},6000);video.currentTime=t})}
function lock(on){fileInput.disabled=on;$('start').disabled=on||!file;$('cancel').hidden=!on;document.querySelectorAll('.preset,input[type=range],#resolution,#audio,#quality,#compare').forEach(el=>el.disabled=on);video.controls=!on}
$('start').addEventListener('click',async()=>{
 if(run||!file)return;clearResult();video.pause();
 const r={cancelled:false,frame:0,rec:null,stream:null,renderer:null,ended:null,error:null,output:null,destination:null};run=r;lock(true);
 $('progress').hidden=false;$('progress').value=0;$('canvasBox').hidden=false;
 try{
  if(!canvas.captureStream||!window.MediaRecorder)throw Error('Ky shfletues nuk mbështet eksportin. Hape në Safari të përditësuar.');
  const wantAudio=$('audio').checked;
  if(wantAudio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Audioja nuk mbështetet në këtë shfletues.');if(!audioCtx){audioCtx=new AC();audioSource=audioCtx.createMediaElementSource(video);audioSource.connect(audioCtx.destination)}await audioCtx.resume()}
  await seek(0);if(r.cancelled)throw Error('Anuluar.');
  const [w,h]=outputSize(video.videoWidth,video.videoHeight,$('resolution').value);
  r.renderer=setupGL(w,h);r.renderer.draw();
  r.stream=canvas.captureStream(30);
  if(wantAudio){r.destination=audioCtx.createMediaStreamDestination();audioSource.connect(r.destination);r.destination.stream.getAudioTracks().forEach(t=>r.stream.addTrack(t))}
  const formats=['video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
  const type=formats.find(x=>MediaRecorder.isTypeSupported(x));
  const requested=targetBitrate(file.size,video.duration,w,h,$('quality').value);
  const options={videoBitsPerSecond:requested,audioBitsPerSecond:256000};if(type)options.mimeType=type;
  r.rec=new MediaRecorder(r.stream,options);const chunks=[];
  const done=new Promise((resolve,reject)=>{r.rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};r.rec.onstop=()=>resolve(new Blob(chunks,{type:r.rec.mimeType||type||'video/mp4'}));r.rec.onerror=()=>reject(Error('Regjistrimi dështoi. Provo 720p.'))});done.catch(()=>{});
  const stop=()=>{if(r.rec.state!=='inactive')r.rec.stop()};
  r.ended=stop;r.error=()=>{r.cancelled=true;stop()};video.addEventListener('ended',r.ended);video.addEventListener('error',r.error);
  const tick=()=>{if(r.cancelled)return;try{if(video.readyState>=2)r.renderer.draw();$('progress').value=Math.min(99,video.currentTime/video.duration*100);status('Po përpunohet… '+Math.round($('progress').value)+'%');if(!video.ended)r.frame=requestAnimationFrame(tick)}catch(e){r.cancelled=true;stop()}};
  r.rec.start(1000);await video.play();tick();
  const blob=await done;if(r.cancelled||!blob.size)throw Error(r.cancelled?'Përpunimi u anulua.':'Nuk u krijua video.');
  const ext=blob.type.includes('webm')?'webm':'mp4';resultFile=new File([blob],'LUMORA-'+Date.now()+'.'+ext,{type:blob.type.split(';')[0]});resultURL=URL.createObjectURL(resultFile);
  $('finished').src=resultURL;$('download').href=resultURL;
  const sourceSize=file.size,sourceDuration=video.duration,sourceW=video.videoWidth,sourceH=video.videoHeight;
  const output=$('finished');$('metrics').textContent='Origjinali: '+fmtMB(sourceSize)+' · '+sourceW+' × '+sourceH+' · '+sourceDuration.toFixed(2)+' s. Eksporti: '+fmtMB(blob.size)+' · bitrate i kërkuar '+(requested/1e6).toFixed(1)+' Mb/s. '+(blob.size<sourceSize?'Eksporti është më i vogël; kontrollo cilësinë.':'Madhësia nuk garanton cilësinë.');
  output.onloadedmetadata=()=>{const dur=output.duration;const warning=Number.isFinite(dur)&&Math.abs(dur-sourceDuration)>Math.max(.25,sourceDuration*.02)?' KUJDES: kohëzgjatja ndryshon.':'';$('metrics').textContent='Origjinali: '+fmtMB(sourceSize)+' · '+sourceW+' × '+sourceH+' · '+sourceDuration.toFixed(2)+' s. Eksporti: '+fmtMB(blob.size)+' · '+output.videoWidth+' × '+output.videoHeight+' · '+(Number.isFinite(dur)?dur.toFixed(2)+' s · '+(blob.size*8/dur/1e6).toFixed(2)+' Mb/s':'kohëzgjatja e panjohur')+'. '+(blob.size<sourceSize?'Eksporti është më i vogël; kontrollo cilësinë.':'Madhësia nuk garanton cilësinë.')+warning;};$('download').download=resultFile.name;$('result').hidden=false;$('progress').value=100;
  status('Videoja është gati: '+w+' × '+h+' • '+ext.toUpperCase()+'. Kontrollo figurën dhe audion para publikimit.');
 }catch(e){status(e.message||'Përpunimi dështoi.')}
 finally{cancelAnimationFrame(r.frame);video.pause();if(r.rec&&r.rec.state!=='inactive')r.rec.stop();if(r.ended)video.removeEventListener('ended',r.ended);if(r.error)video.removeEventListener('error',r.error);if(r.destination){try{audioSource.disconnect(r.destination)}catch{}r.destination.stream.getTracks().forEach(t=>t.stop())}if(r.stream)r.stream.getTracks().forEach(t=>t.stop());if(r.renderer)r.renderer.dispose();run=null;lock(false);$('canvasBox').hidden=true}
});
$('compare').addEventListener('click',async()=>{if(run||!file)return;try{video.pause();if(video.readyState<2)throw Error('Luaje videon pak dhe provo përsëri.');const [w,h]=outputSize(video.videoWidth,video.videoHeight,'720');const original=$('beforeFrame');original.width=w;original.height=h;original.getContext('2d').drawImage(video,0,0,w,h);const renderer=setupGL(w,h,$('afterFrame'));try{renderer.draw()}finally{renderer.dispose()}$('comparison').hidden=false;status('Krahasim i të njëjtit kuadër. Ndrysho filtrat dhe shtyp përsëri Krahaso.')}catch(e){status(e.message)}});
$('cancel').addEventListener('click',()=>{if(!run)return;run.cancelled=true;video.pause();if(run.rec&&run.rec.state!=='inactive')run.rec.stop();status('Po ndalet…')});
$('share').addEventListener('click',async()=>{if(!resultFile)return;try{if(navigator.canShare&&navigator.canShare({files:[resultFile]})){await navigator.share({files:[resultFile],title:'LUMORA Video Studio'})}else{$('download').click()}}catch(e){if(e.name!=='AbortError')status('Përdor butonin Shkarko skedarin.')}});
$('proof').addEventListener('click',()=>{if(!file)return;const data={titulli:$('title').value,shenime:$('notes').value,skedari:file.name,madhesia_bytes:file.size,modifikuar:new Date(file.lastModified).toISOString(),kohezgjatja_sek:video.duration,rezolucioni:[video.videoWidth,video.videoHeight],data:new Date().toISOString(),burimi_AI:'Sipas deklarimit të autorit',shenim:'Dokumentim personal, jo verifikim i pavarur.'};const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='LUMORA-autoresia.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000)});
change();

