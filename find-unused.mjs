import fs from 'fs';
import path from 'path';

function getAllFiles(dir, ext) {
  let files = [];
  function walk(d) {
    const entries = fs.readdirSync(d, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(ext)) files.push(full);
    }
  }
  walk(dir);
  return files;
}

const allTsFiles = getAllFiles('src', '.ts');
const allTsxFiles = getAllFiles('src', '.tsx');
const allFiles = [...allTsFiles, ...allTsxFiles];

const routePatterns = [
  'page.tsx', 'layout.tsx', 'route.ts', 'loading.tsx', 'error.tsx',
  'not-found.tsx', 'robots.ts', 'sitemap.ts', 'proxy.ts'
];

const imports = new Set();
for (const file of allFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const matches = content.match(/from\s+['"]@\/[^'"]+['"]/g);
  if (matches) {
    for (const m of matches) {
      imports.add(m.replace(/from\s+['"]@\//, '').replace(/['"]/, ''));
    }
  }
}

function isRouteFile(file) {
  const name = path.basename(file);
  return routePatterns.some(p => name === p || name.endsWith('/' + p));
}

function getImportPath(file) {
  const rel = path.relative('src', file);
  return '@/' + rel.replace(/\.tsx?$/, '').replace(/\\/g, '/');
}

console.log('=== UNUSED FILES (not imported anywhere, not route files) ===');
for (const file of allFiles) {
  if (isRouteFile(file)) continue;
  const importPath = getImportPath(file);
  if (!imports.has(importPath)) {
    console.log(file);
  }
}

console.log('');
console.log('=== LIB FILES ===');
for (const file of allFiles.filter(f => f.startsWith('src\\lib\\') || f.startsWith('src/lib/'))) {
  if (isRouteFile(file)) continue;
  const importPath = getImportPath(file);
  const used = imports.has(importPath);
  console.log(file + (used ? ' [USED]' : ' [UNUSED]'));
}

console.log('');
console.log('=== COMPONENT FILES ===');
for (const file of allFiles.filter(f => f.startsWith('src\\components\\') || f.startsWith('src/components/'))) {
  if (isRouteFile(file)) continue;
  const importPath = getImportPath(file);
  const used = imports.has(importPath);
  console.log(file + (used ? ' [USED]' : ' [UNUSED]'));
}

console.log('');
console.log('=== HOOK FILES ===');
for (const file of allFiles.filter(f => f.startsWith('src\\hooks\\') || f.startsWith('src/hooks/'))) {
  if (isRouteFile(file)) continue;
  const importPath = getImportPath(file);
  const used = imports.has(importPath);
  console.log(file + (used ? ' [USED]' : ' [UNUSED]'));
}