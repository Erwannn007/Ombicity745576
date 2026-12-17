// Petit client PixelLab partagé (clé : variable PIXELLAB_API_KEY).
import fs from 'node:fs';
export const API = 'https://api.pixellab.ai/v2';
const KEY = process.env.PIXELLAB_API_KEY;
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function api(method, p, body) {
  if (!KEY) throw new Error('PIXELLAB_API_KEY manquante');
  for (let tries = 0; ; tries++) {
    const r = await fetch(API + p, { method, headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text();
    let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
    if (r.status === 429 && tries < 20) { await sleep(15000); continue; }
    if (!r.ok) throw new Error(`${method} ${p} -> ${r.status} ${text.slice(0, 600)}`);
    return json;
  }
}
export async function waitJob(id, label = 'job') {
  for (let i = 0; i < 400; i++) {
    const j = await api('GET', `/background-jobs/${id}`);
    if (j.status === 'completed') { process.stdout.write('\n'); return j; }
    if (j.status === 'failed') throw new Error(`${label} : échec ${JSON.stringify(j).slice(0, 600)}`);
    process.stdout.write(`\r  ${label} … ${j.status} ${i * 5}s   `);
    await sleep(5000);
  }
  throw new Error(`${label} : délai dépassé`);
}
export async function download(url, file) {
  const r = await fetch(url, url.startsWith(API) ? { headers: { Authorization: `Bearer ${KEY}` } } : {});
  if (!r.ok) throw new Error(`téléchargement ${url} -> ${r.status}`);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}
export const b64png = file => ({ type: 'base64', base64: fs.readFileSync(file).toString('base64'), format: 'png' });
