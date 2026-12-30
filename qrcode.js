/* Minimal ISO/IEC 18004 QR Code SVG Generator (Byte mode, ECC-M, Versions 1-10) */
(function (global) {
  "use strict";

  // Total codewords, EC codewords per block, group1 blocks/data, group2 blocks/data
  const VERSION_SPEC_M = {
    1:  [26,  10, 1, 16, 0,  0],
    2:  [44,  16, 1, 28, 0,  0],
    3:  [70,  26, 1, 44, 0,  0],
    4:  [100, 18, 2, 32, 0,  0],
    5:  [134, 24, 2, 43, 0,  0],
    6:  [172, 16, 4, 27, 0,  0],
    7:  [196, 18, 4, 31, 0,  0],
    8:  [242, 22, 2, 38, 2, 39],
    9:  [292, 22, 3, 36, 2, 37],
    10: [346, 26, 4, 43, 1, 44]
  };

  const ALIGNMENT_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50]
  };

  // GF(256) log/exp tables with primitive polynomial 0x11D
  const GF_EXP = new Array(512);
  const GF_LOG = new Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Array(data.length + ecCount).fill(0);
    for (let i = 0; i < data.length; i++) res[i] = data[i];
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) {
        bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else {
        bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return bytes;
  }

  function selectVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      const spec = VERSION_SPEC_M[v];
      const dataCodewords = spec[2] * spec[3] + spec[4] * spec[5];
      const lenBits = v <= 9 ? 8 : 16;
      const neededBits = 4 + lenBits + byteLen * 8;
      if (neededBits <= dataCodewords * 8) return v;
    }
    throw new Error("QR payload too long (max ~213 bytes for version 10-M).");
  }

  function buildDataCodewords(bytes, version) {
    const spec = VERSION_SPEC_M[version];
    const totalData = spec[2] * spec[3] + spec[4] * spec[5];
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    };

    // Byte mode indicator (0100) + character count
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);

    // Terminator (up to 4 zero bits)
    const maxBits = totalData * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < termLen; i++) bits.push(0);

    // Pad to byte boundary
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      codewords.push(byte);
    }

    // Pad codewords alternating 0xEC, 0x11
    let padToggle = 0;
    while (codewords.length < totalData) {
      codewords.push(padToggle === 0 ? 0xec : 0x11);
      padToggle ^= 1;
    }

    return codewords;
  }

  function interleaveBlocks(dataCodewords, version) {
    const spec = VERSION_SPEC_M[version];
    const ecLen = spec[1];
    const g1Blocks = spec[2], g1Data = spec[3];
    const g2Blocks = spec[4], g2Data = spec[5];

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;

    for (let i = 0; i < g1Blocks; i++) {
      const blk = dataCodewords.slice(offset, offset + g1Data);
      offset += g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecLen));
    }
    for (let i = 0; i < g2Blocks; i++) {
      const blk = dataCodewords.slice(offset, offset + g2Data);
      offset += g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecLen));
    }

    const out = [];
    const maxDataLen = Math.max(g1Data, g2Data);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) out.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < ecLen; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        out.push(ecBlocks[b][i]);
      }
    }
    return out;
  }

  function bchFormatInfo(ecLevelBits, mask) {
    const data = (ecLevelBits << 3) | mask;
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function bchVersionInfo(version) {
    let rem = version << 12;
    for (let i = 17; i >= 12; i--) {
      if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    return (version << 12) | rem;
  }

  function makeMatrix(size) {
    return {
      size,
      mod: Array.from({ length: size }, () => new Array(size).fill(false)),
      res: Array.from({ length: size }, () => new Array(size).fill(false))
    };
  }

  function setModule(m, r, c, val, reserved) {
    m.mod[r][c] = Boolean(val);
    if (reserved) m.res[r][c] = true;
  }

  function placeFinder(m, r0, c0) {
    const n = m.size;
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        const isIn = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        setModule(m, rr, cc, isIn && (isBorder || isCenter), true);
      }
    }
  }

  function placeAlignment(m, r0, c0) {
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const dist = Math.max(Math.abs(r), Math.abs(c));
        setModule(m, r0 + r, c0 + c, dist !== 1, true);
      }
    }
  }

  function buildBaseMatrix(version) {
    const size = version * 4 + 17;
    const m = makeMatrix(size);

    placeFinder(m, 0, 0);
    placeFinder(m, 0, size - 7);
    placeFinder(m, size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setModule(m, 6, i, i % 2 === 0, true);
      setModule(m, i, 6, i % 2 === 0, true);
    }

    // Alignment patterns
    const pos = ALIGNMENT_POS[version];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const r = pos[i];
        const c = pos[j];
        if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) {
          continue;
        }
        placeAlignment(m, r, c);
      }
    }

    // Dark module
    setModule(m, 4 * version + 9, 8, true, true);

    // Reserve format info cells
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        m.res[8][i] = true;
        m.res[i][8] = true;
      }
    }
    for (let i = 0; i < 8; i++) {
      m.res[8][size - 1 - i] = true;
      if (i < 7) m.res[size - 1 - i][8] = true;
    }

    // Version info for >= 7
    if (version >= 7) {
      const bits = bchVersionInfo(version);
      for (let i = 0; i < 18; i++) {
        const bit = ((bits >>> i) & 1) === 1;
        const r = Math.floor(i / 3);
        const c = (i % 3) + size - 11;
        setModule(m, r, c, bit, true);
        setModule(m, c, r, bit, true);
      }
    }

    return m;
  }

  function placeDataBits(m, codewords) {
    const bits = [];
    for (const cw of codewords) {
      for (let i = 7; i >= 0; i--) bits.push((cw >>> i) & 1);
    }

    const size = m.size;
    let bitIdx = 0;
    let upward = true;

    for (let right = size - 1; right > 0; right -= 2) {
      if (right === 6) right--;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = right - dx;
          if (!m.res[r][c]) {
            m.mod[r][c] = bitIdx < bits.length ? bits[bitIdx] === 1 : false;
            bitIdx++;
          }
        }
      }
      upward = !upward;
    }
  }

  function maskCondition(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function applyFormatInfo(m, mask) {
    // EC level M = 00
    const bits = bchFormatInfo(0b00, mask);
    const size = m.size;
    for (let i = 0; i < 15; i++) {
      const bit = ((bits >>> i) & 1) === 1;
      // Vertical copy (top-left, then bottom-left)
      if (i < 6) m.mod[i][8] = bit;
      else if (i < 8) m.mod[i + 1][8] = bit;
      else m.mod[size - 15 + i][8] = bit;

      // Horizontal copy (top-right, then top-left)
      if (i < 8) m.mod[8][size - 1 - i] = bit;
      else if (i < 9) m.mod[8][15 - i] = bit;
      else m.mod[8][14 - i] = bit;
    }
  }

  function scoreMatrix(m) {
    const n = m.size;
    const mod = m.mod;
    let penalty = 0;

    // Rule 1: runs of 5+ in rows and cols
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (mod[r][c] === mod[r][c - 1]) run++;
        else {
          if (run >= 5) penalty += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) penalty += 3 + (run - 5);
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (mod[r][c] === mod[r - 1][c]) run++;
        else {
          if (run >= 5) penalty += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) penalty += 3 + (run - 5);
    }

    // Rule 2: 2x2 blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = mod[r][c];
        if (v === mod[r][c + 1] && v === mod[r + 1][c] && v === mod[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }

    // Rule 4: dark module ratio
    let dark = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (mod[r][c]) dark++;
    }
    const pct = (dark * 100) / (n * n);
    penalty += Math.floor(Math.abs(pct - 50) / 5) * 10;

    return penalty;
  }

  function generateQRMatrix(text) {
    const bytes = utf8Bytes(String(text));
    const version = selectVersion(bytes.length);
    const dataCw = buildDataCodewords(bytes, version);
    const finalCw = interleaveBlocks(dataCw, version);

    const base = buildBaseMatrix(version);
    placeDataBits(base, finalCw);

    let bestMask = 0;
    let bestScore = Infinity;
    let bestMod = null;

    for (let mask = 0; mask < 8; mask++) {
      const m = {
        size: base.size,
        res: base.res,
        mod: base.mod.map((row) => row.slice())
      };
      for (let r = 0; r < m.size; r++) {
        for (let c = 0; c < m.size; c++) {
          if (!m.res[r][c] && maskCondition(mask, r, c)) {
            m.mod[r][c] = !m.mod[r][c];
          }
        }
      }
      applyFormatInfo(m, mask);
      const s = scoreMatrix(m);
      if (s < bestScore) {
        bestScore = s;
        bestMask = mask;
        bestMod = m.mod;
      }
    }

    return { size: base.size, modules: bestMod, version, mask: bestMask };
  }

  function renderQRSVG(text, quietZone) {
    const qz = typeof quietZone === "number" ? quietZone : 3;
    const qr = generateQRMatrix(text);
    const dim = qr.size + qz * 2;
    let path = "";
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          path += `M${c + qz},${r + qz}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="UPI Payment QR Code"><rect width="${dim}" height="${dim}" fill="#ffffff"/><path d="${path}" fill="#000000"/></svg>`;
  }

  global.VishnuQR = { generateQRMatrix, renderQRSVG };
})(typeof window !== "undefined" ? window : globalThis);
