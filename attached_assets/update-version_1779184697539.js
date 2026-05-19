
const fs = require('fs');
const path = require('path');

// Generate version info
const versionInfo = {
  version: Date.now().toString(),
  timestamp: new Date().toISOString(),
  buildDate: new Date().toLocaleString('en-US', {
    timeZone: 'America/Chicago',
    dateStyle: 'full',
    timeStyle: 'long'
  })
};

// Write to version.json
const versionPath = path.join(__dirname, '..', 'version.json');
fs.writeFileSync(versionPath, JSON.stringify(versionInfo, null, 2));

console.log('✅ Version updated:', versionInfo.version);
console.log('📅 Build date:', versionInfo.buildDate);
