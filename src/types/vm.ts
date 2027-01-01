export type VMArchitecture = 'aarch64' | 'x86_64' | 'ppc' | 'ppc64' | 'riscv64';

export type VMOSFamily = 'linux' | 'windows' | 'macos';

export type VMStatus = 'stopped' | 'booting' | 'running' | 'paused';

export type DisplayMode = 'console' | 'graphical';

export type GPUDevice = 'virtio-gpu-pci' | 'virtio-gpu-gl-pci' | 'ramfb' | 'VGA' | 'std';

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
  osFamily: VMOSFamily;
  osPreset:
    | 'ubuntu-24-04'
    | 'debian-12'
    | 'windows-11-x64'
    | 'windows-11-arm64'
    | 'macos-ppc'
    | 'macos-x64'
    | 'custom-iso';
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
  jitCacheMB: number;
  jitEngine: JITEngine;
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
  language: 'yaml' | 'swift' | 'xml' | 'bash' | 'markdown' | 'plist' | 'json';
  description: string;
  content: string;
}
