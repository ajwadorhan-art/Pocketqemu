import { useState } from 'react';
import { Copy, Check, Disc, X, Upload } from 'lucide-react';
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
      aarch64: { machine: 'virt,highmem=on', cpuModel: 'cortex-a72', gpu: vm.osFamily === 'windows' ? 'ramfb' : 'virtio-gpu-gl-pci' },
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
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Gerçek ISO Bağlama ve İnceleme */}
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#F1F4F9]">ISO ve Disk Kalıbı (Tüm Biçimler Geçerli)</h2>
              <p className="mt-0.5 text-xs text-[#8C95A6]">
                ISO-9660, UDF (Windows/Linux), Hybrid GPT/MBR, IMG, DMG, RAW, BIN/CUE, QCOW2, VDI, VMDK ve VHDX dahil tüm kalıplar kabul edilir.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {vm.attachedISO && (
                <button
                  type="button"
                  onClick={onDetachISO}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#3E2429] px-3 py-1.5 text-xs font-medium text-[#FCA5A5] hover:bg-[#3A1F24] whitespace-nowrap"
                >
                  <X className="h-3.5 w-3.5" />
                  Çıkar
                </button>
              )}
              <button
                type="button"
                onClick={onPickISO}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F80ED] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#256FD1] whitespace-nowrap"
              >
                <Disc className="h-3.5 w-3.5" />
                ISO Dosyası Seç
              </button>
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
            className={`rounded-xl border border-dashed p-5 transition-colors ${
              isDragging
                ? 'border-[#2F80ED] bg-[#162033]'
                : 'border-[#2C3340] bg-[#13161C]'
            }`}
          >
            {vm.attachedISO ? (
              <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-xs sm:grid-cols-2">
                <div className="flex justify-between border-b border-[#222731] pb-2">
                  <dt className="text-[#8C95A6]">Dosya Adı</dt>
                  <dd className="truncate font-mono text-[#F1F4F9]">{vm.attachedISO.fileName}</dd>
                </div>
                <div className="flex justify-between border-b border-[#222731] pb-2">
                  <dt className="text-[#8C95A6]">Dosya Boyutu</dt>
                  <dd className="font-mono tabular-nums text-[#F1F4F9]">{formatBytes(vm.attachedISO.fileSizeBytes)}</dd>
                </div>
                <div className="flex justify-between border-b border-[#222731] pb-2">
                  <dt className="text-[#8C95A6]">Kalıp Biçimi</dt>
                  <dd className="font-mono text-[#5FD39E]">
                    {vm.attachedISO.formatLabel} · Geçerli
                  </dd>
                </div>
                <div className="flex justify-between border-b border-[#222731] pb-2">
                  <dt className="text-[#8C95A6]">Volume ID</dt>
                  <dd className="font-mono text-[#F1F4F9]">{vm.attachedISO.volumeId}</dd>
                </div>
                <div className="flex justify-between border-b border-[#222731] pb-2">
                  <dt className="text-[#8C95A6]">Önyükleme</dt>
                  <dd className="font-mono text-[#F1F4F9]">
                    {vm.attachedISO.bootSystemId}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-[#222731] pb-2">
                  <dt className="text-[#8C95A6]">Tahmini Mimari</dt>
                  <dd className="font-mono text-[#F59A73]">{vm.attachedISO.detectedArch}</dd>
                </div>
                <div className="flex justify-between pb-1">
                  <dt className="text-[#8C95A6]">Blok Boyutu</dt>
                  <dd className="font-mono tabular-nums text-[#F1F4F9]">{vm.attachedISO.blockSize} bayt</dd>
                </div>
                <div className="flex justify-between pb-1">
                  <dt className="text-[#8C95A6]">Oluşturulma</dt>
                  <dd className="font-mono tabular-nums text-[#F1F4F9]">{vm.attachedISO.creationDate}</dd>
                </div>
              </dl>
            ) : (
              <div className="flex flex-col items-center justify-center py-4 text-center">
                <Upload className="mb-2 h-5 w-5 text-[#788296]" />
                <p className="text-sm font-medium text-[#D7DCE6]">
                  Herhangi bir ISO veya disk kalıbını buraya sürükleyin veya yukarıdan seçin
                </p>
                <p className="mt-1 text-xs text-[#788296]">
                  Tüm biçimler (.iso, .img, .dmg, .qcow2, .vdi, .vmdk, .vhd, .vhdx, .raw, .bin, .cue, .nrg, .mdf) kabul edilir.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Donanım ve Sistem Ayarları */}
        <section className="border-t border-[#232833] pt-7">
          <h2 className="mb-4 text-base font-semibold text-[#F1F4F9]">Donanım ve JIT Motoru</h2>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Sanal Makine Adı</label>
              <input
                type="text"
                value={vm.name}
                onChange={(e) => onUpdate({ name: e.target.value })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#13161C] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">İşletim Sistemi Profili</label>
              <select
                value={vm.osFamily}
                onChange={(e) => handleOSFamilyChange(e.target.value as VMOSFamily)}
                className="w-full rounded-lg border border-[#2A303D] bg-[#13161C] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value="linux">Linux (Ubuntu / Debian / Genel)</option>
                <option value="macos">macOS (PPC Mac99 · Intel AppleSMC/Q35)</option>
                <option value="windows">Windows (Hyper-V TCG · OVMF / ARM64)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">İşlemci Mimarisi (TCG JIT Çevirisi)</label>
              <select
                value={vm.arch}
                onChange={(e) => handleArchChange(e.target.value as VMArchitecture)}
                className="w-full rounded-lg border border-[#2A303D] bg-[#13161C] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value="aarch64">ARM64 (aarch64 — Ubuntu / Windows 11 ARM64)</option>
                <option value="x86_64">x86_64 (Intel macOS / Windows 10-11 / Linux)</option>
                <option value="ppc">PowerPC 32-bit (ppc · Mac OS X Tiger/Leopard)</option>
                <option value="ppc64">PowerPC 64-bit (ppc64 · G5 / Mac OS X)</option>
                <option value="riscv64">RISC-V 64-bit (riscv64)</option>
              </select>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label className="font-medium text-[#A4ADBE]">Bellek (RAM)</label>
                <span className="font-mono tabular-nums text-[#F1F4F9]">{vm.ramMB} MB</span>
              </div>
              <input
                type="range"
                min={512}
                max={8192}
                step={256}
                value={vm.ramMB}
                onChange={(e) => onUpdate({ ramMB: Number(e.target.value) })}
                className="w-full accent-[#2F80ED]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label className="font-medium text-[#A4ADBE]">vCPU Çekirdeği</label>
                <span className="font-mono tabular-nums text-[#F1F4F9]">{vm.cpuCores} çekirdek</span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={vm.cpuCores}
                onChange={(e) => onUpdate({ cpuCores: Number(e.target.value) })}
                className="w-full accent-[#2F80ED]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">JIT Hızlandırma</label>
              <select
                value={vm.jitEngine}
                onChange={(e) => onUpdate({ jitEngine: e.target.value as JITEngine })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#13161C] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value="tcg-jit">TCG JIT Çok Çekirdek (AltJIT / TrollStore / StikDebug)</option>
                <option value="tci-safe">TCI Güvenli Yorumlayıcı (JIT olmadan)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Arka Planda Çalışma</label>
              <select
                value={vm.backgroundMode}
                onChange={(e) => onUpdate({ backgroundMode: e.target.value as BackgroundMode })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#13161C] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value="audio-pip">Sessiz Ses Döngüsü + PiP Ekran</option>
                <option value="audio-only">Yalnızca Sessiz Ses Döngüsü</option>
                <option value="disabled">Kapalı (iOS askıya alır)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Grafik Adaptörü</label>
              <select
                value={vm.gpu}
                onChange={(e) => onUpdate({ gpu: e.target.value as GPUDevice })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#13161C] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value="virtio-gpu-gl-pci">virtio-gpu-gl-pci (OpenGL / Metal hızlandırmalı)</option>
                <option value="virtio-gpu-pci">virtio-gpu-pci (Standart grafik ekran)</option>
                <option value="ramfb">ramfb (UEFI / Windows ARM64 framebuffer)</option>
                <option value="VGA">VGA (Windows x64 / macOS x64 uyumluluk)</option>
                <option value="std">std (-vga std · macOS PowerPC / OpenBIOS)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A4ADBE]">Önyükleme Sırası</label>
              <select
                value={vm.bootOrder}
                onChange={(e) => onUpdate({ bootOrder: e.target.value as VirtualMachine['bootOrder'] })}
                className="w-full rounded-lg border border-[#2A303D] bg-[#13161C] px-3 py-2 text-sm text-[#F1F4F9] outline-none focus:border-[#2F80ED]"
              >
                <option value="disk-first">Önce Sanal Disk ({vm.diskFile})</option>
                <option value="iso-first">Önce ISO Kalıbı (CD-ROM / USB)</option>
              </select>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-6 text-sm text-[#D7DCE6]">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={vm.networkEnabled}
                onChange={(e) => onUpdate({ networkEnabled: e.target.checked })}
                className="h-4 w-4 rounded accent-[#2F80ED]"
              />
              <span>VirtIO Ağ (NAT · SSH :{vm.sshPortForward} → :22)</span>
            </label>
          </div>
        </section>

        {/* Live QEMU Command Preview */}
        <section className="border-t border-[#232833] pt-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F1F4F9]">Üretilen QEMU Komut Satırı</h2>
            <button
              type="button"
              onClick={handleCopyCommand}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3340] px-3 py-1.5 text-xs font-medium text-[#D7DCE6] hover:bg-[#1D222C]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#5FD39E]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-[#232833] bg-[#0B0D12] p-4 font-mono text-xs leading-relaxed text-[#C8D0DD]">
            {qemuCommand}
          </pre>
        </section>
      </div>
    </div>
  );
}
