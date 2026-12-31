import { VirtualMachine } from '../types/vm';

export const UBUNTU_FULL_ISO_NAME = 'ubuntu-24.04-live-server-arm64.iso';
export const UBUNTU_FULL_ISO_URL =
  'https://cdimage.ubuntu.com/releases/noble/release/';

export const INITIAL_VMS: VirtualMachine[] = [
  {
    id: 'vm-ubuntu-2404',
    name: 'Ubuntu',
    osLabel: 'Ubuntu 24.04 LTS Server (ARM64 · Resmi Tam ISO)',
    osFamily: 'linux',
    osPreset: 'ubuntu-24-04',
    isPreinstalled: true,
    arch: 'aarch64',
    machine: 'virt,highmem=on',
    cpuModel: 'cortex-a72',
    cpuCores: 4,
    ramMB: 4096,
    diskGB: 32,
    diskFile: 'ubuntu-24.04-server-arm64.qcow2',
    gpu: 'virtio-gpu-gl-pci',
    resolution: '1280x800',
    jitEngine: 'tcg-jit',
    jitCacheMB: 512,
    backgroundMode: 'audio-pip',
    networkEnabled: true,
    sshPortForward: 2222,
    bootOrder: 'iso-first',
    attachedISO: {
      fileName: UBUNTU_FULL_ISO_NAME,
      fileSizeBytes: 2791728742,
      isValidISO9660: true,
      isSupported: true,
      formatLabel: 'Hybrid Bootable ISO-9660 (GPT/MBR)',
      volumeId: 'Ubuntu-Server 24.04 LTS arm64',
      systemId: 'LINUX',
      publisherId: 'Canonical Ltd. (cdimage.ubuntu.com)',
      applicationId: 'Ubuntu Live Server ARM64 (Official)',
      blockSize: 2048,
      volumeSpaceBlocks: 1363148,
      computedSizeBytes: 2791728742,
      creationDate: 'Resmi Ubuntu Sürümü',
      hasElToritoBoot: true,
      hasHybridBoot: true,
      bootSystemId: 'EL TORITO SPECIFICATION',
      detectedArch: 'aarch64',
      attachedAt: 'IPA İçinde Gömülü',
      rawHeaderSignature: 'CD001+BOOT',
    },
    status: 'stopped',
    activeDisplay: 'graphical',
    uptimeSeconds: 0,
    cpuUsagePercent: 0,
    memoryUsedMB: 0,
    accentHex: '#E95420',
    notes:
      'GitHub Actions IPA derlemesinde resmi Ubuntu (cdimage.ubuntu.com/releases/noble/release/) üzerinden SHA256 doğrulamasıyla indirilip uygulamaya gömülen tam sürüm Ubuntu 24.04 LTS Server ARM64 ISO. Kullanıcı: ubuntu / Şifre: ubuntu.',
  },
];

export const WALLPAPER_URL = '/src/assets/images/ubuntu_desktop_wallpaper_1798641743886.jpg';
