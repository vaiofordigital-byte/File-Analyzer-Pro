/**
 * Pure JavaScript SHA256 implementation + Base64 utilities
 * Compatible with Huawei HiLink router authentication (password_type=4)
 */

function utf8Encode(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 128) {
      out += String.fromCharCode(c);
    } else if (c > 127 && c < 2048) {
      out += String.fromCharCode((c >> 6) | 192);
      out += String.fromCharCode((c & 63) | 128);
    } else {
      out += String.fromCharCode((c >> 12) | 224);
      out += String.fromCharCode(((c >> 6) & 63) | 128);
      out += String.fromCharCode((c & 63) | 128);
    }
  }
  return out;
}

function rightRotate(val: number, amt: number): number {
  return (val >>> amt) | (val << (32 - amt));
}

export function sha256(message: string): string {
  const msg = utf8Encode(message);
  const maxWord = Math.pow(2, 32);

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, boolean> = {};

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = true;
      hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  let msgPadded = msg + '\x80';
  while (msgPadded.length % 64 !== 56) msgPadded += '\x00';

  const words: number[] = [];
  for (let i = 0; i < msgPadded.length; i++) {
    words[i >> 2] = (words[i >> 2] ?? 0) | (msgPadded.charCodeAt(i) << ((3 - i % 4) * 8));
  }
  const bitLen = msg.length * 8;
  words.push(Math.floor(bitLen / maxWord));
  words.push(bitLen >>> 0);

  const H = [...hash];

  for (let j = 0; j < words.length; ) {
    const w: number[] = words.slice(j, j + 16);
    j += 16;
    const oldHash = [...H];

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15] ?? 0;
      const w2 = w[i - 2] ?? 0;

      if (i >= 16) {
        w[i] = (
          (w[i - 16] ?? 0) +
          (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
          (w[i - 7] ?? 0) +
          (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
        ) | 0;
      }

      const a = H[0], e = H[4];
      const temp1 =
        H[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & H[5]) ^ (~e & H[6])) +
        k[i] +
        (w[i] ?? 0);

      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]));

      H.unshift(((temp1 + temp2) | 0));
      H[4] = (H[4] + temp1) | 0;
      H.length = 8;
    }

    for (let i = 0; i < 8; i++) H[i] = (H[i] + oldHash[i]) | 0;
  }

  return H.map(x => {
    const hex = (x >>> 0).toString(16);
    return '00000000'.slice(hex.length) + hex;
  }).join('');
}

/** Base64 encode (uses global btoa available in React Native / Expo) */
export function b64encode(str: string): string {
  return btoa(str);
}

/** Build Huawei login password field based on password_type */
export function buildPasswordField(
  username: string,
  password: string,
  token: string,
  passwordType: string
): string {
  if (passwordType === '4') {
    // New-style: base64(sha256(username + base64(sha256(password)) + token))
    const innerHash = sha256(password);
    const innerB64 = b64encode(innerHash);
    const outerHash = sha256(username + innerB64 + token);
    return `${b64encode(outerHash)}</Password><password_type>4</password_type>`;
  }
  // Legacy: base64(password)
  return `${b64encode(password)}</Password>`;
}
