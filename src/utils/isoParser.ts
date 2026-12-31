import { ISOMetadata, VMArchitecture } from '../types/vm';

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  const end = Math.min(bytes.length, start + length);
  for (let i = start; i < end; i += 1) {
    const code = bytes[i];
    if (code === 0) break;
    out += code >= 32 && code <= 126 ? String.fromCharCode(code) : ' ';
  }
  return out.trim();
}

function readUInt16LE(bytes: Uint8Array, offset: number): number {
  if (offset + 1 >= bytes.length) return 0;
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUInt32LE(bytes: Uint8Array, offset: number): number {
  if (offset + 3 >= bytes.length) return 0;
  return (
    bytes[offset] |
    (bytes[offset + 1] << 8) |
    (bytes[offset + 2] << 16) |
    ((bytes[offset + 3] << 24) >>> 0)
  ) >>> 0;
}

function formatISODate(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length < 12) return 'Bilinmiyor';
  const y = digits.slice(0, 4);
  const m = digits.slice(4, 6);
  const d = digits.slice(6, 8);
  const h = digits.slice(8, 10);
  const min = digits.slice(10, 12);
  if (y === '0000') return 'Belirtilmemiş';
  return `${d}.${m}.${y} ${h}:${min}`;
}

function inferArch(fileName: string, volumeId: string, systemId: string): VMArchitecture | 'unknown' {
  const combined = `${fileName} ${volumeId} ${systemId}`.toLowerCase();
  if (combined.includes('ppc64') || combined.includes('powerpc64')) return 'ppc64';
  if (
    combined.includes('ppc') ||
    combined.includes('powerpc') ||
    combined.includes('tiger') ||
    combined.includes('leopard') ||
    combined.includes('panther') ||
    combined.includes('mac os 9') ||
    combined.includes('os9') ||
    combined.includes('g4')
  ) {
    return 'ppc';
  }
  if (combined.includes('arm64') || combined.includes('aarch64') || combined.includes('arm')) return 'aarch64';
  if (combined.includes('riscv64') || combined.includes('riscv')) return 'riscv64';
  if (
    combined.includes('amd64') ||
    combined.includes('x86_64') ||
    combined.includes('x64') ||
    combined.includes('i386') ||
    combined.includes('win') ||
    combined.includes('macos') ||
    combined.includes('osx') ||
    combined.includes('sonoma') ||
    combined.includes('ventura') ||
    combined.includes('catalina')
  ) {
    return 'x86_64';
  }
  return 'unknown';
}

function detectContainerFormat(
  fileName: string,
  bytes: Uint8Array,
  isValidISO9660: boolean,
  hasUDF: boolean,
  hasHybridBoot: boolean
): { formatLabel: string; signature: string } {
  const lower = fileName.toLowerCase();

  // QCOW2 magic: 'Q', 'F', 'I', 0xfb
  if (bytes.length >= 4 && bytes[0] === 0x51 && bytes[1] === 0x46 && bytes[2] === 0x49 && bytes[3] === 0xfb) {
    return { formatLabel: 'QCOW2 Sanal Disk', signature: 'QFI:0xFB' };
  }
  // VHDX magic: "vhdxfile"
  if (readAscii(bytes, 0, 8) === 'vhdxfile') {
    return { formatLabel: 'VHDX Sanal Disk', signature: 'vhdxfile' };
  }
  // VMDK magic: "KDMV"
  if (readAscii(bytes, 0, 4) === 'KDMV') {
    return { formatLabel: 'VMDK Sanal Disk', signature: 'KDMV' };
  }
  // VDI VirtualBox signature at 0x40
  if (bytes.length > 0x44 && readUInt32LE(bytes, 0x40) === 0xbeda107f) {
    return { formatLabel: 'VDI VirtualBox Disk', signature: 'VDI:0xBEDA107F' };
  }
  if (isValidISO9660 && hasUDF && hasHybridBoot) {
    return { formatLabel: 'Hybrid ISO-9660 / UDF (GPT/MBR)', signature: 'CD001+UDF+BOOT' };
  }
  if (isValidISO9660 && hasHybridBoot) {
    return { formatLabel: 'Hybrid Bootable ISO-9660 (GPT/MBR)', signature: 'CD001+BOOT' };
  }
  if (isValidISO9660 && hasUDF) {
    return { formatLabel: 'ISO-9660 + UDF Kalıbı', signature: 'CD001+UDF' };
  }
  if (isValidISO9660) {
    return { formatLabel: 'ISO-9660 Kalıbı', signature: '1:CD001' };
  }
  if (hasUDF) {
    return { formatLabel: 'UDF ISO Kalıbı (Windows/Modern DVD)', signature: 'BEA01/NSR' };
  }
  if (hasHybridBoot) {
    return { formatLabel: 'Önyüklenebilir Hybrid Kalıp (GPT/MBR)', signature: 'EFI/0x55AA' };
  }
  if (lower.endsWith('.dmg')) return { formatLabel: 'Apple DMG Disk Kalıbı', signature: 'DMG' };
  if (lower.endsWith('.img') || lower.endsWith('.raw')) return { formatLabel: 'RAW / IMG Disk Kalıbı', signature: 'RAW/IMG' };
  if (lower.endsWith('.bin') || lower.endsWith('.cue') || lower.endsWith('.nrg') || lower.endsWith('.mdf')) {
    return { formatLabel: 'Optik Disk Kalıbı (BIN/CUE/NRG/MDF)', signature: 'OPTICAL' };
  }
  if (lower.endsWith('.vhd') || lower.endsWith('.vhdx') || lower.endsWith('.vdi') || lower.endsWith('.vmdk') || lower.endsWith('.qcow2')) {
    return { formatLabel: 'Sanal Disk Kalıbı', signature: 'DISK' };
  }
  return { formatLabel: 'Özel / Ham ISO Kalıbı', signature: 'CUSTOM' };
}

