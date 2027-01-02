import { useState } from 'react';
import { Copy, Check, Disc, X, Upload, HardDrive } from 'lucide-react';
import { BackgroundMode, GPUDevice, JITEngine, VirtualMachine, VMArchitecture, VMOSFamily } from '../types/vm';
import { formatQemuCommand } from '../utils/qemuCommand';
import { formatBytes } from '../utils/isoParser';

interface VMSettingsPanelProps {
  vm: VirtualMachine;
  onUpdate: (patch: Partial<VirtualMachine>) => void;
  onPickISO: () => void;
  onDetachISO: () => void;
  onFileDrop: (file: File) => void;
}

export function VMSettingsPanel({
  vm,
  onUpdate,
  onPickISO,
  onDetachISO,
  onFileDrop,
}: VMSettingsPanelProps) {
  const [copied, setCopied] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const qemuCommand = formatQemuCommand(vm);

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(qemuCommand);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleArchChange = (arch: VMArchitecture) => {
    const defaults: Record<VMArchitecture, { machine: string; cpuModel: string; gpu: GPUDevice }> = {
      aarch64: { machine: 'virt,highmem=on', cpuModel: 'cortex-a72', gpu: vm.osFamily === 'windows' ? 'ramfb' : 'virtio-gpu-pci' },
      x86_64: { machine: vm.osFamily === 'windows' ? 'q35,vmport=off' : 'q35', cpuModel: vm.osFamily === 'macos' ? 'Haswell-v4' : 'max', gpu: 'VGA' },
      ppc: { machine: 'mac99,via=pmu', cpuModel: 'G4', gpu: 'std' },
      ppc64: { machine: 'mac99,via=pmu', cpuModel: '970fx', gpu: 'std' },
      riscv64: { machine: 'virt', cpuModel: 'rv64', gpu: 'ramfb' },
    };
    onUpdate({ arch, ...defaults[arch] });
  };

  const handleOSFamilyChange = (osFamily: VMOSFamily) => {
    if (osFamily === 'macos' && (vm.arch === 'ppc' || vm.arch === 'ppc64')) {
      onUpdate({ osFamily, machine: 'mac99,via=pmu', cpuModel: vm.arch === 'ppc' ? 'G4' : '970fx', gpu: 'std' });
    } else if (osFamily === 'macos' && vm.arch === 'x86_64') {
      onUpdate({ osFamily, machine: 'q35', cpuModel: 'Haswell-v4', gpu: 'VGA' });
    } else if (osFamily === 'windows' && vm.arch === 'x86_64') {
      onUpdate({ osFamily, machine: 'q35,vmport=off', cpuModel: 'max', gpu: 'VGA' });
    } else if (osFamily === 'windows' && vm.arch === 'aarch64') {
      onUpdate({ osFamily, machine: 'virt,highmem=on', cpuModel: 'cortex-a72', gpu: 'ramfb' });
    } else {
      onUpdate({ osFamily });
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#0E1015] px-5 py-6 sm:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* 1. Bilgi */}
        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold text-[#8A93A5]">Bilgi</h2>
          <div className="divide-y divide-[#222732] overflow-hidden rounded-xl border border-[#242A36] bg-[#151821]">
            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">Ad</label>
              <input
                type="text"
                value={vm.name}
                onChange={(e) => onUpdate({ name: e.target.value })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              />
            </div>
            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
              <label className="pt-1 text-sm text-[#D7DCE6]">Notlar</label>
              <textarea
                rows={2}
                value={vm.notes}
                onChange={(e) => onUpdate({ notes: e.target.value })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              />
            </div>
          </div>
        </section>

        {/* 2. Sistem */}
        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold text-[#8A93A5]">Sistem</h2>
          <div className="divide-y divide-[#222732] overflow-hidden rounded-xl border border-[#242A36] bg-[#151821]">
            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">İşletim Sistemi</label>
              <select
                value={vm.osFamily}
                onChange={(e) => handleOSFamilyChange(e.target.value as VMOSFamily)}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              >
                <option value="linux">Linux (Ubuntu / Debian / Genel)</option>
                <option value="macos">macOS (PPC Mac99 · Intel AppleSMC)</option>
                <option value="windows">Windows (Hyper-V TCG · OVMF / ARM64)</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">Mimari</label>
              <select
                value={vm.arch}
                onChange={(e) => handleArchChange(e.target.value as VMArchitecture)}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              >
                <option value="aarch64">ARM64 (aarch64)</option>
                <option value="x86_64">x86_64 (Intel / AMD64)</option>
                <option value="ppc">PowerPC (ppc · Mac OS X)</option>
                <option value="ppc64">PowerPC 64 (ppc64 · G5)</option>
                <option value="riscv64">RISC-V 64 (riscv64)</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">Bellek</label>
              <div className="flex items-center gap-3 sm:w-72">
                <input
                  type="range"
                  min={512}
                  max={6144}
                  step={256}
                  value={vm.ramMB}
                  onChange={(e) => onUpdate({ ramMB: Number(e.target.value) })}
                  className="flex-1 accent-[#2F80ED]"
                />
                <span className="w-20 text-right font-mono text-xs tabular-nums text-[#F1F4F9]">{vm.ramMB} MB</span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">CPU Çekirdekleri</label>
              <div className="flex items-center gap-3 sm:w-72">
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={vm.cpuCores}
                  onChange={(e) => onUpdate({ cpuCores: Number(e.target.value) })}
                  className="flex-1 accent-[#2F80ED]"
                />
                <span className="w-20 text-right font-mono text-xs tabular-nums text-[#F1F4F9]">{vm.cpuCores}</span>
              </div>
            </div>
          </div>
        </section>

        {/* 3. QEMU */}
        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold text-[#8A93A5]">QEMU</h2>
          <div className="divide-y divide-[#222732] overflow-hidden rounded-xl border border-[#242A36] bg-[#151821]">
            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">Makine Tipi</label>
              <input
                type="text"
                value={vm.machine}
                onChange={(e) => onUpdate({ machine: e.target.value })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 font-mono text-xs text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              />
            </div>
            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">CPU Modeli</label>
              <input
                type="text"
                value={vm.cpuModel}
                onChange={(e) => onUpdate({ cpuModel: e.target.value })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 font-mono text-xs text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              />
            </div>
            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">Motor Modu</label>
              <select
                value={vm.jitEngine}
                onChange={(e) => onUpdate({ jitEngine: e.target.value as JITEngine })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              >
                <option value="tcg-jit">TCG JIT Çok Çekirdek (AltJIT / StikDebug)</option>
                <option value="tci-safe">TCI Güvenli Yorumlayıcı (JIT-siz)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">Önyükleme Sırası</label>
              <select
                value={vm.bootOrder}
                onChange={(e) => onUpdate({ bootOrder: e.target.value as VirtualMachine['bootOrder'] })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              >
                <option value="iso-first">Önce CD/DVD (ISO Kalıbı)</option>
                <option value="disk-first">Önce Sabit Disk ({vm.diskFile})</option>
              </select>
            </div>
          </div>
        </section>

        {/* 4. Ekran */}
        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold text-[#8A93A5]">Ekran</h2>
          <div className="divide-y divide-[#222732] overflow-hidden rounded-xl border border-[#242A36] bg-[#151821]">
            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">Emüle Edilen Ekran Kartı</label>
              <select
                value={vm.gpu}
                onChange={(e) => onUpdate({ gpu: e.target.value as GPUDevice })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              >
                <option value="ramfb">ramfb (UEFI Evrensel)</option>
                <option value="virtio-gpu-pci">virtio-gpu-pci (VirtIO-GPU)</option>
                <option value="VGA">VGA (Windows / macOS x86_64)</option>
                <option value="std">std (PowerPC OpenBIOS)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">Çözünürlük</label>
              <select
                value={vm.resolution}
                onChange={(e) => onUpdate({ resolution: e.target.value })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              >
                <option value="1024x768">1024x768</option>
                <option value="1280x800">1280x800</option>
                <option value="1440x900">1440x900</option>
                <option value="1920x1080">1920x1080</option>
              </select>
            </div>
          </div>
        </section>

        {/* 5. Ağ ve Ses */}
        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold text-[#8A93A5]">Ağ ve Ses</h2>
          <div className="divide-y divide-[#222732] overflow-hidden rounded-xl border border-[#242A36] bg-[#151821]">
            <label className="flex cursor-pointer items-center justify-between px-4 py-3">
              <span className="text-sm text-[#D7DCE6]">Paylaşımlı Ağ (SLIRP · SSH :{vm.sshPortForward})</span>
              <input
                type="checkbox"
                checked={vm.networkEnabled}
                onChange={(e) => onUpdate({ networkEnabled: e.target.checked })}
                className="h-4 w-4 rounded accent-[#2F80ED]"
              />
            </label>
            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-sm text-[#D7DCE6]">Arka Plan Çalışma</label>
              <select
                value={vm.backgroundMode}
                onChange={(e) => onUpdate({ backgroundMode: e.target.value as BackgroundMode })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#0F1218] px-3 py-1.5 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED] sm:w-72"
              >
                <option value="audio-pip">Sessiz Ses Döngüsü + PiP Ekran</option>
                <option value="audio-only">Yalnızca Sessiz Ses Döngüsü</option>
                <option value="disabled">Kapalı</option>
              </select>
            </div>
          </div>
        </section>

        {/* 6. Sürücüler */}
        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold text-[#8A93A5]">Sürücüler</h2>
          <div className="divide-y divide-[#222732] overflow-hidden rounded-xl border border-[#242A36] bg-[#151821]">
            <div className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="inline-flex items-center gap-2.5 text-[#D7DCE6]">
                <HardDrive className="h-4 w-4 text-[#8A93A5]" />
                Sabit Disk
              </span>
              <span className="font-mono text-xs tabular-nums text-[#8A93A5]">
                {vm.diskGB} GB · {vm.diskFile}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="inline-flex items-center gap-2.5 text-[#D7DCE6]">
                <Disc className="h-4 w-4 text-[#8A93A5]" />
                CD/DVD (ISO)
              </span>
              <div className="flex items-center gap-2">
                <span className="max-w-[200px] truncate font-mono text-xs text-[#A4ADBE]">
                  {vm.attachedISO ? `${vm.attachedISO.fileName} (${formatBytes(vm.attachedISO.fileSizeBytes)})` : 'Boş'}
                </span>
                <button
                  type="button"
                  onClick={onPickISO}
                  className="rounded-lg bg-[#2F80ED] px-3 py-1 text-xs font-semibold text-white hover:bg-[#256FD1]"
                >
                  Gözat...
                </button>
                {vm.attachedISO && (
                  <button
                    type="button"
                    onClick={onDetachISO}
                    className="rounded-lg border border-[#3E2429] px-2.5 py-1 text-xs text-[#FCA5A5] hover:bg-[#3A1F24]"
                    title="Temizle"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) onFileDrop(file);
              }}
              className={`px-4 py-4 text-center text-xs transition-colors ${
                isDragging ? 'bg-[#162033] text-[#93C5FD]' : 'bg-[#12151C] text-[#7A8396]'
              }`}
            >
              <Upload className="mx-auto mb-1 h-4 w-4" />
              Herhangi bir ISO, DMG, IMG, QCOW2, VMDK veya VHDX dosyasını buraya sürükleyin
            </div>
          </div>
        </section>

        {/* 7. QEMU Argümanları */}
        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold text-[#8A93A5]">QEMU Argümanları</h2>
            <button
              type="button"
              onClick={handleCopyCommand}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#60A5FA] hover:underline"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#5FD39E]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-[#242A36] bg-[#0B0D12] p-4 font-mono text-xs leading-relaxed text-[#C8D0DD]">
            {qemuCommand}
          </pre>
        </section>
      </div>
    </div>
  );
}
