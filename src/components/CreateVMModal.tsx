import { useState } from 'react';
import { X } from 'lucide-react';
import { GPUDevice, VirtualMachine, VMArchitecture, VMOSFamily } from '../types/vm';

interface CreateVMModalProps {
  onClose: () => void;
  onCreate: (vm: VirtualMachine) => void;
}

interface PresetSpec {
  defaultName: string;
  label: string;
  osFamily: VMOSFamily;
  arch: VMArchitecture;
  machine: string;
  cpuModel: string;
  gpu: GPUDevice;
  ramMB: number;
  cpuCores: number;
  diskGB: number;
  accent: string;
  notes: string;
}

const PRESET_SPECS: Record<VirtualMachine['osPreset'], PresetSpec> = {
  'macos-ppc': {
    defaultName: 'macOS PowerPC',
    label: 'Mac OS X Tiger/Leopard (PowerPC G4)',
    osFamily: 'macos',
    arch: 'ppc',
    machine: 'mac99,via=pmu',
    cpuModel: 'G4',
    gpu: 'std',
    ramMB: 1024,
    cpuCores: 1,
    diskGB: 20,
    accent: '#4F46E5',
    notes: 'Apple Mac99 (PowerPC G4) + SunGEM ağ + OpenBIOS. Mac OS X 10.4 / 10.5 veya Mac OS 9 ISO ile önyükleyin.',
  },
  'macos-x64': {
    defaultName: 'macOS x86_64',
    label: 'macOS Intel (x86_64 · AppleSMC + OVMF)',
    osFamily: 'macos',
    arch: 'x86_64',
    machine: 'q35',
    cpuModel: 'Haswell-v4',
    gpu: 'VGA',
    ramMB: 4096,
    cpuCores: 4,
    diskGB: 64,
    accent: '#3B82F6',
    notes: 'Q35 + isa-applesmc + ICH9 SATA + e1000-82545em. OpenCore / macOS Intel Recovery veya ISO ile başlatın.',
  },
  'windows-11-x64': {
    defaultName: 'Windows x64',
    label: 'Windows 10 / 11 (x86_64 · Hyper-V TCG)',
    osFamily: 'windows',
    arch: 'x86_64',
    machine: 'q35,vmport=off',
    cpuModel: 'max',
    gpu: 'VGA',
    ramMB: 4096,
    cpuCores: 4,
    diskGB: 64,
    accent: '#0284C7',
    notes: 'Windows 10/11 x64 için Hyper-V TCG bayrakları, OVMF UEFI ve e1000/VirtIO desteği.',
  },
  'windows-11-arm64': {
    defaultName: 'Windows ARM64',
    label: 'Windows 11 ARM64 (aarch64)',
    osFamily: 'windows',
    arch: 'aarch64',
    machine: 'virt,highmem=on',
    cpuModel: 'cortex-a72',
    gpu: 'ramfb',
    ramMB: 4096,
    cpuCores: 4,
    diskGB: 64,
    accent: '#0EA5E9',
    notes: 'ARM64 UEFI (QEMU_EFI.fd) + ramfb ekran ile Windows 11 ARM64 ISO/VHDX çalıştırır.',
  },
  'ubuntu-24-04': {
    defaultName: 'Ubuntu',
    label: 'Ubuntu 24.04 LTS Server (ARM64)',
    osFamily: 'linux',
    arch: 'aarch64',
    machine: 'virt,highmem=on',
    cpuModel: 'cortex-a72',
    gpu: 'virtio-gpu-gl-pci',
    ramMB: 4096,
    cpuCores: 4,
    diskGB: 32,
    accent: '#E95420',
    notes: 'Ubuntu 24.04 LTS Server ARM64 profili.',
  },
  'debian-12': {
    defaultName: 'Debian 12',
    label: 'Debian 12 Bookworm',
    osFamily: 'linux',
    arch: 'aarch64',
    machine: 'virt,highmem=on',
    cpuModel: 'cortex-a72',
    gpu: 'virtio-gpu-pci',
    ramMB: 2048,
    cpuCores: 2,
    diskGB: 24,
    accent: '#A81D33',
    notes: 'Debian 12 ARM64/x86_64 profili.',
  },
  'custom-iso': {
    defaultName: 'Özel VM',
    label: 'Özel ISO / Disk Kalıbı',
    osFamily: 'linux',
    arch: 'aarch64',
    machine: 'virt,highmem=on',
    cpuModel: 'cortex-a72',
    gpu: 'virtio-gpu-pci',
    ramMB: 2048,
    cpuCores: 2,
    diskGB: 20,
    accent: '#4B5563',
    notes: 'Kullanıcı tarafından oluşturulan özel QEMU profili.',
  },
};