/**
 * Bütün ISO ve disk imajı türlerini kabul eder ve başlıklarını okur:
 * ISO-9660 (CD001), UDF (BEA01/NSR02/NSR03), Hybrid GPT/MBR, El Torito,
 * QCOW2, VDI, VMDK, VHDX, DMG, IMG, RAW, BIN, CUE, NRG, MDF.
 */
export async function parseISOFile(file: File): Promise<ISOMetadata> {
  const readLen = Math.min(file.size, 131072);
  const buffer = await file.slice(0, readLen).arrayBuffer();
  const bytes = new Uint8Array(buffer);

  const pvdOffset = 0x8000;
  const bootOffset = 0x8800;

  let isValidISO9660 = false;
  let hasUDF = false;
  let hasHybridBoot = false;
  let volumeId = '';
  let systemId = '';
  let publisherId = '';
  let applicationId = '';
  let blockSize = 2048;
  let volumeSpaceBlocks = 0;
  let creationDate = 'Bilinmiyor';
  let hasElToritoBoot = false;
  let bootSystemId = '';

  // Hybrid MBR (0x1FE == 0x55AA) or GPT ("EFI PART" at 0x200)
  if (bytes.length > 0x208) {
    const mbrSig = bytes[0x1fe] === 0x55 && bytes[0x1ff] === 0xaa;
    const gptSig = readAscii(bytes, 0x200, 8) === 'EFI PART';
    if (mbrSig || gptSig) hasHybridBoot = true;
  }

  // Scan volume descriptors from sector 16 (0x8000) to sector 32 (0x10000)
  for (let offset = pvdOffset; offset + 850 <= bytes.length && offset < 0x10000; offset += 0x800) {
    const typeCode = bytes[offset];
    const sig = readAscii(bytes, offset + 1, 5);

    if (sig === 'BEA01' || sig === 'NSR02' || sig === 'NSR03' || sig === 'TEA01') {
      hasUDF = true;
    }

    if (typeCode === 1 && sig === 'CD001' && !isValidISO9660) {
      isValidISO9660 = true;
      systemId = readAscii(bytes, offset + 8, 32);
      volumeId = readAscii(bytes, offset + 40, 32);
      volumeSpaceBlocks = readUInt32LE(bytes, offset + 80);
      blockSize = readUInt16LE(bytes, offset + 128) || 2048;
      publisherId = readAscii(bytes, offset + 318, 128);
      applicationId = readAscii(bytes, offset + 574, 128);
      creationDate = formatISODate(readAscii(bytes, offset + 813, 17));
    }

    if (typeCode === 0 && sig === 'CD001') {
      const bSys = readAscii(bytes, offset + 7, 32);
      if (bSys.toUpperCase().includes('EL TORITO')) {
        hasElToritoBoot = true;
        bootSystemId = bSys;
      }
    }
  }

  // Fallback El Torito check at fixed sector 17 if loop stopped early
  if (!hasElToritoBoot && bytes.length > bootOffset + 40) {
    const bootType = bytes[bootOffset];
    const bootSig = readAscii(bytes, bootOffset + 1, 5);
    if (bootType === 0 && bootSig === 'CD001') {
      const bSys = readAscii(bytes, bootOffset + 7, 32);
      if (bSys.toUpperCase().includes('EL TORITO')) {
        hasElToritoBoot = true;
        bootSystemId = bSys;
      }
    }
  }

  const { formatLabel, signature } = detectContainerFormat(
    file.name,
    bytes,
    isValidISO9660,
    hasUDF,
    hasHybridBoot
  );

  const detectedArch = inferArch(file.name, volumeId, systemId);
  const computedSizeBytes = volumeSpaceBlocks > 0 ? volumeSpaceBlocks * blockSize : file.size;

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    isValidISO9660,
    isSupported: true,
    formatLabel,
    volumeId: volumeId || file.name.replace(/\.[^.]+$/, '').toUpperCase().slice(0, 28),
    systemId: systemId || formatLabel,
    publisherId: publisherId || 'Belirtilmemiş',
    applicationId: applicationId || formatLabel,
    blockSize,
    volumeSpaceBlocks,
    computedSizeBytes,
    creationDate,
    hasElToritoBoot,
    hasHybridBoot,
    bootSystemId: bootSystemId || (hasHybridBoot ? 'Hybrid GPT/MBR' : 'Doğrudan / EFI'),
    detectedArch,
    attachedAt: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
    rawHeaderSignature: signature,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx >= 2 ? 2 : 0)} ${units[idx]}`;
}
