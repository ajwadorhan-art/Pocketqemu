import { useState } from 'react';
import { X } from 'lucide-react';
import { VirtualMachine, VMArchitecture } from '../types/vm';

interface CreateVMModalProps {
  onClose: () => void;
  onCreate: (vm: VirtualMachine) => void;
}

export function CreateVMModal({ onClose, onCreate }: CreateVMModalProps) {
  const [name, setName] = useState('');
  const [osPreset, setOsPreset] = useState<VirtualMachine['osPreset']>('custom-iso');
  const [arch, setArch] = useState<VMArchitecture>('aarch64');
  const [ramMB, setRamMB] = useState(2048);
  const [cpuCores, setCpuCores] = useState(2);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const presetMeta: Record<VirtualMachine['osPreset'], { label: string; accent: string }> = {
      'ubuntu-24-04': { label: 'Ubuntu 24.04.2 LTS Server', accent: '#E95420' },
      'debian-12': { label: 'Debian 12 Bookworm', accent: '#A81D33' },
      'alpine-3': { label: 'Alpine Linux 3.21', accent: '#2F80ED' },
      'custom-iso': { label: 'Özel ISO Sanal Makine', accent: '#4B5563' },
    };

    const machine = arch === 'x86_64' ? 'q35' : arch === 'aarch64' ? 'virt,highmem=on' : 'virt';
    const cpuModel = arch === 'x86_64' ? 'max' : arch === 'aarch64' ? 'cortex-a72' : 'rv64';

    const newVM: VirtualMachine = {
      id: `vm-${Date.now()}`,
      name: trimmed,
      osLabel: `${presetMeta[osPreset].label} (${arch.toUpperCase()})`,
      osPreset,
      isPreinstalled: false,
      arch,
      machine,
      cpuModel,
      cpuCores,
      ramMB,
      diskGB: 20,
      diskFile: `${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.qcow2`,
      gpu: arch === 'riscv64' ? 'ramfb' : 'virtio-gpu-pci',
      resolution: '1280x800',
      jitEngine: 'tcg-jit',
      jitCacheMB: 256,
      backgroundMode: 'audio-pip',
      networkEnabled: true,
      sshPortForward: 2224 + Math.floor(Math.random() * 50),
      bootOrder: 'iso-first',
      attachedISO: null,
      status: 'stopped',
      activeDisplay: 'console',
      uptimeSeconds: 0,
      cpuUsagePercent: 0,
      memoryUsedMB: 0,
      accentHex: presetMeta[osPreset].accent,
      notes: 'Kullanıcı tarafından oluşturulan QEMU profili.',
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
            <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Ad</label>
            <input
              type="text"
              required
              autoFocus
              placeholder="Örn. Debian Sunucu veya Windows x64"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Şablon</label>
              <select
                value={osPreset}
                onChange={(e) => setOsPreset(e.target.value as VirtualMachine['osPreset'])}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value="custom-iso">Özel ISO / Disk Kalıbı</option>
                <option value="ubuntu-24-04">Ubuntu 24.04.2 LTS Server</option>
                <option value="debian-12">Debian 12</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Mimari</label>
              <select
                value={arch}
                onChange={(e) => setArch(e.target.value as VMArchitecture)}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value="aarch64">ARM64</option>
                <option value="x86_64">x86_64</option>
                <option value="riscv64">RISC-V 64</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">RAM (MB)</label>
              <select
                value={ramMB}
                onChange={(e) => setRamMB(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value={512}>512 MB</option>
                <option value={1024}>1 GB</option>
                <option value={2048}>2 GB</option>
                <option value={4096}>4 GB</option>
                <option value={6144}>6 GB</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">vCPU</label>
              <select
                value={cpuCores}
                onChange={(e) => setCpuCores(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value={1}>1 çekirdek</option>
                <option value={2}>2 çekirdek</option>
                <option value={4}>4 çekirdek</option>
                <option value={6}>6 çekirdek</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3">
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