export function CreateVMModal({ onClose, onCreate }: CreateVMModalProps) {
  const [osPreset, setOsPreset] = useState<VirtualMachine['osPreset']>('macos-ppc');
  const [name, setName] = useState(PRESET_SPECS['macos-ppc'].defaultName);
  const [arch, setArch] = useState<VMArchitecture>(PRESET_SPECS['macos-ppc'].arch);
  const [ramMB, setRamMB] = useState(PRESET_SPECS['macos-ppc'].ramMB);
  const [cpuCores, setCpuCores] = useState(PRESET_SPECS['macos-ppc'].cpuCores);

  const handlePresetChange = (nextPreset: VirtualMachine['osPreset']) => {
    const spec = PRESET_SPECS[nextPreset];
    setOsPreset(nextPreset);
    setName(spec.defaultName);
    setArch(spec.arch);
    setRamMB(spec.ramMB);
    setCpuCores(spec.cpuCores);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const spec = PRESET_SPECS[osPreset];
    const trimmed = name.trim() || spec.defaultName;

    const machineByArch: Record<VMArchitecture, string> = {
      aarch64: 'virt,highmem=on',
      x86_64: spec.osFamily === 'windows' ? 'q35,vmport=off' : 'q35',
      ppc: 'mac99,via=pmu',
      ppc64: 'mac99,via=pmu',
      riscv64: 'virt',
    };

    const cpuByArch: Record<VMArchitecture, string> = {
      aarch64: 'cortex-a72',
      x86_64: spec.osFamily === 'macos' ? 'Haswell-v4' : 'max',
      ppc: 'G4',
      ppc64: '970fx',
      riscv64: 'rv64',
    };

    const gpuByArch: Record<VMArchitecture, GPUDevice> = {
      aarch64: spec.osFamily === 'windows' ? 'ramfb' : 'virtio-gpu-gl-pci',
      x86_64: 'VGA',
      ppc: 'std',
      ppc64: 'std',
      riscv64: 'ramfb',
    };

    const newVM: VirtualMachine = {
      id: `vm-${Date.now()}`,
      name: trimmed,
      osLabel: `${spec.label}`,
      osFamily: spec.osFamily,
      osPreset,
      isPreinstalled: false,
      arch,
      machine: machineByArch[arch],
      cpuModel: cpuByArch[arch],
      cpuCores,
      ramMB,
      diskGB: spec.diskGB,
      diskFile: `${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.qcow2`,
      gpu: gpuByArch[arch],
      resolution: arch === 'ppc' || arch === 'ppc64' ? '1024x768' : '1280x800',
      jitEngine: 'tcg-jit',
      jitCacheMB: 512,
      backgroundMode: 'audio-pip',
      networkEnabled: true,
      sshPortForward: 2224 + Math.floor(Math.random() * 50),
      bootOrder: 'iso-first',
      attachedISO: null,
      status: 'stopped',
      activeDisplay: 'graphical',
      uptimeSeconds: 0,
      cpuUsagePercent: 0,
      memoryUsedMB: 0,
      accentHex: spec.accent,
      notes: spec.notes,
    };

    onCreate(newVM);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-vm-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#2C3340] bg-[#151820] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="create-vm-title" className="text-base font-semibold text-[#F1F4F9]">
            Yeni Sanal Makine Oluştur
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#8C95A6] hover:bg-[#222836] hover:text-white"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">İşletim Sistemi Şablonu</label>
            <select
              value={osPreset}
              onChange={(e) => handlePresetChange(e.target.value as VirtualMachine['osPreset'])}
              className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
            >
              <option value="macos-ppc">macOS PowerPC (Mac OS X Tiger/Leopard · PPC G4)</option>
              <option value="macos-x64">macOS Intel (x86_64 · AppleSMC + Q35)</option>
              <option value="windows-11-x64">Windows 10 / 11 (x86_64)</option>
              <option value="windows-11-arm64">Windows 11 ARM64 (aarch64)</option>
              <option value="ubuntu-24-04">Ubuntu 24.04 LTS Server (ARM64)</option>
              <option value="debian-12">Debian 12</option>
              <option value="custom-iso">Özel ISO / Disk Kalıbı</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Sanal Makine Adı</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Mimari</label>
              <select
                value={arch}
                onChange={(e) => setArch(e.target.value as VMArchitecture)}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-2.5 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value="ppc">PowerPC (ppc)</option>
                <option value="ppc64">PowerPC 64</option>
                <option value="x86_64">x86_64</option>
                <option value="aarch64">ARM64</option>
                <option value="riscv64">RISC-V 64</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">RAM</label>
              <select
                value={ramMB}
                onChange={(e) => setRamMB(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-2.5 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value={512}>512 MB</option>
                <option value={1024}>1 GB</option>
                <option value={2048}>2 GB</option>
                <option value={4096}>4 GB</option>
                <option value={6144}>6 GB</option>
                <option value={8192}>8 GB</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">vCPU</label>
              <select
                value={cpuCores}
                onChange={(e) => setCpuCores(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-2.5 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value={1}>1 çekirdek</option>
                <option value={2}>2 çekirdek</option>
                <option value={4}>4 çekirdek</option>
                <option value={6}>6 çekirdek</option>
              </select>
            </div>
          </div>

          <p className="text-xs text-[#8C95A6]">{PRESET_SPECS[osPreset].notes}</p>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#2C3340] px-4 py-2 text-xs font-medium text-[#D7DCE6] hover:bg-[#1E2430]"
            >
              İptal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#2F80ED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#256FD1]"
            >
              Oluştur
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
