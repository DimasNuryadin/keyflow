/**
 * Zero-dependency SoundFont 2 (`.sf2`) RIFF binary parser.
 * Implements the SoundFont 2.01 / 2.04 specification (`RIFF`/`sfbk`, `INFO`, `sdta`, `pdta`)
 * with full global-zone inheritance, key/velocity ranges, loop points, tuning offsets,
 * ADSR volume envelope timecents, and mono/stereo sample headers.
 */

export interface Sf2PresetInfo {
  index: number;
  name: string;
  bank: number;
  program: number;
}

export interface Sf2Zone {
  sampleId: number;
  loKey: number;
  hiKey: number;
  loVel: number;
  hiVel: number;
  start: number;
  end: number;
  loopStart: number;
  loopEnd: number;
  sampleRate: number;
  rootKey: number;
  pitchCorrectionCents: number;
  coarseTune: number;
  fineTune: number;
  sampleMode: number; // 0 = no loop, 1 = continuous, 3 = loop while held
  sampleType: number; // 1 = mono, 2 = right, 4 = left
  attackSec: number;
  decaySec: number;
  sustainLevel: number; // 0..1
  releaseSec: number;
  pan: number; // -1..1
}

export interface ParsedSf2Preset extends Sf2PresetInfo {
  zones: Sf2Zone[];
}

export interface ParsedSoundFont {
  name: string;
  fileName: string;
  samples: Int16Array;
  presets: ParsedSf2Preset[];
  defaultPresetIndex: number;
}

interface RawChunk {
  id: string;
  offset: number;
  size: number;
}

interface SampleHeader {
  name: string;
  start: number;
  end: number;
  loopStart: number;
  loopEnd: number;
  sampleRate: number;
  originalPitch: number;
  pitchCorrection: number;
  sampleLink: number;
  sampleType: number;
}

interface GenState {
  startAddrsOffset: number;
  endAddrsOffset: number;
  startloopAddrsOffset: number;
  endloopAddrsOffset: number;
  startAddrsCoarseOffset: number;
  endAddrsCoarseOffset: number;
  startloopAddrsCoarseOffset: number;
  endloopAddrsCoarseOffset: number;
  loKey: number;
  hiKey: number;
  loVel: number;
  hiVel: number;
  pan: number; // -500..500 (0.1% increments)
  attackTc: number;
  decayTc: number;
  sustainCb: number; // centibels attenuation (0..1440)
  releaseTc: number;
  instrumentId: number | null;
  sampleId: number | null;
  coarseTune: number;
  fineTune: number;
  sampleMode: number;
  overridingRootKey: number | null;
}

function defaultGenState(): GenState {
  return {
    startAddrsOffset: 0,
    endAddrsOffset: 0,
    startloopAddrsOffset: 0,
    endloopAddrsOffset: 0,
    startAddrsCoarseOffset: 0,
    endAddrsCoarseOffset: 0,
    startloopAddrsCoarseOffset: 0,
    endloopAddrsCoarseOffset: 0,
    loKey: 0,
    hiKey: 127,
    loVel: 0,
    hiVel: 127,
    pan: 0,
    attackTc: -12000,
    decayTc: -12000,
    sustainCb: 0,
    releaseTc: -12000,
    instrumentId: null,
    sampleId: null,
    coarseTune: 0,
    fineTune: 0,
    sampleMode: 0,
    overridingRootKey: null,
  };
}

function timecentsToSeconds(tc: number): number {
  if (tc <= -12000) return 0.001;
  return Math.max(0.001, Math.min(20, Math.pow(2, tc / 1200)));
}

