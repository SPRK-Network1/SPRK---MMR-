// The pages, served the way the live site serves them, from the files in this repository:
//   · /slp and /slp/ both open slp/index.html
//   · capitals count. A Mac forgives /funnel1, the live site answers it with "not found"
//   · the addresses in vercel.json that lead to another page's file (/special-<name>, /welcome-<name>)
//   · what .vercelignore names isn't there
//
// A fault can be built in for a run (see faults.mjs). It changes what is read here, never the file itself.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp4': 'video/mp4',
  '.json': 'application/json', '.md': 'text/markdown',
};

function listFiles(root, folder = '') {
  return fs.readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap(entry => {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') return [];
    const name = folder ? `${folder}/${entry.name}` : entry.name;
    return entry.isDirectory() ? listFiles(root, name) : [name];
  });
}

function buildIn(text, fault) {
  const parts = text.split(fault.find);
  const times = fault.times || 1;
  if (parts.length - 1 !== times) {
    throw new Error(`the fault can't be built in: ${fault.file} holds "${String(fault.find).slice(0, 80)}" ${parts.length - 1} times, not ${times}`);
  }
  return parts.join(fault.put);
}

export function openSite(root, faults = []) {
  const kept = new Map();
  const names = new Set(listFiles(root));
  // Names with a dot in front are left out above, but these three change what the live site serves.
  for (const name of ['.vercelignore', '.nowignore', '.vercel/output']) if (fs.existsSync(path.join(root, name))) names.add(name);
  for (const fault of faults) if (fault.newFile) names.add(fault.file);

  function read(file) {
    if (!kept.has(file)) {
      const added = faults.find(fault => fault.newFile && fault.file === file);
      let body = added ? Buffer.from(added.put) : fs.readFileSync(path.join(root, file));
      const edits = faults.filter(fault => fault.file === file && !fault.newFile);
      if (edits.length) body = Buffer.from(edits.reduce(buildIn, body.toString('utf8')));
      kept.set(file, body);
    }
    return kept.get(file);
  }
  const text = file => read(file).toString('utf8');

  const rewrites = (names.has('vercel.json') ? JSON.parse(text('vercel.json')).rewrites || [] : []).map(rule => ({
    match: new RegExp('^' + rule.source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:[A-Za-z]+/g, '[^/]+?') + '$'),
    file: rule.destination.replace(/^\//, ''),
  }));

  // A name in it hides every file and folder of that name. More than names (*, !) isn't read here, but reported (files.mjs).
  const keptOff = names.has('.vercelignore') ? text('.vercelignore').split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#')) : [];
  const online = file => file && !file.split('/').some(part => keptOff.includes(part));

  // The file behind an address of ours, or null when the live site would answer "not found".
  function find(pathname) {
    let name;
    try { name = decodeURIComponent(pathname); } catch { return null; }
    const bare = name.replace(/^\/+|\/+$/g, '');
    if (bare && names.has(bare) && !name.endsWith('/')) return bare;
    const index = bare ? `${bare}/index.html` : 'index.html';
    if (names.has(index)) return index;
    const rule = rewrites.find(r => r.match.test(name));
    return rule && names.has(rule.file) ? rule.file : null;
  }

  return {
    root,
    text,
    pages: [...names].filter(name => name.endsWith('.html')).sort(),
    inRoot: [...new Set([...names].map(name => name.split('/')[0]))].filter(name => name !== '.vercelignore').sort(),
    keptOff,
    has: name => names.has(name),
    serve(pathname) {
      const file = find(pathname);
      return !online(file) ? null : { file, body: read(file), type: TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' };
    },
    fingerprint: file => createHash('sha256').update(read(file)).digest('hex'),
  };
}
