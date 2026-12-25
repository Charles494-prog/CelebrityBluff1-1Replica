import { createHash, randomBytes } from 'node:crypto';

export const LIFE = 40_000;
export const RENEW = 20_000;
const REMEMBER = 600_000;

export const digest = (secret) => createHash('sha256').update(secret).digest('base64url');
export const newSecret = () => randomBytes(32).toString('base64url');

export function createCodes({ now = Date.now, life = LIFE } = {}) {
  const codes = new Map();

  function forget() {
    codes.forEach((code, key) => {
      if (now() > code.until + REMEMBER) codes.delete(key);
    });
  }

  function endAll(status) {
    codes.forEach((code) => {
      if (code.status === 'open') code.status = now() < code.until ? status : 'expired';
    });
  }

  return {
    issue() {
      forget();
      const secret = newSecret();
      codes.set(digest(secret), { until: now() + life, status: 'open', proof: null, guest: null });
      return secret;
    },
    check(secret, proof) {
      const code = codes.get(digest(secret));
      if (!code) return { ok: false, reason: 'unknown' };
      if (code.status === 'used' && code.proof === digest(proof) && now() < code.until + life) {
        return { ok: true, again: code.guest };
      }
      if (code.status === 'open' && now() < code.until) return { ok: true, again: null };
      return { ok: false, reason: code.status === 'open' ? 'expired' : code.status };
    },
    use(secret, proof, guest) {
      const code = codes.get(digest(secret));
      code.proof = digest(proof);
      code.guest = guest;
      endAll('used');
    },
    cancel: () => endAll('expired'),
  };
}
