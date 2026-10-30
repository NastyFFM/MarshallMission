import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'certs');

export function lanIp() {
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list ?? []) if (i.family === 'IPv4' && !i.internal) return i.address;
  return '127.0.0.1';
}

// ponytail: generated once; after the LAN IP changes run `rm -r certs` to regenerate
export function ensureCert() {
  const keyFile = path.join(dir, 'key.pem');
  const certFile = path.join(dir, 'cert.pem');
  if (!fs.existsSync(keyFile) || !fs.existsSync(certFile)) {
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365',
      '-keyout', keyFile, '-out', certFile, '-subj', '/CN=santa-mission',
      '-addext', `subjectAltName=DNS:localhost,IP:127.0.0.1,IP:${lanIp()}`,
    ], { stdio: 'ignore' });
  }
  return { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) };
}
