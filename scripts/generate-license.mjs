import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const defaultPrivKeyPath = path.join(__dirname, '.dev-private-key.pem');
const publicKeyModulePath = path.join(rootDir, 'src', 'main', 'license', 'publicKey.js');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[key] = val;
    }
  }
  return args;
}

function initKeys() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  fs.mkdirSync(path.dirname(publicKeyModulePath), { recursive: true });
  fs.writeFileSync(defaultPrivKeyPath, privateKey, 'utf8');
  fs.writeFileSync(
    publicKeyModulePath,
    `// Ed25519 Public Key for offline license verification (never embed private key here)\nconst LICENSE_PUBLIC_KEY_PEM = ${JSON.stringify(publicKey)};\n\nmodule.exports = { LICENSE_PUBLIC_KEY_PEM };\n`,
    'utf8'
  );
  console.log('Generated Ed25519 keypair.');
  console.log('Public key saved to:', publicKeyModulePath);
  console.log('Private key saved to:', defaultPrivKeyPath, '(keep secret, gitignored)');
}

function issueLicense(args) {
  const privKeyPath = args.key ? path.resolve(args.key) : defaultPrivKeyPath;
  if (!fs.existsSync(privKeyPath)) {
    console.error('Private key not found. Run: node scripts/generate-license.mjs --init-keys');
    process.exit(1);
  }
  const privateKeyPem = fs.readFileSync(privKeyPath, 'utf8');
  const isLifetime = args.lifetime === 'true' || args.lifetime === true;
  const licensee = args.to || 'Event Hall Owner';
  const plan = isLifetime ? 'Lifetime' : (args.plan || 'Pro');
  const now = new Date();

  let expiresAt = null;
  if (!isLifetime) {
    const days = Number(args.days || 365);
    if (!Number.isFinite(days) || days <= 0) {
      console.error('Invalid --days value. Must be a positive number.');
      process.exit(1);
    }
    expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
  }

  const payload = {
    licenseId: `LIC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    licensee,
    plan,
    issuedAt: now.toISOString(),
    expiresAt,
    maxHalls: Number(args.maxHalls || 10),
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto.sign(null, Buffer.from(payloadB64, 'utf8'), privateKeyPem);
  const sigB64 = signature.toString('base64url');
  const licenseKey = `EHBS-1.${payloadB64}.${sigB64}`;

  console.log('\n=== SIGNED LICENSE KEY ===');
  console.log(licenseKey);
  console.log('\nPayload:', JSON.stringify(payload, null, 2));
}

const args = parseArgs(process.argv.slice(2));
if (args['init-keys']) {
  initKeys();
} else {
  issueLicense(args);
}
