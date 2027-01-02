import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Power,
  Disc,
  Monitor,
  Terminal,
  Folder,
  Cpu,
  HardDrive,
  Volume2,
  VolumeX,
  Keyboard,
  Trash2,
  Copy,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { DisplayMode, TerminalLine, VirtualMachine } from '../types/vm';
import { AVAILABLE_COMMANDS, EditorRequest, formatUptime, VirtualFS } from '../utils/ubuntuShell';
import { formatBytes } from '../utils/isoParser';
import { WALLPAPER_URL } from '../data/initialVMs';

interface VMConsoleViewportProps {
  vm: VirtualMachine;
  lines: TerminalLine[];
  cwd: string;
  fs: VirtualFS;
  audioKeepAliveActive: boolean;
  activeEditor: EditorRequest | null;
  onSaveEditor: (path: string, content: string) => void;
  onCloseEditor: (path: string) => void;
  onStart: () => void;
  onPauseToggle: () => void;
  onStop: () => void;
  onReboot: () => void;
  onDisplayModeChange: (mode: DisplayMode) => void;
  onRunCommand: (cmd: string) => void;
  onPickISO: () => void;
  onDetachISO: () => void;
  onOpenSettings: () => void;
  onClone: () => void;
  onDelete: () => void;
  onToggleAudioKeepAlive: () => void;
}

