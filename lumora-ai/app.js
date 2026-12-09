const $=id=>document.getElementById(id);
let engine,api,frames,timer,outputURL,hasGPU=false;
const mb=n=>Math.round(n/1e6)+' MB';
async function probe(){
 try{hasGPU=!!(navigator.gpu&&await navigator.gpu.requestAdapter());$('device').textContent=hasGPU?'WebGPU u gjet. Kjo nuk garanton memorie të mjaftueshme.':'Nuk u gjet WebGPU. Ky version nuk nis gjenerimin në CPU të telefonit.'}
 catch(e){$('device').textContent='Kontrolli i WebGPU dështoi: '+e.message}
 $('load').disabled=!hasGPU||!$('agree').checked;
}
$('agree').onchange=()=>{$('load').disabled=!hasGPU||!$('agree').checked||!!engine};
probe();
try{const last=localStorage.getItem('lumoraLastPhase');if(last)$('loadStatus').textContent='Ngarkimi i mëparshëm nuk përfundoi: '+last+' Provo përsëri vetëm nëse dëshiron.'}catch{}
$('load').onclick=async()=>{
 if(!hasGPU||!$('agree').checked)return;
 $('load').disabled=true;$('agree').disabled=true;$('loadProgress').hidden=false;
 try{
 $('loadStatus').textContent='Po ngarkohen bibliotekat…';api=await import('./drishya-web.js?v=02');
 const d=new api.DrishyaWeb();const plan=await d.plan();
 if(!plan.webgpu)throw Error('WebGPU nuk është i disponueshëm.');
 const names=['Motori i tekstit','Motori i videos','Dekoduesi i kuadrove'];
 try{await navigator.storage?.persist?.()}catch{}
 const phase=(type,i)=>{const label=type==='tokenizer'?'Po përgatitet lexuesi i promptit…':type==='prepare'?'Po përgatitet '+names[i]+' ('+(i+1)+'/3) në memorie.':'Po kontrollohet '+names[i]+'…';$('loadStatus').textContent=label;try{localStorage.setItem('lumoraLastPhase',label)}catch{}};
 const st=await d.load((l,t,cached,i)=>{$('loadProgress').value=Math.min(100,l*100/(t||1));$('loadStatus').textContent=(cached?'Nga memoria e telefonit: ':'Nga interneti: ')+mb(l)+' / '+mb(t)+' gjithsej · '+names[i];},phase);
 engine=d;$('loadProgress').value=100;$('loadStatus').textContent=st.fromCache?'Modeli u ngarkua nga memoria e telefonit. Gati!':'Modeli u ngarkua. Gati!';$('work').hidden=false;try{localStorage.removeItem('lumoraLastPhase')}catch{}
 }catch(e){$('loadStatus').textContent='Nuk u ngarkua: '+(e.message||e)+'. Mund të jetë kufiri i memories. Rifresko faqen për të provuar përsëri.';$('agree').disabled=false;$('load').disabled=false;}
};
$('generate').onclick=async()=>{
 const prompt=$('prompt').value.trim();if(!engine||!prompt){$('genStatus').textContent='Shkruaj promptin.';return}
 $('generate').disabled=true;$('save').disabled=true;$('download').hidden=true;$('preview').hidden=true;
 clearInterval(timer);frames=null;$('genProgress').hidden=false;$('genProgress').value=0;
 try{
 $('genStatus').textContent='Po përgatitet prompti…';
 const file=$('photo').files[0];const image=file?(await api.prepareImage(file)).rgb:null;
 const r=await engine.generate(prompt,{steps:Number($('steps').value),seed:Math.floor(Math.random()*4294967296),image,onStep:(i,n)=>{$('genProgress').value=i*100/n;$('genStatus').textContent='Gjenerimi: '+i+' / '+n+' hapa.'}});
 frames=api.markedFrames(r.frames);if(!frames.length)throw Error('Nuk u prodhuan kuadro.');
 $('canvas').hidden=false;const g=$('canvas').getContext('2d');let i=0;g.putImageData(frames[0],0,0);timer=setInterval(()=>{g.putImageData(frames[i++%frames.length],0,0)},125);
 $('genStatus').textContent='Videoja e provës është gati. 256 × 256, rreth 2 sekonda, pa zë.';$('save').disabled=false;
 }catch(e){$('genStatus').textContent='Gjenerimi dështoi: '+(e.message||e)}
 finally{$('generate').disabled=false}
};
async function record(frames){
 const cv=document.createElement('canvas');cv.width=256;cv.height=256;const ctx=cv.getContext('2d');ctx.putImageData(frames[0],0,0);
 if(!cv.captureStream||!window.MediaRecorder)throw Error('Eksporti nuk mbështetet në këtë shfletues.');
 const stream=cv.captureStream(8),types=['video/mp4','video/webm;codecs=vp8','video/webm'],type=types.find(t=>MediaRecorder.isTypeSupported(t));
 if(!type){stream.getTracks().forEach(t=>t.stop());throw Error('Asnjë format video i mbështetur.')}
 try{return await new Promise((resolve,reject)=>{const rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:2000000});let chunks=[],i=0;rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onerror=()=>reject(Error('Eksporti dështoi.'));rec.onstop=()=>resolve(new Blob(chunks,{type:rec.mimeType||type}));rec.start();function tick(){if(rec.state==='inactive')return;if(i>=frames.length){rec.stop();return}ctx.putImageData(frames[i++],0,0);setTimeout(tick,125)}tick()})}finally{stream.getTracks().forEach(t=>t.stop())}
}
$('save').onclick=async()=>{if(!frames)return;$('save').disabled=true;$('generate').disabled=true;try{const blob=await record(frames);if(!blob.size)throw Error('Skedari bosh.');if(outputURL)URL.revokeObjectURL(outputURL);outputURL=URL.createObjectURL(blob);const ext=blob.type.includes('mp4')?'mp4':'webm';$('preview').src=outputURL;$('preview').hidden=false;$('download').href=outputURL;$('download').download='lumora-test.'+ext;$('download').hidden=false;$('genStatus').textContent='Skedari është gati. Shtyp Shkarko videon.'}catch(e){$('genStatus').textContent=e.message||String(e)}finally{$('save').disabled=false;$('generate').disabled=false}};
