export type VMArchitecture = 'aarch64' | 'x86_64' | 'riscv64';

export type VMStatus = 'stopped' | 'booting' | 'running' | 'paused';

export type DisplayMode = 'console' | 'graphical';

export type GPUDevice = 'virtio-gpu-pci' | 'virtio-gpu-gl-pci' | 'ramfb' | 'VGA';

export type JITEngine = 'tcg-jit' | 'tci-safe';

export type BackgroundMode = 'audio-pip' | 'audio-only' | 'disabled';

export interface ISOMetadata {
  fileName: string;
  fileSizeBytes: number;
  isValidISO9660: boolean;
  isSupported: boolean;
  formatLabel: string;
  volumeId: string;
  systemId: string;
  publisherId: string;
  applicationId: string;
  blockSize: number;
  volumeSpaceBlocks: number;
  computedSizeBytes: number;
  creationDate: string;
  hasElToritoBoot: boolean;
  hasHybridBoot: boolean;
  bootSystemId: string;
  detectedArch: VMArchitecture | 'unknown';
  attachedAt: string;
  rawHeaderSignature: string;
}

export interface VirtualMachine {
  id: string;
  name: string;
  osLabel: string;
  osPreset: 'ubuntu-24-04' | 'debian-12' | 'alpine-3' | 'custom-iso';
  isPreinstalled?: boolean;
  arch: VMArchitecture;
  machine: string;
  cpuModel: string;
  cpuCores: number;
  ramMB: number;
  diskGB: number;
  diskFile: string;
  gpu: GPUDevice;
  resolution: string;
  jitEngine: JITEngine;
  jitCacheMB: number;
  backgroundMode: BackgroundMode;
  networkEnabled: boolean;
  sshPortForward: number;
  bootOrder: 'disk-first' | 'iso-first';
  attachedISO: ISOMetadata | null;
  status: VMStatus;
  activeDisplay: DisplayMode;
  uptimeSeconds: number;
  cpuUsagePercent: number;
  memoryUsedMB: number;
  accentHex: string;
  notes: string;
}

export interface TerminalLine {
  id: string;
  text: string;
  tone: 'default' | 'muted' | 'success' | 'warn' | 'error' | 'accent' | 'prompt';
}

export interface IOSProjectFile {
  path: string;
  language: 'yaml' | 'swift' | 'xml' | 'bash' | 'markdown' | 'plist';
  description: string;
  content: string;
}