export function VMConsoleViewport({
  vm,
  lines,
  cwd,
  fs,
  audioKeepAliveActive,
  activeEditor,
  onSaveEditor,
  onCloseEditor,
  onStart,
  onPauseToggle,
  onStop,
  onReboot,
  onDisplayModeChange,
  onRunCommand,
  onPickISO,
  onDetachISO,
  onOpenSettings,
  onClone,
  onDelete,
  onToggleAudioKeepAlive,
}: VMConsoleViewportProps) {
  const [commandInput, setCommandInput] = useState('');
  const [editorText, setEditorText] = useState('');
  const [editorStatus, setEditorStatus] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [activeDesktopWindow, setActiveDesktopWindow] = useState<'terminal' | 'files' | 'system'>('terminal');
  const [showKeyboardBar, setShowKeyboardBar] = useState(true);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (activeEditor) {
      setEditorText(activeEditor.content);
      setEditorStatus('');
    }
  }, [activeEditor]);

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!activeEditor) return;
    if ((e.ctrlKey || e.metaKey) && (e.key === 'o' || e.key === 's')) {
      e.preventDefault();
      onSaveEditor(activeEditor.path, editorText);
      setEditorStatus(`[ ${editorText.split('\n').length} satır yazıldı ]`);
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'x') {
      e.preventDefault();
      onCloseEditor(activeEditor.path);
    }
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [lines, vm.activeDisplay, vm.status]);

  const submitCommand = (raw: string) => {
    const cmd = raw.trim();
    onRunCommand(raw);
    if (cmd) {
      setHistory((prev) => [cmd, ...prev.filter((item) => item !== cmd)].slice(0, 40));
    }
    setHistoryIndex(-1);
    setCommandInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCommand(commandInput);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length > 0) {
        const nextIdx = Math.min(historyIndex + 1, history.length - 1);
        setHistoryIndex(nextIdx);
        setCommandInput(history[nextIdx]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex > 0) {
        const nextIdx = historyIndex - 1;
        setHistoryIndex(nextIdx);
        setCommandInput(history[nextIdx]);
      } else {
        setHistoryIndex(-1);
        setCommandInput('');
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const partial = commandInput.trim();
      if (!partial) return;
      const match = AVAILABLE_COMMANDS.find((c) => c.startsWith(partial));
      if (match) setCommandInput(match);
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      submitCommand('clear');
    }
  };

  const toneClass = (tone: TerminalLine['tone']) => {
    switch (tone) {
      case 'success':
        return 'text-[#5FD39E]';
      case 'warn':
        return 'text-[#EAB656]';
      case 'error':
        return 'text-[#F87171]';
      case 'accent':
        return 'text-[#F59A73]';
      case 'muted':
        return 'text-[#8C95A6]';
      case 'prompt':
        return 'text-[#E6E9EF] font-medium';
      default:
        return 'text-[#D7DCE6]';
    }
  };

  const displayCwd = cwd === '/home/ubuntu' ? '~' : cwd.replace('/home/ubuntu', '~');
  const homeFiles = Object.keys(fs.files).filter((p) => p.startsWith('/home/ubuntu/'));

  /* 1:1 UTM Stopped Detail View */
  if (vm.status === 'stopped') {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#0E1015] px-5 py-6 sm:px-8">
        <div className="mx-auto max-w-3xl space-y-6">
          {/* UTM Detail Action Toolbar */}
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-[#F3F5F9]">{vm.name}</h2>
              <p className="truncate text-xs text-[#8A93A5]">{vm.osLabel}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onDelete}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#282E3A] bg-[#161922] text-[#FCA5A5] transition-colors hover:bg-[#3A1F24]"
                title="Sil"
                aria-label="Sanal makineyi sil"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onClone}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#282E3A] bg-[#161922] text-[#D7DCE6] transition-colors hover:bg-[#222836]"
                title="Kopyala"
                aria-label="Sanal makineyi kopyala"
              >
                <Copy className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#282E3A] bg-[#161922] text-[#D7DCE6] transition-colors hover:bg-[#222836]"
                title="Ayarlar"
                aria-label="VM ayarları"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onStart}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2F80ED] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#256FD1] whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Başlat
              </button>
            </div>
          </div>

          {/* UTM 16:9 Screenshot Preview Box with Centered Circular Play Button */}
          <div className="mx-auto max-w-[480px]">
            <div
              className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 shadow-xl"
              style={{
                background: `linear-gradient(135deg, ${vm.accentHex}3D 0%, #12151C 65%, #0A0C10 100%)`,
              }}
            >
              <button
                type="button"
                onClick={onStart}
                aria-label="Sanal makineyi başlat"
                className="group flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-[#0E1015] shadow-2xl transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80ED]"
              >
                <Play className="ml-0.5 h-7 w-7 fill-current" />
              </button>
              <span className="mt-3 text-xs font-medium text-white/85">
                {vm.osLabel}
              </span>
            </div>
          </div>

          {/* UTM Grouped "Sistem" Section */}
          <section>
            <h3 className="mb-2 px-1 text-xs font-semibold text-[#8A93A5]">Sistem</h3>
            <dl className="divide-y divide-[#222732] overflow-hidden rounded-xl border border-[#242A36] bg-[#151821] text-sm">
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-[#E6E9EF]">Mimari</dt>
                <dd className="font-mono text-xs text-[#8A93A5]">{vm.arch}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-[#E6E9EF]">Makine</dt>
                <dd className="font-mono text-xs text-[#8A93A5]">{vm.machine}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-[#E6E9EF]">Bellek</dt>
                <dd className="font-mono text-xs tabular-nums text-[#8A93A5]">{vm.ramMB} MB</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-[#E6E9EF]">Çekirdekler</dt>
                <dd className="font-mono text-xs tabular-nums text-[#8A93A5]">{vm.cpuCores}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-[#E6E9EF]">Ekran</dt>
                <dd className="font-mono text-xs text-[#8A93A5]">{vm.gpu} · {vm.resolution}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-[#E6E9EF]">Motor</dt>
                <dd className="text-xs text-[#8A93A5]">
                  {vm.jitEngine === 'tcg-jit' ? 'TCG JIT (AltJIT / StikDebug)' : 'TCI Güvenli Mod'}
                </dd>
              </div>
            </dl>
          </section>

          {/* UTM Grouped "Sürücüler" Section */}
          <section>
            <h3 className="mb-2 px-1 text-xs font-semibold text-[#8A93A5]">Sürücüler</h3>
            <div className="divide-y divide-[#222732] overflow-hidden rounded-xl border border-[#242A36] bg-[#151821] text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span className="inline-flex items-center gap-2.5 text-[#E6E9EF]">
                  <Disc className="h-4 w-4 text-[#8A93A5]" />
                  CD/DVD (ISO)
                </span>
                <div className="flex items-center gap-2">
                  <span className="max-w-[210px] truncate text-xs text-[#8A93A5]">
                    {vm.attachedISO ? `${vm.attachedISO.fileName} (${formatBytes(vm.attachedISO.fileSizeBytes)})` : 'Boş'}
                  </span>
                  <button
                    type="button"
                    onClick={onPickISO}
                    className="rounded-lg bg-[#232938] px-2.5 py-1 text-xs font-medium text-[#60A5FA] hover:bg-[#2C3447]"
                  >
                    Gözat...
                  </button>
                  {vm.attachedISO && (
                    <button
                      type="button"
                      onClick={onDetachISO}
                      className="rounded-lg bg-[#2E1E24] p-1 text-[#FCA5A5] hover:bg-[#3F252E]"
                      title="Temizle"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between px-4 py-2.5">
                <span className="inline-flex items-center gap-2.5 text-[#E6E9EF]">
                  <HardDrive className="h-4 w-4 text-[#8A93A5]" />
                  Sabit Disk
                </span>
                <span className="font-mono text-xs tabular-nums text-[#8A93A5]">
                  {vm.diskGB} GB · qcow2
                </span>
              </div>
            </div>
          </section>

          {vm.notes && (
            <section>
              <h3 className="mb-2 px-1 text-xs font-semibold text-[#8A93A5]">Notlar</h3>
              <div className="rounded-xl border border-[#242A36] bg-[#151821] px-4 py-3 text-xs leading-relaxed text-[#8A93A5]">
                {vm.notes}
              </div>
            </section>
          )}
        </div>
      </div>
    );
  }

  /* 1:1 UTM Running / Paused Workspace with Signature Floating Top Capsule */
  return (
    <div className="relative flex min-h-[480px] flex-1 flex-col bg-black lg:min-h-0 lg:overflow-hidden">
      {/* UTM Floating Top Capsule Toolbar */}
      <div className="pointer-events-none absolute top-3 left-0 right-0 z-20 flex justify-center px-4">
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-[#191D26]/85 px-3 py-1.5 text-[#E6E9EF] shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={onPauseToggle}
            className="rounded-full p-2 transition-colors hover:bg-white/10"
            title={vm.status === 'paused' ? 'Devam Et' : 'Duraklat'}
          >
            {vm.status === 'paused' ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onReboot}
            className="rounded-full p-2 transition-colors hover:bg-white/10"
            title="Yeniden Başlat"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onStop}
            className="rounded-full p-2 text-[#F87171] transition-colors hover:bg-red-500/15"
            title="Kapat"
          >
            <Power className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-white/15" />

          <button
            type="button"
            onClick={onPickISO}
            className="rounded-full p-2 transition-colors hover:bg-white/10"
            title="ISO Değiştir"
          >
            <Disc className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDisplayModeChange(vm.activeDisplay === 'graphical' ? 'console' : 'graphical')}
            className="rounded-full p-2 transition-colors hover:bg-white/10"
            title={vm.activeDisplay === 'graphical' ? 'Seri Konsol' : 'Grafik Ekran'}
          >
            {vm.activeDisplay === 'graphical' ? <Terminal className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleAudioKeepAlive}
            className={`rounded-full p-2 transition-colors hover:bg-white/10 ${
              audioKeepAliveActive ? 'text-[#5FD39E]' : 'text-[#8C95A6]'
            }`}
            title="Arka Plan Sessiz Ses"
          >
            {audioKeepAliveActive ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setShowKeyboardBar((prev) => !prev)}
            className={`rounded-full p-2 transition-colors hover:bg-white/10 ${
              showKeyboardBar ? 'text-[#60A5FA]' : 'text-[#8C95A6]'
            }`}
            title="Klavye Çubuğu"
          >
            <Keyboard className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Running Viewport */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {vm.activeDisplay === 'graphical' ? (
          <div
            className="relative flex flex-1 flex-col overflow-hidden bg-[#1D1622]"
            style={{
              backgroundImage: `linear-gradient(180deg, rgba(16,13,20,0.45) 0%, rgba(16,13,20,0.28) 100%), url("${WALLPAPER_URL}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="flex h-8 shrink-0 items-center justify-between bg-[#0E0D12]/85 px-4 text-xs text-[#E6E9EF] backdrop-blur-sm">
              <div className="flex items-center gap-4">
                <span className="font-semibold">{vm.name}</span>
                <span className="hidden text-[#B8BCC9] sm:inline">{vm.osLabel}</span>
              </div>
              <div className="font-mono text-[11px] tabular-nums text-[#D7DCE6]">
                CPU {vm.cpuUsagePercent}% · RAM {vm.memoryUsedMB}/{vm.ramMB} MB · {formatUptime(vm.uptimeSeconds)}
              </div>
            </div>

            <div className="flex flex-1 overflow-hidden pt-10">
              <div className="flex w-13 shrink-0 flex-col items-center gap-2 border-r border-white/10 bg-[#0E0D12]/70 py-3 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setActiveDesktopWindow('terminal')}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                    activeDesktopWindow === 'terminal'
                      ? 'bg-[#2F80ED] text-white'
                      : 'bg-white/10 text-[#D7DCE6] hover:bg-white/20'
                  }`}
                  title="Uçbirim"
                >
                  <Terminal className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDesktopWindow('files')}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                    activeDesktopWindow === 'files'
                      ? 'bg-[#2F80ED] text-white'
                      : 'bg-white/10 text-[#D7DCE6] hover:bg-white/20'
                  }`}
                  title="Dosyalar"
                >
                  <Folder className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDesktopWindow('system')}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                    activeDesktopWindow === 'system'
                      ? 'bg-[#2F80ED] text-white'
                      : 'bg-white/10 text-[#D7DCE6] hover:bg-white/20'
                  }`}
                  title="Sistem Bilgisi"
                >
                  <Cpu className="h-4 w-4" />
                </button>
              </div>

              <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3 sm:p-5">
                <div className="flex h-full max-h-[520px] min-h-[320px] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#1B1D24]/95 shadow-2xl backdrop-blur-md">
                  <div className="flex items-center justify-between border-b border-white/10 bg-[#252831] px-4 py-2 text-xs text-[#E6E9EF]">
                    <span className="font-medium">
                      {activeDesktopWindow === 'terminal'
                        ? `ubuntu@${vm.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')}: ${displayCwd}`
                        : activeDesktopWindow === 'files'
                          ? 'Dosyalar — /home/ubuntu'
                          : `Sistem Bilgisi — ${vm.gpu}`}
                    </span>
                    <span className="font-mono text-[11px] text-[#9AA3B5] tabular-nums">
                      {vm.resolution} · {vm.gpu}
                    </span>
                  </div>

                  {activeDesktopWindow === 'terminal' && (
                    activeEditor ? (
                      <div className="flex min-h-0 flex-1 flex-col bg-[#111318] font-mono text-[12.5px]">
                        <div className="flex items-center justify-between bg-[#E6E9EF] px-3 py-1 text-[11px] font-semibold text-[#111318]">
                          <span>GNU nano 7.2</span>
                          <span className="truncate px-2">{activeEditor.path}</span>
                          <span>Önizleme</span>
                        </div>
                        <textarea
                          autoFocus
                          value={editorText}
                          onChange={(e) => setEditorText(e.target.value)}
                          onKeyDown={handleEditorKeyDown}
                          className="min-h-0 flex-1 resize-none bg-[#111318] p-3 text-[#F1F4F9] outline-none caret-[#2F80ED]"
                          spellCheck={false}
                        />
                        {editorStatus && (
                          <div className="bg-[#1C222D] px-3 py-1 text-center text-[11px] text-[#5FD39E]">
                            {editorStatus}
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#1B1F28] px-3 py-1.5 text-[11px]">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onSaveEditor(activeEditor.path, editorText);
                                setEditorStatus(`[ ${editorText.split('\n').length} satır yazıldı ]`);
                              }}
                              className="rounded bg-[#2F80ED] px-2.5 py-1 font-medium text-white hover:bg-[#256FD1]"
                            >
                              ^O Kaydet
                            </button>
                            <button
                              type="button"
                              onClick={() => onCloseEditor(activeEditor.path)}
                              className="rounded bg-[#2B3344] px-2.5 py-1 font-medium text-[#E6E9EF] hover:bg-[#3A4358]"
                            >
                              ^X Çık
                            </button>
                          </div>
                          <span className="text-[#8C95A6] tabular-nums">{editorText.split('\n').length} satır</span>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#17131B]/95 font-mono text-[12.5px] leading-relaxed"
                        onClick={() => inputRef.current?.focus()}
                      >
                        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
                          {lines.map((line) => (
                            <div key={line.id} className={`whitespace-pre-wrap break-words ${toneClass(line.tone)}`}>
                              {line.text}
                            </div>
                          ))}
                          {vm.status === 'running' && (
                            <div className="mt-1 flex items-center gap-1.5">
                              <span className="text-[#5FD39E] whitespace-nowrap">
                                ubuntu@{vm.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')}:
                              </span>
                              <span className="text-[#60A5FA] whitespace-nowrap">{displayCwd}$</span>
                              <input
                                ref={inputRef}
                                type="text"
                                value={commandInput}
                                onChange={(e) => setCommandInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                className="min-w-0 flex-1 bg-transparent text-[#F1F4F9] outline-none caret-[#2F80ED]"
                                spellCheck={false}
                                autoComplete="off"
                                aria-label="Terminal komutu"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  )}

                  {activeDesktopWindow === 'files' && (
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 text-sm text-[#D7DCE6]">
                      <div className="mb-3 flex items-center justify-between text-xs text-[#8C95A6]">
                        <span>Dizin: /home/ubuntu</span>
                        <span>{homeFiles.length} dosya</span>
                      </div>
                      <ul className="divide-y divide-white/10">
                        {homeFiles.map((filePath) => (
                          <li key={filePath} className="flex items-center justify-between py-2.5">
                            <span className="font-mono text-xs text-[#E6E9EF]">{filePath.replace('/home/ubuntu/', '')}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveDesktopWindow('terminal');
                                submitCommand(`cat ${filePath}`);
                              }}
                              className="text-xs font-medium text-[#60A5FA] hover:underline"
                            >
                              Uçbirimde Oku
                            </button>
                          </li>
                        ))}
                        {vm.attachedISO && (
                          <li className="flex items-center justify-between py-2.5">
                            <span className="flex items-center gap-2 font-mono text-xs text-[#F59A73]">
                              <HardDrive className="h-3.5 w-3.5" />
                              /mnt/iso/{vm.attachedISO.fileName}
                            </span>
                            <span className="font-mono text-xs text-[#9AA3B5] tabular-nums">
                              {formatBytes(vm.attachedISO.fileSizeBytes)}
                            </span>
                          </li>
                        )}
                      </ul>
                    </div>
                  )}

                  {activeDesktopWindow === 'system' && (
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 text-sm text-[#D7DCE6]">
                      <dl className="divide-y divide-white/10">
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="text-[#8C95A6]">İşletim Sistemi</dt>
                          <dd className="font-medium text-[#F1F4F9]">{vm.osLabel}</dd>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="text-[#8C95A6]">Mimari &amp; Makine</dt>
                          <dd className="font-mono text-xs text-[#F1F4F9]">{vm.arch} · {vm.machine}</dd>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="text-[#8C95A6]">İşlemci</dt>
                          <dd className="font-mono text-xs tabular-nums text-[#F1F4F9]">{vm.cpuCores} × {vm.cpuModel}</dd>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="text-[#8C95A6]">Bellek</dt>
                          <dd className="font-mono text-xs tabular-nums text-[#F1F4F9]">{vm.memoryUsedMB} MB / {vm.ramMB} MB</dd>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="text-[#8C95A6]">Grafik Kartı</dt>
                          <dd className="font-mono text-xs text-[#F1F4F9]">{vm.gpu} ({vm.resolution})</dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0B0D12] pt-14 font-mono text-[13px] leading-relaxed"
            onClick={() => inputRef.current?.focus()}
          >
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
              {lines.map((line) => (
                <div key={line.id} className={`whitespace-pre-wrap break-words ${toneClass(line.tone)}`}>
                  {line.text}
                </div>
              ))}

              {vm.status === 'running' && (
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="text-[#5FD39E] whitespace-nowrap">
                    ubuntu@{vm.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')}:
                  </span>
                  <span className="text-[#60A5FA] whitespace-nowrap">{displayCwd}$</span>
                  <input
                    ref={inputRef}
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="min-w-0 flex-1 bg-transparent text-[#F1F4F9] outline-none caret-[#2F80ED]"
                    spellCheck={false}
                    autoComplete="off"
                    aria-label="Seri konsol komutu"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {showKeyboardBar && (
          <div className="flex items-center justify-between gap-2 overflow-x-auto border-t border-[#232833] bg-[#13161C] px-3 py-1.5">
            <div className="flex items-center gap-1.5">
              {[
                { label: 'help', cmd: 'help' },
                { label: 'uname -a', cmd: 'uname -a' },
                { label: 'lsblk', cmd: 'lsblk' },
                { label: 'iso-info', cmd: 'iso-info' },
                { label: 'jit-status', cmd: 'jit-status' },
                { label: 'nano README.txt', cmd: 'nano README.txt' },
                { label: 'clear', cmd: 'clear' },
              ].map((shortcut) => (
                <button
                  key={shortcut.label}
                  type="button"
                  onClick={() => submitCommand(shortcut.cmd)}
                  className="rounded-md bg-[#1D222C] px-2.5 py-1 font-mono text-[11px] text-[#C8D0DD] transition-colors hover:bg-[#2A3140] hover:text-white whitespace-nowrap shrink-0"
                >
                  {shortcut.label}
                </button>
              ))}
            </div>
            <span className="hidden font-mono text-[11px] text-[#788296] tabular-nums xl:inline whitespace-nowrap shrink-0">
              {vm.status === 'paused' ? 'Duraklatıldı' : `Açık: ${formatUptime(vm.uptimeSeconds)} · CPU ${vm.cpuUsagePercent}%`}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
