import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Square,
  Pause,
  RotateCcw,
  Disc,
  Monitor,
  Terminal,
  Folder,
  Cpu,
  HardDrive,
  Volume2,
  VolumeX,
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
  onToggleAudioKeepAlive,
}: VMConsoleViewportProps) {
  const [commandInput, setCommandInput] = useState('');
  const [editorText, setEditorText] = useState('');
  const [editorStatus, setEditorStatus] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [activeDesktopWindow, setActiveDesktopWindow] = useState<'terminal' | 'files' | 'system'>('terminal');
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

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232833] bg-[#13161C] px-4 py-2.5">
        <div className="flex items-center gap-2">
          {vm.status === 'stopped' ? (
            <button
              type="button"
              onClick={onStart}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F80ED] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#256FD1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80ED] whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Başlat
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onPauseToggle}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#232833] px-3 py-2 text-xs font-medium text-[#E6E9EF] transition-colors hover:bg-[#2D3442] whitespace-nowrap shrink-0"
              >
                {vm.status === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {vm.status === 'paused' ? 'Devam Et' : 'Duraklat'}
              </button>
              <button
                type="button"
                onClick={onReboot}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#232833] px-3 py-2 text-xs font-medium text-[#E6E9EF] transition-colors hover:bg-[#2D3442] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Yeniden Başlat
              </button>
              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3A1F24] px-3 py-2 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#4B262C] whitespace-nowrap shrink-0"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Kapat
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onPickISO}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3340] bg-transparent px-3 py-2 text-xs font-medium text-[#D7DCE6] transition-colors hover:bg-[#1D222C] whitespace-nowrap shrink-0"
          >
            <Disc className="h-3.5 w-3.5" />
            {vm.attachedISO ? 'ISO Değiştir' : 'ISO Seç'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg bg-[#1C2029] p-0.5">
            <button
              type="button"
              onClick={() => onDisplayModeChange('graphical')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                vm.activeDisplay === 'graphical'
                  ? 'bg-[#2C3342] text-white'
                  : 'text-[#8C95A6] hover:text-[#E6E9EF]'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              Grafik Ekran
            </button>
            <button
              type="button"
              onClick={() => onDisplayModeChange('console')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                vm.activeDisplay === 'console'
                  ? 'bg-[#2C3342] text-white'
                  : 'text-[#8C95A6] hover:text-[#E6E9EF]'
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
              Seri Konsol
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleAudioKeepAlive}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              audioKeepAliveActive
                ? 'border-[#2D6A4F] bg-[#163026] text-[#5FD39E]'
                : 'border-[#2C3340] text-[#8C95A6] hover:text-[#E6E9EF]'
            }`}
            title="iOS arka plan sessiz ses döngüsünü tarayıcıda test et"
          >
            {audioKeepAliveActive ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Arka Plan
          </button>
        </div>
      </div>

      {/* Main Viewport Area */}
      <div className="relative flex min-h-[460px] flex-1 flex-col bg-[#0A0C10] lg:min-h-0 lg:overflow-hidden">
        {vm.status === 'stopped' ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-12 text-center">
            <div
              className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-bold text-white"
              style={{ backgroundColor: vm.accentHex }}
            >
              {vm.isPreinstalled ? 'U' : <Monitor className="h-8 w-8" />}
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-[#F1F4F9]">
              {vm.name}
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-[#8C95A6]">
              {vm.osLabel} · {vm.arch} · {vm.cpuCores} vCPU · {(vm.ramMB / 1024).toFixed(vm.ramMB % 1024 === 0 ? 0 : 1)} GB RAM
            </p>
            <p className="mt-1 text-xs text-[#788296]">
              JIT: {vm.jitEngine === 'tcg-jit' ? `TCG ${vm.jitCacheMB} MB` : 'TCI Modu'} · Ekran: {vm.gpu} ({vm.resolution}) · Arka Plan: {vm.backgroundMode === 'audio-pip' ? 'Ses + PiP' : vm.backgroundMode === 'audio-only' ? 'Ses' : 'Kapalı'}
            </p>
            {vm.attachedISO && (
              <p className="mt-2 font-mono text-xs text-[#F59A73]">
                Takılı Kalıp: {vm.attachedISO.fileName} ({formatBytes(vm.attachedISO.fileSizeBytes)}) · {vm.attachedISO.formatLabel}
              </p>
            )}
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={onStart}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2F80ED] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#256FD1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80ED]"
              >
                <Play className="h-4 w-4 fill-current" />
                Sanal Makineyi Başlat
              </button>
              <button
                type="button"
                onClick={onPickISO}
                className="inline-flex items-center gap-2 rounded-lg border border-[#2C3340] px-4 py-2.5 text-sm font-medium text-[#D7DCE6] transition-colors hover:bg-[#1A1F29]"
              >
                <Disc className="h-4 w-4" />
                Gerçek ISO Bağla
              </button>
            </div>
            <p className="mt-6 max-w-lg text-xs text-[#6B7485]">
              Tarayıcı görünümü QemuPocket iOS deneyiminin etkileşimli önizlemesidir. Gerçek ARM64/x86_64 ISO önyükleme ve CS_DEBUGGED JIT için sağdaki <strong className="text-[#9AA3B5]">GitHub IPA</strong> sekmesinden Xcode projesini indirip GitHub Actions ile .ipa derleyin.
            </p>
          </div>
        ) : vm.activeDisplay === 'graphical' ? (
          /* Graphical Display Mode (VirtIO-GPU Desktop) */
          <div
            className="relative flex flex-1 flex-col overflow-hidden bg-[#1D1622]"
            style={{
              backgroundImage: `linear-gradient(180deg, rgba(16,13,20,0.45) 0%, rgba(16,13,20,0.28) 100%), url("${WALLPAPER_URL}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            {/* Ubuntu Top Desktop Panel */}
            <div className="flex h-8 shrink-0 items-center justify-between bg-[#0E0D12]/85 px-4 text-xs text-[#E6E9EF] backdrop-blur-sm">
              <div className="flex items-center gap-4">
                <span className="font-semibold">Aktiviteler</span>
                <span className="text-[#B8BCC9]">{vm.name} · Ubuntu 24.04.2 LTS</span>
              </div>
              <div className="font-mono text-[11px] tabular-nums text-[#D7DCE6]">
                CPU {vm.cpuUsagePercent}% · RAM {vm.memoryUsedMB}/{vm.ramMB} MB · {formatUptime(vm.uptimeSeconds)}
              </div>
            </div>

            <div className="flex flex-1 overflow-hidden">
              {/* Minimal Ubuntu Dock */}
              <div className="flex w-13 shrink-0 flex-col items-center gap-2 border-r border-white/10 bg-[#0E0D12]/70 py-3 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setActiveDesktopWindow('terminal')}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                    activeDesktopWindow === 'terminal'
                      ? 'bg-[#E95420] text-white'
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
                      ? 'bg-[#E95420] text-white'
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
                      ? 'bg-[#E95420] text-white'
                      : 'bg-white/10 text-[#D7DCE6] hover:bg-white/20'
                  }`}
                  title="Sistem Bilgisi"
                >
                  <Cpu className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onPickISO}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-[#D7DCE6] transition-colors hover:bg-white/20"
                  title="ISO Bağla"
                >
                  <Disc className="h-4 w-4" />
                </button>
              </div>

              {/* Active Floating Desktop Window */}
              <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3 sm:p-6">
                <div className="flex h-full max-h-[540px] min-h-[340px] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#1B1D24]/95 shadow-2xl backdrop-blur-md">
                  <div className="flex items-center justify-between border-b border-white/10 bg-[#252831] px-4 py-2 text-xs text-[#E6E9EF]">
                    <span className="font-medium">
                      {activeDesktopWindow === 'terminal'
                        ? `ubuntu@${vm.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')}: ${displayCwd}`
                        : activeDesktopWindow === 'files'
                          ? 'Dosyalar — /home/ubuntu'
                          : 'Sistem Bilgisi — VirtIO-GPU'}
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
                          className="min-h-0 flex-1 resize-none bg-[#111318] p-3 text-[#F1F4F9] outline-none caret-[#E95420]"
                          spellCheck={false}
                          aria-label="nano metin düzenleyici"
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
                                className="min-w-0 flex-1 bg-transparent text-[#F1F4F9] outline-none caret-[#E95420]"
                                spellCheck={false}
                                autoComplete="off"
                                aria-label="Ubuntu terminal komutu"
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
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="text-[#8C95A6]">JIT Motoru</dt>
                          <dd className="font-mono text-xs text-[#5FD39E]">
                            {vm.jitEngine === 'tcg-jit' ? `TCG JIT (${vm.jitCacheMB} MB TB)` : 'TCI Güvenli Mod'}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="text-[#8C95A6]">Takılı ISO</dt>
                          <dd className="font-mono text-xs text-[#F59A73]">
                            {vm.attachedISO ? `${vm.attachedISO.fileName} (${vm.attachedISO.volumeId})` : 'Yok'}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Serial Console (TTY) Mode */
          activeEditor ? (
            <div className="flex min-h-0 flex-1 flex-col bg-[#0B0D12] font-mono text-[13px]">
              <div className="flex items-center justify-between bg-[#E6E9EF] px-4 py-1.5 text-xs font-semibold text-[#111318]">
                <span>GNU nano 7.2</span>
                <span className="truncate px-2">{activeEditor.path}</span>
                <span>Web Önizleme</span>
              </div>
              <textarea
                autoFocus
                value={editorText}
                onChange={(e) => setEditorText(e.target.value)}
                onKeyDown={handleEditorKeyDown}
                className="min-h-0 flex-1 resize-none bg-[#0B0D12] p-4 text-[#F1F4F9] outline-none caret-[#2F80ED]"
                spellCheck={false}
                aria-label="Seri konsol nano düzenleyici"
              />
              {editorStatus && (
                <div className="bg-[#162033] px-4 py-1 text-center text-xs text-[#5FD39E]">
                  {editorStatus}
                </div>
              )}
              <div className="flex items-center justify-between gap-2 border-t border-[#232833] bg-[#13161C] px-4 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveEditor(activeEditor.path, editorText);
                      setEditorStatus(`[ ${editorText.split('\n').length} satır yazıldı ]`);
                    }}
                    className="rounded-md bg-[#2F80ED] px-3 py-1 font-medium text-white hover:bg-[#256FD1]"
                  >
                    ^O Kaydet
                  </button>
                  <button
                    type="button"
                    onClick={() => onCloseEditor(activeEditor.path)}
                    className="rounded-md bg-[#232833] px-3 py-1 font-medium text-[#E6E9EF] hover:bg-[#313847]"
                  >
                    ^X Çık
                  </button>
                </div>
                <span className="text-[#8C95A6] tabular-nums">{editorText.split('\n').length} satır</span>
              </div>
            </div>
          ) : (
            <div
              className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0B0D12] font-mono text-[13px] leading-relaxed"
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
          )
        )}

        {/* iOS-style Special Keyboard Shortcut Strip when running or paused */}
        {(vm.status === 'running' || vm.status === 'paused') && (
          <div className="flex items-center justify-between gap-2 overflow-x-auto border-t border-[#232833] bg-[#13161C] px-3 py-1.5">
            <div className="flex items-center gap-1.5">
              {[
                { label: 'nano README.txt', cmd: 'nano README.txt' },
                { label: 'help', cmd: 'help' },
                { label: 'uname -a', cmd: 'uname -a' },
                { label: 'lsb_release -a', cmd: 'lsb_release -a' },
                { label: 'free -h', cmd: 'free -h' },
                { label: 'lsblk', cmd: 'lsblk' },
                { label: 'iso-info', cmd: 'iso-info' },
                { label: 'jit-status', cmd: 'jit-status' },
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