function readFourCC(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

function readAsciiString(bytes: Uint8Array, offset: number, maxLen: number): string {
  let end = offset;
  const limit = Math.min(bytes.length, offset + maxLen);
  while (end < limit && bytes[end] !== 0) {
    end += 1;
  }
  let out = '';
  for (let i = offset; i < end; i += 1) {
    const ch = bytes[i]!;
    if (ch >= 32 && ch <= 126) out += String.fromCharCode(ch);
  }
  return out.trim();
}

function iterSubchunks(view: DataView, start: number, end: number): RawChunk[] {
  const chunks: RawChunk[] = [];
  let pos = start;
  while (pos + 8 <= end) {
    const id = readFourCC(view, pos);
    const size = view.getUint32(pos + 4, true);
    const dataOffset = pos + 8;
    const nextPos = dataOffset + size + (size % 2);
    if (dataOffset > end) break;
    chunks.push({ id, offset: dataOffset, size: Math.min(size, end - dataOffset) });
    if (nextPos <= pos) break;
    pos = nextPos;
  }
  return chunks;
}

function applyGenerator(
  state: GenState,
  oper: number,
  amountSigned: number,
  amountUnsigned: number,
): void {
  switch (oper) {
    case 0:
      state.startAddrsOffset = amountSigned;
      break;
    case 1:
      state.endAddrsOffset = amountSigned;
      break;
    case 2:
      state.startloopAddrsOffset = amountSigned;
      break;
    case 3:
      state.endloopAddrsOffset = amountSigned;
      break;
    case 4:
      state.startAddrsCoarseOffset = amountSigned;
      break;
    case 12:
      state.endAddrsCoarseOffset = amountSigned;
      break;
    case 17:
      state.pan = Math.max(-500, Math.min(500, amountSigned));
      break;
    case 34:
      state.attackTc = amountSigned;
      break;
    case 36:
      state.decayTc = amountSigned;
      break;
    case 37:
      state.sustainCb = Math.max(0, Math.min(1440, amountSigned));
      break;
    case 38:
      state.releaseTc = amountSigned;
      break;
    case 41:
      state.instrumentId = amountUnsigned;
      break;
    case 43:
      state.loKey = amountUnsigned & 0xff;
      state.hiKey = (amountUnsigned >> 8) & 0xff;
      break;
    case 44:
      state.loVel = amountUnsigned & 0xff;
      state.hiVel = (amountUnsigned >> 8) & 0xff;
      break;
    case 45:
      state.startloopAddrsCoarseOffset = amountSigned;
      break;
    case 50:
      state.endloopAddrsCoarseOffset = amountSigned;
      break;
    case 51:
      state.coarseTune = amountSigned;
      break;
    case 52:
      state.fineTune = amountSigned;
      break;
    case 53:
      state.sampleId = amountUnsigned;
      break;
    case 54:
      state.sampleMode = amountUnsigned & 0x03;
      break;
    case 58:
      if (amountSigned >= 0 && amountSigned <= 127) {
        state.overridingRootKey = amountSigned;
      }
      break;
    default:
      break;
  }
}

function readGenerators(
  view: DataView,
  genChunk: RawChunk,
  startIdx: number,
  endIdx: number,
  base: GenState,
): GenState {
  const next: GenState = { ...base };
  const maxCount = Math.floor(genChunk.size / 4);
  const hi = Math.min(endIdx, maxCount);
  for (let i = startIdx; i < hi; i += 1) {
    const off = genChunk.offset + i * 4;
    const oper = view.getUint16(off, true);
    const amountSigned = view.getInt16(off + 2, true);
    const amountUnsigned = view.getUint16(off + 2, true);
    applyGenerator(next, oper, amountSigned, amountUnsigned);
  }
  return next;
}

function pickDefaultPreset(presets: ParsedSf2Preset[]): number {
  const bank0Prog0 = presets.findIndex((p) => p.bank === 0 && p.program === 0);
  if (bank0Prog0 >= 0) return bank0Prog0;

  const namedPiano = presets.findIndex((p) =>
    /piano|grand|steinway|yamaha|boesendorfer|kawai/i.test(p.name),
  );
  if (namedPiano >= 0) return namedPiano;

  return 0;
}

/**
 * Parses an `.sf2` ArrayBuffer into sample PCM data and articulation zones.
 */
export function parseSoundFont2(
  arrayBuffer: ArrayBuffer,
  fileName: string,
): ParsedSoundFont {
  if (arrayBuffer.byteLength < 12) {
    throw new Error('File is too small to be a valid SoundFont (.sf2).');
  }

  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);

  const riff = readFourCC(view, 0);
  const formType = readFourCC(view, 8);
  if (riff !== 'RIFF' || formType !== 'sfbk') {
    throw new Error('Invalid SoundFont header. Expected RIFF/sfbk (.sf2) format.');
  }

  const topChunks = iterSubchunks(view, 12, arrayBuffer.byteLength);
  let soundFontName = fileName.replace(/\.sf2$/i, '');
  let smplChunk: RawChunk | null = null;
  const pdtaMap = new Map<string, RawChunk>();

  for (const chunk of topChunks) {
    if (chunk.id !== 'LIST' || chunk.size < 4) continue;
    const listType = readFourCC(view, chunk.offset);
    const subchunks = iterSubchunks(view, chunk.offset + 4, chunk.offset + chunk.size);

    if (listType === 'INFO') {
      const inam = subchunks.find((c) => c.id === 'INAM');
      if (inam) {
        const parsedName = readAsciiString(bytes, inam.offset, inam.size);
        if (parsedName) soundFontName = parsedName;
      }
    } else if (listType === 'sdta') {
      const smpl = subchunks.find((c) => c.id === 'smpl');
      if (smpl) smplChunk = smpl;
    } else if (listType === 'pdta') {
      for (const sub of subchunks) {
        pdtaMap.set(sub.id, sub);
      }
    }
  }

  if (!smplChunk || smplChunk.size < 2) {
    throw new Error('SoundFont is missing sample audio data (sdta/smpl).');
  }

  const phdr = pdtaMap.get('phdr');
  const pbag = pdtaMap.get('pbag');
  const pgen = pdtaMap.get('pgen');
  const inst = pdtaMap.get('inst');
  const ibag = pdtaMap.get('ibag');
  const igen = pdtaMap.get('igen');
  const shdr = pdtaMap.get('shdr');

  if (!phdr || !pbag || !pgen || !inst || !ibag || !igen || !shdr) {
    throw new Error('SoundFont is missing required articulation chunks (pdta).');
  }

  // Copy 16-bit PCM sample slice safely (avoids byte-alignment errors inside ArrayBuffer)
  const sampleCount = Math.floor(smplChunk.size / 2);
  const samples = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    samples[i] = view.getInt16(smplChunk.offset + i * 2, true);
  }

  // Parse sample headers (`shdr`, 46 bytes each; last record is EOS)
  const shdrCount = Math.max(0, Math.floor(shdr.size / 46) - 1);
  const sampleHeaders: SampleHeader[] = [];
  for (let i = 0; i < shdrCount; i += 1) {
    const off = shdr.offset + i * 46;
    sampleHeaders.push({
      name: readAsciiString(bytes, off, 20),
      start: view.getUint32(off + 20, true),
      end: view.getUint32(off + 24, true),
      loopStart: view.getUint32(off + 28, true),
      loopEnd: view.getUint32(off + 32, true),
      sampleRate: view.getUint32(off + 36, true) || 44100,
      originalPitch: view.getUint8(off + 40),
      pitchCorrection: view.getInt8(off + 41),
      sampleLink: view.getUint16(off + 42, true),
      sampleType: view.getUint16(off + 44, true),
    });
  }

  // Helper to read bag table (`wGenNdx`, 4 bytes each)
  const bagGenStart = (bagChunk: RawChunk, bagIdx: number): number => {
    const off = bagChunk.offset + bagIdx * 4;
    if (off + 2 > bagChunk.offset + bagChunk.size) return 0;
    return view.getUint16(off, true);
  };

  // Parse instruments (`inst`, 22 bytes each; last record is EOI)
  const instCount = Math.max(0, Math.floor(inst.size / 22) - 1);
  const instrumentZones: Sf2Zone[][] = [];

  for (let i = 0; i < instCount; i += 1) {
    const off = inst.offset + i * 22;
    const bagStart = view.getUint16(off + 20, true);
    const bagEnd = view.getUint16(off + 22 + 20, true);
    const zones: Sf2Zone[] = [];

    let globalState = defaultGenState();
    for (let b = bagStart; b < bagEnd; b += 1) {
      const gStart = bagGenStart(ibag, b);
      const gEnd = bagGenStart(ibag, b + 1);
      const state = readGenerators(view, igen, gStart, gEnd, globalState);

      // First zone without a `sampleID` acts as the instrument's global zone
      if (state.sampleId === null) {
        if (b === bagStart) {
          globalState = state;
        }
        continue;
      }

      const header = sampleHeaders[state.sampleId];
      if (!header) continue;
      // Ignore ROM-only samples (0x8000 flag)
      if ((header.sampleType & 0x8000) !== 0) continue;

      const start = Math.max(
        0,
        header.start + state.startAddrsOffset + state.startAddrsCoarseOffset * 32768,
      );
      const end = Math.min(
        sampleCount,
        header.end + state.endAddrsOffset + state.endAddrsCoarseOffset * 32768,
      );
      if (end <= start + 8) continue;

      const loopStart = Math.max(
        start,
        header.loopStart +
          state.startloopAddrsOffset +
          state.startloopAddrsCoarseOffset * 32768,
      );
      const loopEnd = Math.min(
        end,
        header.loopEnd +
          state.endloopAddrsOffset +
          state.endloopAddrsCoarseOffset * 32768,
      );

      const rootKey =
        state.overridingRootKey ??
        (header.originalPitch <= 127 ? header.originalPitch : 60);

      // Convert SF2 centibels attenuation to linear gain (0 dB = 1.0, 96 dB = ~0)
      const sustainLevel =
        state.sustainCb >= 960
          ? 0.001
          : Math.max(0.001, Math.pow(10, -state.sustainCb / 200));

      let pan = state.pan / 500;
      if (pan === 0) {
        if (header.sampleType === 4)
          pan = -0.85; // left channel
        else if (header.sampleType === 2) pan = 0.85; // right channel
      }

      zones.push({
        sampleId: state.sampleId,
        loKey: Math.min(state.loKey, state.hiKey),
        hiKey: Math.max(state.loKey, state.hiKey),
        loVel: Math.min(state.loVel, state.hiVel),
        hiVel: Math.max(state.loVel, state.hiVel),
        start,
        end,
        loopStart,
        loopEnd,
        sampleRate: header.sampleRate,
        rootKey,
        pitchCorrectionCents: header.pitchCorrection,
        coarseTune: state.coarseTune,
        fineTune: state.fineTune,
        sampleMode: state.sampleMode,
        sampleType: header.sampleType,
        attackSec: timecentsToSeconds(state.attackTc),
        decaySec: Math.max(0.05, timecentsToSeconds(state.decayTc)),
        sustainLevel,
        releaseSec: Math.max(0.08, Math.min(5, timecentsToSeconds(state.releaseTc))),
        pan,
      });
    }

    instrumentZones.push(zones);
  }

  // Parse presets (`phdr`, 38 bytes each; last record is EOP)
  const phdrCount = Math.max(0, Math.floor(phdr.size / 38) - 1);
  const presets: ParsedSf2Preset[] = [];

  for (let i = 0; i < phdrCount; i += 1) {
    const off = phdr.offset + i * 38;
    const name = readAsciiString(bytes, off, 20) || `Preset ${i + 1}`;
    const program = view.getUint16(off + 20, true);
    const bank = view.getUint16(off + 22, true);
    const bagStart = view.getUint16(off + 24, true);
    const bagEnd = view.getUint16(off + 38 + 24, true);

    const combinedZones: Sf2Zone[] = [];
    let globalPresetState = defaultGenState();

    for (let b = bagStart; b < bagEnd; b += 1) {
      const gStart = bagGenStart(pbag, b);
      const gEnd = bagGenStart(pbag, b + 1);
      const pState = readGenerators(view, pgen, gStart, gEnd, globalPresetState);

      if (pState.instrumentId === null) {
        if (b === bagStart) {
          globalPresetState = pState;
        }
        continue;
      }

      const instZ = instrumentZones[pState.instrumentId];
      if (!instZ) continue;

      for (const z of instZ) {
        const loKey = Math.max(z.loKey, pState.loKey);
        const hiKey = Math.min(z.hiKey, pState.hiKey);
        const loVel = Math.max(z.loVel, pState.loVel);
        const hiVel = Math.min(z.hiVel, pState.hiVel);
        if (loKey > hiKey || loVel > hiVel) continue;

        combinedZones.push({
          ...z,
          loKey,
          hiKey,
          loVel,
          hiVel,
          coarseTune: z.coarseTune + pState.coarseTune,
          fineTune: z.fineTune + pState.fineTune,
          pan: Math.max(-1, Math.min(1, z.pan + pState.pan / 500)),
        });
      }
    }

    if (combinedZones.length > 0) {
      presets.push({
        index: presets.length,
        name,
        bank,
        program,
        zones: combinedZones,
      });
    }
  }

  if (presets.length === 0) {
    throw new Error('No playable presets found in this SoundFont (.sf2).');
  }

  return {
    name: soundFontName,
    fileName,
    samples,
    presets,
    defaultPresetIndex: pickDefaultPreset(presets),
  };
}
