import { Plus, Apple, LayoutGrid, Terminal, Play, Pause, Trash2, Copy } from 'lucide-react';
import { VirtualMachine } from '../types/vm';
import { formatUptime } from '../utils/ubuntuShell';

interface VMSidebarProps {
  vms: VirtualMachine[];
  selectedId: string;
  onSelect: (id: string) => void;
  onCreateNew: () => void;
  onClone: (id: string) => void;
  onDelete: (id: string) => void;
  audioKeepAliveActive: boolean;
}

function OSIcon({ osFamily }: { osFamily: VirtualMachine['osFamily'] }) {
  if (osFamily === 'macos') return <Apple className="h-4 w-4" />;
  if (osFamily === 'windows') return <LayoutGrid className="h-4 w-4" />;
  return <Terminal className="h-4 w-4" />;
}

export function VMSidebar({
  vms,
  selectedId,
  onSelect,
  onCreateNew,
  onClone,
  onDelete,
  audioKeepAliveActive,
}: VMSidebarProps) {
  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-[#222732] bg-[#14171E] lg:min-h-0 lg:w-[276px] lg:border-b-0 lg:border-r">
      {/* UTM Top Sidebar Title & + Button */}
      <div className="flex items-center justify-between border-b border-[#222732] px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/qemupocket-icon.png"
            alt="QemuPocket"
            className="h-7 w-7 shrink-0 rounded-lg border border-white/10 object-cover"
          />
          <span className="truncate text-[15px] font-semibold tracking-tight text-[#F3F5F9] whitespace-nowrap shrink-0">
            UTM · QemuPocket
          </span>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#202531] text-[#E6E9EF] transition-colors hover:bg-[#2C3344] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80ED] shrink-0"
          title="Yeni Sanal Makine Oluştur"
          aria-label="Yeni Sanal Makine Oluştur"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {/* UTM Sidebar VM List */}
      <div className="max-h-56 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-3 lg:max-h-none">
        <div className="mb-2 px-2 text-[11px] font-semibold text-[#8A93A5]">
          Sanal Makineler ({vms.length})
        </div>

        {vms.length === 0 ? (
          <div className="px-2 py-4 text-xs text-[#6E7789]">
            Henüz sanal makine eklenmedi.
          </div>
        ) : (
          <ul className="space-y-1">
            {vms.map((vm) => {
              const isSelected = vm.id === selectedId;
              const isActive = vm.status === 'running' || vm.status === 'booting';
              const isPaused = vm.status === 'paused';
              return (
                <li key={vm.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelect(vm.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelect(vm.id);
                      }
                    }}
                    className={`group flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80ED] ${
                      isSelected
                        ? 'bg-[#252B38] text-white'
                        : 'text-[#C8D0DD] hover:bg-[#1B1F29]'
                    }`}
                  >
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: vm.accentHex }}
                      aria-hidden="true"
                    >
                      <OSIcon osFamily={vm.osFamily} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-sm font-semibold leading-tight text-[#F3F5F9]">
                          {vm.name}
                        </span>
                        {isActive && (
                          <Play className="h-3.5 w-3.5 shrink-0 fill-[#4CC38A] text-[#4CC38A]" aria-label="Çalışıyor" />
                        )}
                        {isPaused && (
                          <Pause className="h-3.5 w-3.5 shrink-0 fill-[#E5A93C] text-[#E5A93C]" aria-label="Duraklatıldı" />
                        )}
                      </div>

                      <p className="mt-0.5 truncate text-xs text-[#8A93A5]">
                        {vm.osLabel}
                      </p>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-[#70798C] tabular-nums">
                          {vm.arch} · {(vm.ramMB / 1024).toFixed(vm.ramMB % 1024 === 0 ? 0 : 1)} GB
                          {vm.status === 'running' ? ` · ${formatUptime(vm.uptimeSeconds)}` : ''}
                        </span>

                        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onClone(vm.id);
                            }}
                            className="rounded p-1 text-[#8A93A5] hover:bg-[#31394A] hover:text-white"
                            title="Kopyala"
                            aria-label={`${vm.name} kopyala`}
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(vm.id);
                            }}
                            className="rounded p-1 text-[#8A93A5] hover:bg-[#3E2228] hover:text-[#F87171]"
                            title="Sil"
                            aria-label={`${vm.name} sil`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Bottom UTM Info Footer (Clean Unboxed Text) */}
      <div className="border-t border-[#222732] px-4 py-3 text-xs text-[#8A93A5]">
        <div className="flex items-center justify-between">
          <span>Arka Plan Ses</span>
          <span className={audioKeepAliveActive ? 'font-medium text-[#4CC38A]' : 'text-[#8A93A5]'}>
            {audioKeepAliveActive ? 'Aktif' : 'Hazır'}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between font-mono text-[11px] tabular-nums">
          <span>Motor</span>
          <span className="text-[#C8D0DD]">TCG JIT / TCI · iOS 16+</span>
        </div>
      </div>
    </aside>
  );
}
