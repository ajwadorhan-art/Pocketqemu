import { useRef, useState } from 'react';
import { X, Apple, LayoutGrid, Terminal, Disc, ChevronRight, ChevronLeft, Upload } from 'lucide-react';
import { GPUDevice, ISOMetadata, VirtualMachine, VMArchitecture, VMOSFamily } from '../types/vm';
import { formatBytes, parseISOFile } from '../utils/isoParser';

interface CreateVMModalProps {
  onClose: () => void;
  onCreate: (vm: VirtualMachine) => void;
}

type WizardCategory = 'macos' | 'windows' | 'linux' | 'other';

interface CategoryCardSpec {
  id: WizardCategory;
  title: string;
  subtitle: string;
  osFamily: VMOSFamily;
  defaultName: string;
  defaultArch: VMArchitecture;
  defaultRamMB: number;
  defaultCores: number;
  defaultDiskGB: number;
  accentHex: string;
  notes: string;
}

const CATEGORIES: CategoryCardSpec[] = [
  {
    id: 'macos',
    title: 'macOS',
    subtitle: 'Mac OS X PowerPC (G4) veya macOS Intel (x86_64)',
    osFamily: 'macos',
    defaultName: 'macOS PowerPC',
    defaultArch: 'ppc',
    defaultRamMB: 1024,
    defaultCores: 1,
    defaultDiskGB: 20,
    accentHex: '#4F46E5',
    notes: 'Apple Mac99 (PowerPC G4) veya Q35 + AppleSMC (Intel x86_64) profili.',
  },
  {
    id: 'windows',
    title: 'Windows',
    subtitle: 'Windows 10 / 11 (x86_64 veya ARM64)',
    osFamily: 'windows',
    defaultName: 'Windows x64',
    defaultArch: 'x86_64',
    defaultRamMB: 2048,
    defaultCores: 4,
    defaultDiskGB: 64,
    accentHex: '#0284C7',
    notes: 'Hyper-V TCG bayrakları ve OVMF / QEMU_EFI önyükleme desteği.',
  },
  {
    id: 'linux',
    title: 'Linux',
    subtitle: 'Ubuntu, Debian ve Linux ARM64 / x86_64',
    osFamily: 'linux',
    defaultName: 'Ubuntu',
    defaultArch: 'aarch64',
    defaultRamMB: 2048,
    defaultCores: 4,
    defaultDiskGB: 32,
    accentHex: '#E95420',
    notes: 'VirtIO disk, ağ ve grafik ekranlı Linux sanal makinesi.',
  },
  {
    id: 'other',
    title: 'Diğer',
    subtitle: 'Herhangi bir ISO, DMG, IMG veya QCOW2 kalıbı',
    osFamily: 'linux',
    defaultName: 'Özel VM',
    defaultArch: 'aarch64',
    defaultRamMB: 2048,
    defaultCores: 2,
    defaultDiskGB: 24,
    accentHex: '#059669',
    notes: 'Kullanıcı tarafından eklenen özel işletim sistemi kalıbı.',
  },
];

function CategoryIcon({ id }: { id: WizardCategory }) {
  if (id === 'macos') return <Apple className="h-5 w-5 text-white" />;
  if (id === 'windows') return <LayoutGrid className="h-5 w-5 text-white" />;
  if (id === 'linux') return <Terminal className="h-5 w-5 text-white" />;
  return <Disc className="h-5 w-5 text-white" />;
}

