import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// T[byte]: -4 LF, -3 space, -1 invalid, 0-9 digit value,
// 110+c for a letter (either case) whose IBAN value is 10+c.
const T = new Int16Array(256).fill(-1);
T[10] = -4;
T[32] = -3;
for (let d = 0; d < 10; d++) T[48 + d] = d;
for (let c = 0; c < 26; c++) {
  T[65 + c] = 110 + c;
  T[97 + c] = 110 + c;
}

// T2[(b1<<8)|b2] packs a two-byte step of the running number, reduced
// mod 97: (non-space char count << 14) | (multiplier mod 97 << 7) |
// (value mod 97), or 0 when the pair cannot be taken together. Pairs
// cover two alphanumerics, an alphanumeric with a space on either
// side, and two spaces. Only rem mod 97 is ever needed, so storing the
// step already reduced keeps rem < 97 after every suffix step and all
// arithmetic in small integers (no doubles, no 2^53 bound to watch).
const T2 = new Int32Array(65536);
{
  const B = [], V = [], M = [];
  for (let d = 0; d < 10; d++) { B.push(48 + d); V.push(d); M.push(10); }
  for (let c = 0; c < 26; c++) {
    B.push(65 + c, 97 + c); V.push(10 + c, 10 + c); M.push(100, 100);
  }
  for (let a = 0; a < 62; a++) {
    for (let b = 0; b < 62; b++) {
      T2[(B[a] << 8) | B[b]] =
        (2 << 14) | (((M[a] * M[b]) % 97) << 7) | ((V[a] * M[b] + V[b]) % 97);
    }
    T2[(B[a] << 8) | 32] = (1 << 14) | ((M[a] % 97) << 7) | (V[a] % 97);
    T2[(32 << 8) | B[a]] = (1 << 14) | ((M[a] % 97) << 7) | (V[a] % 97);
  }
  T2[(32 << 8) | 32] = 1 << 7; // two spaces: count 0, multiplier 1, value 0
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const len = buf.length;

let cap = len + 1024;
let out = Buffer.allocUnsafe(cap);
let o = 0;
let i = 0;

while (i < len) {
  let n = 0; // non-space chars seen on this line
  let head = 0; // first 4 chars as a 6-digit number (CC letters + check digits)
  let rem = 0; // suffix (chars from the 5th on) mod 97, always < 97
  let c1 = 88; // 'X'
  let c2 = 88;
  let bad = false;
  let eol = false;
  let skip = false;

  // Fast paths: empty, one-byte, and spaces-only (up to 3 spaces) lines
  // are XX INVALID (n stays 0); a compact CCdd head, the common layout,
  // is taken in one step. Anything else falls through to the general
  // loop below with i untouched, preserving its exact semantics.
  // (a | 32) lies in 97..122 exactly for ASCII letters either case.
  {
    const a = buf[i];
    if (a === 10) { i++; skip = true; }
    else if (buf[i + 1] === 10) { i += 2; skip = true; }
    else if (a === 32 && buf[i + 2] === 10) { i += 3; skip = true; }
    else if (a === 32 && buf[i + 1] === 32 && buf[i + 3] === 10) { i += 4; skip = true; }
    else if (i + 4 <= len) {
      const aL = a | 32, bL = buf[i + 1] | 32;
      const c = buf[i + 2], e = buf[i + 3];
      if (aL >= 97 && aL <= 122 && bL >= 97 && bL <= 122 &&
          c >= 48 && c <= 57 && e >= 48 && e <= 57) {
        c1 = aL - 32; c2 = bL - 32;
        head = ((aL - 87) * 100 + (bL - 87)) * 100 + (c - 48) * 10 + (e - 48);
        n = 4; i += 4;
      }
    }
  }

  // Head phase: the first 4 non-space chars, one byte at a time.
  while (!skip && n < 4 && i < len) {
    const code = T[buf[i++]];
    if (code >= 0) {
      if (n < 2) {
        if (code < 100) { bad = true; break; } // not a leading letter
        if (n === 0) c1 = code - 45; else c2 = code - 45;
        head = head * 100 + code - 100;
      } else {
        if (code >= 100) { bad = true; break; } // letter in check digits
        head = head * 10 + code;
      }
      n++;
    } else if (code === -3) {
      continue; // space
    } else if (code === -4) {
      eol = true; break; // LF
    } else {
      bad = true; break; // punctuation / non-ASCII
    }
  }

  // Suffix phase: two or four bytes per step via T2 where possible.
  // Reading buf past the end yields undefined, which indexes T2 at a
  // pair whose second byte is 0; no such entry is set, so it falls
  // through to the single-byte path.
  if (!bad && !eol && n === 4) {
    while (i < len) {
      const p = T2[(buf[i] << 8) | buf[i + 1]];
      if (p && n < 33) {
        if (n < 31) {
          const q = T2[(buf[i + 2] << 8) | buf[i + 3]];
          if (q) {
            i += 4;
            n += (p >> 14) + (q >> 14);
            rem = (rem * ((p >> 7) & 127) * ((q >> 7) & 127) +
              (p & 127) * ((q >> 7) & 127) + (q & 127)) % 97;
            continue;
          }
        }
        i += 2;
        n += p >> 14;
        rem = (rem * ((p >> 7) & 127) + (p & 127)) % 97;
        continue;
      }
      const code = T[buf[i++]];
      if (code >= 0) {
        n++;
        if (n > 34) { bad = true; break; } // too long
        rem = (code < 10 ? rem * 10 + code : rem * 100 + code - 100) % 97;
      } else if (code === -3) {
        continue;
      } else if (code === -4) {
        eol = true; break;
      } else {
        bad = true; break;
      }
    }
  }

  if (bad) {
    // The answer is already decided; skip the rest of the line natively.
    const e = buf.indexOf(10, i);
    i = e < 0 ? len : e + 1;
  }
  if (n < 2) { c1 = 88; c2 = 88; } // fewer than 2 leading letters: XX

  // Rearranged number = suffix * 10^6 + head, and 10^6 mod 97 = 27.
  const valid = !bad && n >= 15 && (rem * 27 + head) % 97 === 1;

  if (o + 11 > cap) {
    const bigger = Buffer.allocUnsafe(cap * 2 + 1024);
    out.copy(bigger, 0, 0, o);
    out = bigger;
    cap = bigger.length;
  }
  out[o] = c1;
  out[o + 1] = c2;
  out[o + 2] = 32;
  if (valid) {
    out[o + 3] = 86; out[o + 4] = 65; out[o + 5] = 76;
    out[o + 6] = 73; out[o + 7] = 68; out[o + 8] = 10;
    o += 9;
  } else {
    out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
    out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
    o += 11;
  }
}

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, out.subarray(0, o));
