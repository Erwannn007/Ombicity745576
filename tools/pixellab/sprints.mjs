#!/usr/bin/env node
// Les 3 sprints du grand format (mode v3 de PixelLab, une tâche par direction). Clé : PIXELLAB_API_KEY.
//   node tools/pixellab/sprints.mjs            # génère les directions manquantes de chaque style
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, waitJob } from './pl.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STATE = path.join(HERE, 'creator-state-hd.json');
const st = JSON.parse(fs.readFileSync(STATE, 'utf8'));
const DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
export const SPRINTS = [
  { key: 'naruto', name: 'Naruto run', desc: 'running fast in the famous ninja run pose: upper body leaning strongly forward almost horizontal, head forward, both arms held straight and stiff stretched backwards behind the back, legs running with big fast strides' },
  { key: 'rush', name: 'Rush sprint', desc: 'explosive rush sprint: torso leaning far forward, fists clenched, arms pumping hard bent at the elbows, knees driving high, very long powerful strides' },
  { key: 'pro', name: 'Sprint pro', desc: 'athlete sprinting with perfect running form: torso upright and slightly forward, arms bent at 90 degrees pumping straight forward and back, high knees, fast light steps on the toes' },
];
st.sprints ||= {};
for (const s of SPRINTS) {
  const ch = await api('GET', `/characters/${st.characterId}`);
  const a = st.sprints[s.key] && ch.animations.find(x => x.animation_group_id === st.sprints[s.key]);
  const have = new Set((a?.directions || []).map(d => d.direction));
  const missing = DIRS.filter(d => !have.has(d));
  if (!missing.length) { console.log(`${s.name} : 8 directions`); continue; }
  const r = await api('POST', '/animate-character', { character_id: st.characterId, mode: 'v3', animation_name: `sprint-${s.key}`, action_description: s.desc, frame_count: 6, keep_first_frame: false, directions: missing, animation_group_id: a ? st.sprints[s.key] : undefined });
  st.sprints[s.key] = r.animation_group_id; fs.writeFileSync(STATE, JSON.stringify(st, null, 2) + '\n');
  for (const [i, j] of r.background_job_ids.entries()) await waitJob(j, `${s.name} ${r.directions[i]}`);
  console.log(`✓ ${s.name}`);
}
console.log('reste', (await api('GET', '/balance')).subscription.generations);
