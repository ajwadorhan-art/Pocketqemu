import { useEffect, useRef, useState } from 'react';
import { Monitor, SlidersHorizontal, Package, Plus } from 'lucide-react';
import { INITIAL_VMS } from './data/initialVMs';
import { DisplayMode, TerminalLine, VirtualMachine } from './types/vm';
import { formatBytes, parseISOFile } from './utils/isoParser';
import { createInitialFS, EditorRequest, executeShellCommand, VirtualFS } from './utils/ubuntuShell';
import { silentKeepAlive } from './utils/backgroundAudio';
import { VMSidebar } from './components/VMSidebar';
import { VMConsoleViewport } from './components/VMConsoleViewport';
import { VMSettingsPanel } from './components/VMSettingsPanel';
import { GitHubIPAPanel } from './components/GitHubIPAPanel';
import { CreateVMModal } from './components/CreateVMModal';

type WorkspaceTab = 'console' | 'settings' | 'github-ipa';

const STORAGE_KEY = 'qemupocket_vms_v4';

function loadInitialVMs(): VirtualMachine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_VMS;
    const parsed = JSON.parse(raw) as VirtualMachine[];
    if (!Array.isArray(parsed)) return INITIAL_VMS;
    return parsed
      .filter((vm) => vm.id !== 'vm-alpine-edge' && (vm.osPreset as string) !== 'alpine-3')
      .map((vm) => ({
        ...vm,
        osFamily: vm.osFamily || 'linux',
        status: 'stopped' as const,
        uptimeSeconds: 0,
        cpuUsagePercent: 0,
        memoryUsedMB: 0,
      }));
  } catch {
    return INITIAL_VMS;
  }
}

function makeLine(text: string, tone: TerminalLine['tone'] = 'default'): TerminalLine {
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text, tone };
}

