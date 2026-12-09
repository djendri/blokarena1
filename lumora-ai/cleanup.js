'use strict';
const status = document.getElementById('status');
const button = document.getElementById('clear');
const modelCache = 'drishya-tiny-onnx-v2';
async function inspect() {
  if (!('caches' in window)) throw Error('Cache Storage nuk është i disponueshëm.');
  const names = await caches.keys();
  if (!names.includes(modelCache)) return { exists: false, count: 0 };
  const cache = await caches.open(modelCache);
  return { exists: true, count: (await cache.keys()).length };
}
async function show() {
  try {
    const s = await inspect();
    status.textContent = s.exists && s.count ? 'U gjetën ' + s.count + ' pjesë të ruajtura të modelit.' : 'Nuk u gjet model i ruajtur në këtë hapësirë.';
  } catch(e) { status.textContent = 'Kontrolli dështoi: ' + e.message; }
}
button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    const before = await inspect();
    await caches.delete(modelCache);
    try { localStorage.removeItem('lumoraLastPhase'); } catch {}
    const after = await inspect();
    if (after.exists) throw Error('Cache-i ende ekziston.');
    status.textContent = before.exists && before.count ? 'Modeli u fshi nga kjo hapësirë. Videot dhe fotot nuk janë prekur.' : 'Nuk kishte model të ruajtur në këtë hapësirë.';
  } catch(e) { status.textContent = 'Nuk u arrit fshirja: ' + e.message; }
  finally { button.disabled = false; }
});
show();