export function CreateVMModal({ onClose, onCreate }: CreateVMModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [category, setCategory] = useState<CategoryCardSpec>(CATEGORIES[2]);
  const [name, setName] = useState(CATEGORIES[2].defaultName);
  const [arch, setArch] = useState<VMArchitecture>(CATEGORIES[2].defaultArch);
  const [ramMB, setRamMB] = useState(CATEGORIES[2].defaultRamMB);
  const [cpuCores, setCpuCores] = useState(CATEGORIES[2].defaultCores);
  const [diskGB, setDiskGB] = useState(CATEGORIES[2].defaultDiskGB);
  const [pickedISO, setPickedISO] = useState<ISOMetadata | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const selectCategory = (cat: CategoryCardSpec) => {
    setCategory(cat);
    setName(cat.defaultName);
    setArch(cat.defaultArch);
    setRamMB(cat.defaultRamMB);
    setCpuCores(cat.defaultCores);
    setDiskGB(cat.defaultDiskGB);
    setStep(2);
  };

  const handleISOSelect = async (file: File) => {
    try {
      const meta = await parseISOFile(file);
      setPickedISO(meta);
      const lower = file.name.toLowerCase();
      if (lower.includes('ppc') || lower.includes('tiger') || lower.includes('leopard') || lower.includes('os9')) {
        setArch('ppc');
        setRamMB(1024);
      } else if (lower.includes('x86_64') || lower.includes('amd64') || lower.includes('x64') || lower.includes('win10') || lower.includes('win11')) {
        setArch('x86_64');
      } else if (lower.includes('arm64') || lower.includes('aarch64')) {
        setArch('aarch64');
      }
      if (name === category.defaultName) {
        const clean = file.name.replace(/\.[^.]+$/, '').slice(0, 26);
        if (clean) setName(clean);
      }
    } catch {
      // ignore invalid file read
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim() || category.defaultName;

    const machineByArch: Record<VMArchitecture, string> = {
      aarch64: 'virt,highmem=on',
      x86_64: category.osFamily === 'windows' ? 'q35,vmport=off' : 'q35',
      ppc: 'mac99,via=pmu',
      ppc64: 'mac99,via=pmu',
      riscv64: 'virt',
    };

    const cpuByArch: Record<VMArchitecture, string> = {
      aarch64: 'cortex-a72',
      x86_64: category.osFamily === 'macos' ? 'Haswell-v4' : 'max',
      ppc: 'G4',
      ppc64: '970fx',
      riscv64: 'rv64',
    };

    const gpuByArch: Record<VMArchitecture, GPUDevice> = {
      aarch64: category.osFamily === 'windows' ? 'ramfb' : 'virtio-gpu-pci',
      x86_64: 'VGA',
      ppc: 'std',
      ppc64: 'std',
      riscv64: 'ramfb',
    };

    const presetMap: Record<WizardCategory, VirtualMachine['osPreset']> = {
      macos: arch === 'x86_64' ? 'macos-x64' : 'macos-ppc',
      windows: arch === 'aarch64' ? 'windows-11-arm64' : 'windows-11-x64',
      linux: 'ubuntu-24-04',
      other: 'custom-iso',
    };

    const labelMap: Record<WizardCategory, string> = {
      macos: arch === 'x86_64' ? 'macOS Intel (x86_64 · AppleSMC)' : 'Mac OS X (PowerPC G4 · mac99)',
      windows: arch === 'aarch64' ? 'Windows 11 ARM64 (aarch64)' : 'Windows 10/11 (x86_64)',
      linux: `Linux (${arch})`,
      other: `Özel (${arch})`,
    };

    const newVM: VirtualMachine = {
      id: `vm-${Date.now()}`,
      name: trimmed,
      osLabel: labelMap[category.id],
      osFamily: category.osFamily,
      osPreset: presetMap[category.id],
      isPreinstalled: false,
      arch,
      machine: machineByArch[arch],
      cpuModel: cpuByArch[arch],
      cpuCores,
      ramMB,
      diskGB,
      diskFile: `${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'disk'}.qcow2`,
      gpu: gpuByArch[arch],
      resolution: arch === 'ppc' || arch === 'ppc64' ? '1024x768' : '1280x800',
      jitEngine: 'tcg-jit',
      jitCacheMB: 128,
      backgroundMode: 'audio-pip',
      networkEnabled: true,
      sshPortForward: 2224 + Math.floor(Math.random() * 50),
      bootOrder: pickedISO ? 'iso-first' : 'disk-first',
      attachedISO: pickedISO,
      status: 'stopped',
      activeDisplay: 'graphical',
      uptimeSeconds: 0,
      cpuUsagePercent: 0,
      memoryUsedMB: 0,
      accentHex: category.accentHex,
      notes: category.notes,
    };

    onCreate(newVM);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="utm-wizard-title"
    >
      <input
        ref={fileRef}
        type="file"
        accept=".iso,.ISO,.img,.IMG,.dmg,.DMG,.bin,.BIN,.cue,.CUE,.nrg,.NRG,.mdf,.MDF,.qcow2,.QCOW2,.vdi,.VDI,.vmdk,.VMDK,.vhd,.VHD,.vhdx,.VHDX,.raw,.RAW,*/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleISOSelect(f);
        }}
      />

      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#2A303D] bg-[#161922] shadow-2xl">
        {/* UTM Wizard Header */}
        <div className="flex items-center justify-between border-b border-[#242A36] bg-[#1A1E28] px-5 py-3.5">
          <div className="flex items-center gap-2">
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#60A5FA] hover:bg-[#232A38]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Geri
              </button>
            )}
            <h2 id="utm-wizard-title" className="text-sm font-semibold text-[#F3F5F9]">
              {step === 1 ? 'Başlat — İşletim Sistemi Seçin' : `${category.title} Yapılandırması`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8A93A5] hover:bg-[#252B39] hover:text-white"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {step === 1 ? (
          <div className="p-5">
            <p className="mb-4 text-xs text-[#8A93A5]">
              Öykünmek istediğiniz işletim sistemini seçin. Dahili ISO yoktur — sonraki adımda kendi ISO/DMG/IMG kalıbınızı bağlayabilirsiniz.
            </p>
            <div className="divide-y divide-[#232936] overflow-hidden rounded-xl border border-[#252B38] bg-[#12151C]">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => selectCategory(cat)}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-[#1B202C]"
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: cat.accentHex }}
                  >
                    <CategoryIcon id={cat.id} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#F3F5F9]">{cat.title}</div>
                    <div className="truncate text-xs text-[#8A93A5]">{cat.subtitle}</div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#667085]" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            {/* Inline UTM Boot ISO Selector */}
            <div className="rounded-xl border border-[#252B38] bg-[#12151C] p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#A4ADBE]">Önyükleme ISO / Kalıp Dosyası</div>
                  <div className="mt-0.5 truncate text-xs text-[#E6E9EF]">
                    {pickedISO
                      ? `${pickedISO.fileName} (${formatBytes(pickedISO.fileSizeBytes)})`
                      : 'Henüz kalıp seçilmedi (ISO, DMG, IMG, QCOW2)'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F80ED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#256FD1] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Gözat...
                </button>
              </div>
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

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">
                {category.id === 'macos'
                  ? 'macOS Türü'
                  : category.id === 'windows'
                    ? 'Windows Sürümü'
                    : 'Mimari'}
              </label>
              {category.id === 'macos' ? (
                <select
                  value={arch}
                  onChange={(e) => setArch(e.target.value as VMArchitecture)}
                  className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
                >
                  <option value="ppc">PowerPC (Mac OS X Tiger/Leopard · mac99)</option>
                  <option value="ppc64">PowerPC 64 (G5 · 970fx)</option>
                  <option value="x86_64">Intel (macOS x86_64 · Q35 + AppleSMC)</option>
                </select>
              ) : category.id === 'windows' ? (
                <select
                  value={arch}
                  onChange={(e) => setArch(e.target.value as VMArchitecture)}
                  className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
                >
                  <option value="x86_64">Windows 10 / 11 (x86_64)</option>
                  <option value="aarch64">Windows 11 ARM64 (aarch64)</option>
                </select>
              ) : (
                <select
                  value={arch}
                  onChange={(e) => setArch(e.target.value as VMArchitecture)}
                  className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
                >
                  <option value="aarch64">ARM64 (aarch64)</option>
                  <option value="x86_64">x86_64</option>
                  <option value="ppc">PowerPC (ppc)</option>
                  <option value="ppc64">PowerPC 64 (ppc64)</option>
                  <option value="riscv64">RISC-V 64 (riscv64)</option>
                </select>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Bellek</label>
                <select
                  value={ramMB}
                  onChange={(e) => setRamMB(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-2.5 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
                >
                  <option value={512}>512 MB</option>
                  <option value={1024}>1 GB</option>
                  <option value={2048}>2 GB</option>
                  <option value={3072}>3 GB</option>
                  <option value={4096}>4 GB</option>
                  <option value={6144}>6 GB</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">CPU</label>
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
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Disk</label>
                <select
                  value={diskGB}
                  onChange={(e) => setDiskGB(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-2.5 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
                >
                  <option value={16}>16 GB</option>
                  <option value={20}>20 GB</option>
                  <option value={32}>32 GB</option>
                  <option value={64}>64 GB</option>
                  <option value={128}>128 GB</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#242A36] pt-4">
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
                Kaydet
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