export default function App() {
  const [vms, setVms] = useState<VirtualMachine[]>(loadInitialVMs);
  const [selectedId, setSelectedId] = useState<string>(() => loadInitialVMs()[0]?.id || '');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('console');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [audioKeepAliveActive, setAudioKeepAliveActive] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [terminalLogs, setTerminalLogs] = useState<Record<string, TerminalLine[]>>({});
  const [cwds, setCwds] = useState<Record<string, string>>({});
  const [editors, setEditors] = useState<Record<string, EditorRequest | null>>({});
  const fsMapRef = useRef<Record<string, VirtualFS>>({});
  const bootTimersRef = useRef<Record<string, number[]>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedVM = vms.find((vm) => vm.id === selectedId) || vms[0] || null;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(vms));
    } catch {
      // ignore storage quota errors
    }
  }, [vms]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setVms((prev) =>
        prev.map((vm) => {
          if (vm.status !== 'running') return vm;
          const jitter = Math.floor(Math.random() * 5) - 2;
          const nextCpu = Math.min(Math.max(vm.cpuUsagePercent + jitter, 6), 42);
          const targetMem = Math.min(Math.round(vm.ramMB * 0.21), 896);
          const nextMem = vm.memoryUsedMB < targetMem ? vm.memoryUsedMB + 18 : targetMem + jitter * 2;
          return {
            ...vm,
            uptimeSeconds: vm.uptimeSeconds + 1,
            cpuUsagePercent: nextCpu,
            memoryUsedMB: Math.max(nextMem, 256),
          };
        })
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const showNotice = (message: string) => {
    setNotice(message);
  };

  const ensureFS = (vm: VirtualMachine): VirtualFS => {
    if (!fsMapRef.current[vm.id]) {
      fsMapRef.current[vm.id] = createInitialFS(vm);
    }
    return fsMapRef.current[vm.id];
  };

  const appendLines = (vmId: string, newLines: TerminalLine[]) => {
    setTerminalLogs((prev) => ({
      ...prev,
      [vmId]: [...(prev[vmId] || []), ...newLines].slice(-250),
    }));
  };

  const clearBootTimers = (vmId: string) => {
    const timers = bootTimersRef.current[vmId];
    if (timers) {
      timers.forEach((id) => window.clearTimeout(id));
      delete bootTimersRef.current[vmId];
    }
  };

  const updateVM = (id: string, patch: Partial<VirtualMachine>) => {
    setVms((prev) => prev.map((vm) => (vm.id === id ? { ...vm, ...patch } : vm)));
  };

  const startVM = (vm: VirtualMachine) => {
    clearBootTimers(vm.id);
    ensureFS(vm);
    setCwds((prev) => ({ ...prev, [vm.id]: '/home/ubuntu' }));
    setActiveTab('console');

    if (vm.backgroundMode !== 'disabled' && !silentKeepAlive.isActive()) {
      const started = silentKeepAlive.start();
      setAudioKeepAliveActive(started);
    }

    updateVM(vm.id, { status: 'booting', uptimeSeconds: 0, cpuUsagePercent: 18, memoryUsedMB: 192 });

    const initialBoot: TerminalLine[] = [
      makeLine('ÖNİZLEME: Bu ekran QemuPocket iOS arayüzünün tarayıcı önizlemesidir (gerçek QEMU çekirdeği iOS IPA içinde çalışır).', 'warn'),
      makeLine(`QEMU ${vm.arch} profili — Makine: ${vm.machine}`, 'muted'),
      makeLine(
        vm.jitEngine === 'tcg-jit'
          ? `JIT Motoru: TCG çok çekirdekli (${vm.jitCacheMB} MB translation block)`
          : 'JIT Motoru: TCI güvenli yorumlayıcı modu (JIT-siz)',
        vm.jitEngine === 'tcg-jit' ? 'success' : 'warn'
      ),
      makeLine(`Donanım: ${vm.cpuCores}x ${vm.cpuModel} · ${vm.ramMB} MB RAM · GPU: ${vm.gpu} (${vm.resolution})`, 'muted'),
    ];

    if (vm.attachedISO) {
      initialBoot.push(
        makeLine(
          `ISO Medyası: ${vm.attachedISO.fileName} · ${formatBytes(vm.attachedISO.fileSizeBytes)} · Volume: ${vm.attachedISO.volumeId}`,
          'accent'
        )
      );
    }

    setTerminalLogs((prev) => ({ ...prev, [vm.id]: initialBoot }));

    const t1 = window.setTimeout(() => {
      if (vm.osFamily === 'macos' && (vm.arch === 'ppc' || vm.arch === 'ppc64')) {
        appendLines(vm.id, [
          makeLine('[    0.042] OpenBIOS PowerPC (mac99,via=pmu) başlatıldı', 'muted'),
          makeLine('[    0.318] PowerPC TCG JIT çevirisi (G4/Altivec -> ARM64) hazırlanıyor...', 'muted'),
          makeLine(`[    0.840] openbios_vga: çerçeve tamponu hazır (${vm.resolution}x32)`, 'muted'),
        ]);
      } else if (vm.osFamily === 'macos') {
        appendLines(vm.id, [
          makeLine('[    0.042] UEFI firmware OVMF_CODE.fd + AppleSMC OSK yüklendi', 'muted'),
          makeLine('[    0.318] x86_64 -> ARM64 TCG JIT çevirisi (q35 + ICH9 SATA) hazırlanıyor...', 'muted'),
          makeLine(`[    0.840] VGA / framebuffer hazır (${vm.resolution})`, 'muted'),
        ]);
      } else if (vm.osFamily === 'windows') {
        appendLines(vm.id, [
          makeLine(
            vm.arch === 'x86_64'
              ? '[    0.042] UEFI firmware OVMF_CODE.fd + Hyper-V TCG bayrakları yüklendi'
              : '[    0.042] UEFI firmware QEMU_EFI.fd (Windows ARM64) yüklendi',
            'muted'
          ),
          makeLine(`[    0.840] ${vm.gpu}: ekran tamponu hazır (${vm.resolution})`, 'muted'),
        ]);
      } else {
        appendLines(vm.id, [
          makeLine('[    0.042] UEFI firmware QEMU_EFI.fd yüklendi', 'muted'),
          makeLine('[    0.318] Linux çekirdeği başlatılıyor...', 'muted'),
          makeLine(`[    0.840] virtio_gpu: framebuffer hazır (${vm.resolution})`, 'muted'),
        ]);
      }
    }, 450);

    const t2 = window.setTimeout(() => {
      appendLines(vm.id, [
        makeLine(''),
        makeLine(`${vm.name} (${vm.osLabel}) önizleme oturumu hazır.`, 'success'),
        makeLine('Komutları görmek için "help", ISO detayları için "iso-info" yazın.', 'muted'),
      ]);
      updateVM(vm.id, { status: 'running', cpuUsagePercent: 12, memoryUsedMB: 348 });
    }, 1150);

    bootTimersRef.current[vm.id] = [t1, t2];
  };

  const pauseToggleVM = (vm: VirtualMachine) => {
    if (vm.status === 'running') {
      updateVM(vm.id, { status: 'paused', cpuUsagePercent: 0 });
      appendLines(vm.id, [makeLine('QMP: Sanal makine duraklatıldı.', 'warn')]);
    } else if (vm.status === 'paused') {
      updateVM(vm.id, { status: 'running', cpuUsagePercent: 11 });
      appendLines(vm.id, [makeLine('QMP: Sanal makine devam ettiriliyor.', 'success')]);
    }
  };

  const stopVM = (vm: VirtualMachine) => {
    clearBootTimers(vm.id);
    updateVM(vm.id, { status: 'stopped', uptimeSeconds: 0, cpuUsagePercent: 0, memoryUsedMB: 0 });
    appendLines(vm.id, [makeLine('QMP: Sanal makine kapatıldı.', 'muted')]);
  };

  const rebootVM = (vm: VirtualMachine) => {
    stopVM(vm);
    window.setTimeout(() => startVM(vm), 180);
  };

  const handleRunCommand = (vm: VirtualMachine, raw: string) => {
    const host = vm.name.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const cwd = cwds[vm.id] || '/home/ubuntu';
    const displayCwd = cwd === '/home/ubuntu' ? '~' : cwd.replace('/home/ubuntu', '~');
    const fs = ensureFS(vm);

    const trimmed = raw.trim();
    const promptLine = makeLine(`ubuntu@${host}:${displayCwd}$ ${raw}`, 'prompt');

    if (!trimmed) {
      appendLines(vm.id, [promptLine]);
      return;
    }

    const result = executeShellCommand(raw, cwd, vm, fs, audioKeepAliveActive);
    if (result.clear) {
      setTerminalLogs((prev) => ({ ...prev, [vm.id]: [] }));
      return;
    }

    appendLines(vm.id, [promptLine, ...result.lines]);
    if (result.newCwd) {
      setCwds((prev) => ({ ...prev, [vm.id]: result.newCwd! }));
    }
    if (result.switchToGraphical) {
      updateVM(vm.id, { activeDisplay: 'graphical' });
    }
    if (result.openEditor) {
      setEditors((prev) => ({ ...prev, [vm.id]: result.openEditor! }));
    }
  };

  const handleISOFile = async (file: File) => {
    if (!selectedVM) {
      showNotice('Önce bir sanal makine oluşturun.');
      return;
    }
    try {
      const metadata = await parseISOFile(file);
      updateVM(selectedVM.id, {
        attachedISO: metadata,
        bootOrder: 'iso-first',
      });
      showNotice(
        `${metadata.fileName} bağlandı (${metadata.formatLabel} · Geçerli · ${formatBytes(metadata.fileSizeBytes)}).`
      );
      if (selectedVM.status === 'running') {
        appendLines(selectedVM.id, [
          makeLine(`Yeni kalıp bağlandı: ${metadata.fileName} (${metadata.formatLabel})`, 'accent'),
        ]);
      }
    } catch {
      showNotice('Dosya okunamadı. Lütfen başka bir ISO veya disk kalıbı seçin.');
    }
  };

  const handleToggleAudioKeepAlive = () => {
    if (audioKeepAliveActive) {
      silentKeepAlive.stop();
      setAudioKeepAliveActive(false);
      showNotice('Arka plan sessiz ses döngüsü durduruldu.');
    } else {
      const ok = silentKeepAlive.start();
      setAudioKeepAliveActive(ok);
      showNotice(
        ok
          ? 'Sessiz ses döngüsü aktif (iOS AVAudioEngine arka plan modu).'
          : 'Tarayıcı ses bağlamı başlatılamadı.'
      );
    }
  };

  const handleCloneVM = (id: string) => {
    const src = vms.find((v) => v.id === id);
    if (!src) return;
    const copy: VirtualMachine = {
      ...src,
      id: `vm-${Date.now()}`,
      name: `${src.name} Kopya`,
      isPreinstalled: false,
      status: 'stopped',
      uptimeSeconds: 0,
      cpuUsagePercent: 0,
      memoryUsedMB: 0,
      sshPortForward: src.sshPortForward + 10,
    };
    setVms((prev) => [...prev, copy]);
    setSelectedId(copy.id);
    showNotice(`"${copy.name}" oluşturuldu.`);
  };

  const handleDeleteVM = (id: string) => {
    const target = vms.find((v) => v.id === id);
    if (!target) return;
    clearBootTimers(id);
    setVms((prev) => {
      const next = prev.filter((v) => v.id !== id);
      if (selectedId === id) setSelectedId(next[0]?.id || '');
      return next;
    });
    showNotice(`"${target.name}" silindi.`);
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#0E1015] text-[#E6E9EF] lg:h-screen lg:flex-row lg:overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".iso,.ISO,.img,.IMG,.dmg,.DMG,.bin,.BIN,.cue,.CUE,.nrg,.NRG,.mdf,.MDF,.qcow2,.QCOW2,.vdi,.VDI,.vmdk,.VMDK,.vhd,.VHD,.vhdx,.VHDX,.raw,.RAW,*/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            void handleISOFile(file);
            e.target.value = '';
          }
        }}
      />

      <VMSidebar
        vms={vms}
        selectedId={selectedVM?.id || ''}
        onSelect={(id) => {
          setSelectedId(id);
          if (activeTab === 'github-ipa') setActiveTab('console');
        }}
        onCreateNew={() => setShowCreateModal(true)}
        onClone={handleCloneVM}
        onDelete={handleDeleteVM}
        audioKeepAliveActive={audioKeepAliveActive}
      />

      <main className="flex min-h-0 min-w-0 flex-1 flex-col lg:overflow-hidden">
        {/* Top Workspace Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222732] bg-[#14171E] px-5 py-3">
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-semibold text-[#F3F5F9]">
              {selectedVM ? selectedVM.name : "UTM'e Hoş Geldiniz"}
            </h1>
          </div>

          <nav className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-[#1D212B] p-0.5" aria-label="Çalışma alanı sekmeleri">
            <button
              type="button"
              onClick={() => setActiveTab('console')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'console'
                  ? 'bg-[#2E3545] text-white'
                  : 'text-[#8A93A5] hover:text-[#E6E9EF]'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              Genel Bakış
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'bg-[#2E3545] text-white'
                  : 'text-[#8A93A5] hover:text-[#E6E9EF]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Ayarlar
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('github-ipa')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'github-ipa'
                  ? 'bg-[#2E3545] text-white'
                  : 'text-[#8A93A5] hover:text-[#E6E9EF]'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              GitHub IPA
            </button>
          </nav>
        </header>

        {notice && (
          <div className="border-b border-[#23324D] bg-[#142038] px-5 py-2 text-xs text-[#93C5FD]">
            {notice}
          </div>
        )}

        {activeTab === 'github-ipa' ? (
          <GitHubIPAPanel />
        ) : !selectedVM ? (
          /* 1:1 UTM Empty Welcome Screen */
          <div className="flex flex-1 flex-col items-center justify-center bg-[#0E1015] px-6 py-12 text-center">
            <Monitor className="mb-4 h-14 w-14 text-[#6B7485]" strokeWidth={1.5} />
            <h2 className="text-2xl font-bold tracking-tight text-[#F3F5F9]">UTM'e Hoş Geldiniz</h2>
            <p className="mt-2 max-w-md text-sm text-[#8A93A5]">
              Başlamak için yeni bir sanal makine oluşturun ve cihazınızdaki bir ISO, DMG, IMG veya QCOW2 dosyasını bağlayın.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2F80ED] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#256FD1] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Yeni Bir Sanal Makine Oluştur
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('github-ipa')}
                className="inline-flex items-center gap-2 rounded-xl border border-[#2A303D] bg-[#151821] px-4 py-2.5 text-sm font-medium text-[#D7DCE6] transition-colors hover:bg-[#1D222E] whitespace-nowrap"
              >
                GitHub IPA Dosyaları
              </button>
            </div>
          </div>
        ) : activeTab === 'console' ? (
          <VMConsoleViewport
            vm={selectedVM}
            lines={terminalLogs[selectedVM.id] || []}
            cwd={cwds[selectedVM.id] || '/home/ubuntu'}
            fs={ensureFS(selectedVM)}
            audioKeepAliveActive={audioKeepAliveActive}
            activeEditor={editors[selectedVM.id] || null}
            onSaveEditor={(path, content) => {
              const fs = ensureFS(selectedVM);
              fs.files[path] = content;
            }}
            onCloseEditor={(path) => {
              setEditors((prev) => ({ ...prev, [selectedVM.id]: null }));
              appendLines(selectedVM.id, [makeLine(`nano kapatıldı: ${path}`, 'muted')]);
            }}
            onStart={() => startVM(selectedVM)}
            onPauseToggle={() => pauseToggleVM(selectedVM)}
            onStop={() => stopVM(selectedVM)}
            onReboot={() => rebootVM(selectedVM)}
            onDisplayModeChange={(mode: DisplayMode) => updateVM(selectedVM.id, { activeDisplay: mode })}
            onRunCommand={(cmd) => handleRunCommand(selectedVM, cmd)}
            onPickISO={() => fileInputRef.current?.click()}
            onDetachISO={() => {
              updateVM(selectedVM.id, { attachedISO: null, bootOrder: 'disk-first' });
              showNotice('ISO çıkarıldı.');
            }}
            onOpenSettings={() => setActiveTab('settings')}
            onClone={() => handleCloneVM(selectedVM.id)}
            onDelete={() => handleDeleteVM(selectedVM.id)}
            onToggleAudioKeepAlive={handleToggleAudioKeepAlive}
          />
        ) : (
          <VMSettingsPanel
            vm={selectedVM}
            onUpdate={(patch) => updateVM(selectedVM.id, patch)}
            onPickISO={() => fileInputRef.current?.click()}
            onDetachISO={() => {
              updateVM(selectedVM.id, { attachedISO: null, bootOrder: 'disk-first' });
              showNotice('ISO çıkarıldı.');
            }}
            onFileDrop={(file) => void handleISOFile(file)}
          />
        )}
      </main>

      {showCreateModal && (
        <CreateVMModal
          onClose={() => setShowCreateModal(false)}
          onCreate={(vm) => {
            setVms((prev) => [...prev, vm]);
            setSelectedId(vm.id);
            setActiveTab('console');
            showNotice(`"${vm.name}" oluşturuldu.`);
          }}
        />
      )}
    </div>
  );
}
