// Copies server/.env.example to server/.env on first setup (works on Windows, macOS and Linux).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const dir = path.join(__dirname, '..', 'server');
const target = path.join(dir, '.env');
if (fs.existsSync(target)) {
  console.log('server/.env already exists, leaving it alone.');
} else {
  const example = fs.readFileSync(path.join(dir, '.env.example'), 'utf8');
  fs.writeFileSync(target, example.replace('change-me-to-a-long-random-string', crypto.randomBytes(32).toString('hex')));
  console.log('Created server/.env with a random JWT secret.');
}
