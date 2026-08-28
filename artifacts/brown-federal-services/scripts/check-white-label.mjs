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
const bannedPatentLanguage = /\bpatents?\b|\bpatent[- ]pending\b/i;
const requiredBrownIdentity = /brown\s+federal\s+services/i;
const requiredDemoPath = /href=["']\/brown-federal-demo["']/;
const requiredStory = ['See Risk', 'Prove Controls', 'Govern AI', 'Install Guardrails', 'Keep Checking'];
const failures = [];

for (const relativePath of files) {
  const content = await readFile(path.join(artifactRoot, relativePath), 'utf8');

  if (bannedPartnerBrand.test(content)) {
    failures.push(`${relativePath}: contains the former partner brand`);
  }
  if (bannedPatentLanguage.test(content)) {
    failures.push(`${relativePath}: contains prohibited patent language`);
  }

  if (!requiredBrownIdentity.test(content)) {
    failures.push(`${relativePath}: is missing the Brown Federal Services identity`);
  }
}

const homeContent = await readFile(path.join(artifactRoot, 'src/pages/home.tsx'), 'utf8');
if (!requiredDemoPath.test(homeContent)) {
  failures.push('src/pages/home.tsx: is missing the public Brown Federal demo entry path');
}
if (!homeContent.includes('Where Cybersecurity Meets') || !homeContent.includes('AI Governance')) {
  failures.push('src/pages/home.tsx: is missing the shared cybersecurity and AI governance headline');
}
for (const storyStep of requiredStory) {
  if (!homeContent.includes(storyStep)) {
    failures.push(`src/pages/home.tsx: is missing operational story step "${storyStep}"`);
  }
}

if (failures.length > 0) {
  console.error('Brown Federal white-label guard failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Brown Federal white-label guard passed.');