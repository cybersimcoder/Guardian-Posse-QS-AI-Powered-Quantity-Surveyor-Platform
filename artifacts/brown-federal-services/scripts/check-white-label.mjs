import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const artifactRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  'src/pages/home.tsx',
  'index.html',
  '.replit-artifact/artifact.toml',
];

const bannedPartnerBrand = /guardian\s+posse/i;
const requiredBrownIdentity = /brown\s+federal\s+services/i;
const failures = [];

for (const relativePath of files) {
  const content = await readFile(path.join(artifactRoot, relativePath), 'utf8');

  if (bannedPartnerBrand.test(content)) {
    failures.push(`${relativePath}: contains the former partner brand`);
  }

  if (!requiredBrownIdentity.test(content)) {
    failures.push(`${relativePath}: is missing the Brown Federal Services identity`);
  }
}

if (failures.length > 0) {
  console.error('Brown Federal white-label guard failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Brown Federal white-label guard passed.');