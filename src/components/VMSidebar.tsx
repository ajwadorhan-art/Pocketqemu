import { Plus, Monitor, Trash2, Copy } from 'lucide-react';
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

const STATUS_LABELS: Record<VirtualMachine['status'], string> = {
  stopped: 'Kapalı',
  booting: 'Başlatılıyor',
  running: 'Çalışıyor',
  paused: 'Duraklatıldı',
};

const STATUS_TEXT_CLASS: Record<VirtualMachine['status'], string> = {
  stopped: 'text-[#8C95A6]',
  booting: 'text-[#E5A93C]',
  running: 'text-[#4CC38A]',
  paused: 'text-[#E5A93C]',
};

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
    <aside className="flex w-full shrink-0 flex-col border-b border-[#232833] bg-[#13161C] lg:min-h-0 lg:w-[272px] lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between border-b border-[#232833] px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/qemupocket-icon.png"
            alt="QemuPocket"
            className="h-7 w-7 shrink-0 rounded-lg border border-white/10 object-cover"
          />
          <span className="text-[15px] font-semibold tracking-tight text-[#F1F4F9] whitespace-nowrap shrink-0">
            QemuPocket
          </span>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F242E] px-2.5 py-1.5 text-xs font-medium text-[#E6E9EF] transition-colors hover:bg-[#2A3140] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80ED] whitespace-nowrap shrink-0"
          title="Yeni Sanal Makine Oluştur"
        >
          <Plus className="h-3.5 w-3.5" />
          Yeni VM
        </button>
      </div>

      <div className="max-h-52 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3 lg:max-h-none">
        <div className="mb-2 px-2 text-xs font-medium text-[#8C95A6]">
          Sanal Makineler ({vms.length})
        </div>

        <ul className="space-y-1">
          {vms.map((vm) => {
            const isSelected = vm.id === selectedId;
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
                  className={`group flex cursor-pointer items-start gap-3 rounded-lg px-2.5 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F80ED] ${
                    isSelected
                      ? 'bg-[#202632] text-white'
                      : 'text-[#C8D0DD] hover:bg-[#191D26]'
                  }`}
                >
                  <div
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-white"
                    style={{ backgroundColor: vm.accentHex }}
                    aria-hidden="true"
                  >
                    <Monitor className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold leading-tight text-[#F1F4F9]">
                        {vm.name}
                      </span>
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${STATUS_TEXT_CLASS[vm.status]}`}
                      >
                        {STATUS_LABELS[vm.status]}
                      </span>
                    </div>

                    <p className="mt-0.5 truncate text-xs text-[#8C95A6]">
                      {vm.osLabel}
                    </p>

                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-[#788296] tabular-nums">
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
                          className="rounded p-1 text-[#8C95A6] hover:bg-[#2B3344] hover:text-white"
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
                          className="rounded p-1 text-[#8C95A6] hover:bg-[#3A1F24] hover:text-[#F87171]"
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
      </div>

      <div className="border-t border-[#232833] px-4 py-3 text-xs text-[#8C95A6]">
        <div className="flex items-center justify-between">
          <span>Arka Plan Ses</span>
          <span className={audioKeepAliveActive ? 'text-[#4CC38A] font-medium' : 'text-[#8C95A6]'}>
            {audioKeepAliveActive ? 'Aktif' : 'Beklemede'}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between font-mono text-[11px] tabular-nums">
          <span>Hedef</span>
          <span className="text-[#C8D0DD]">iOS 16+ · ARM64</span>
        </div>
      </div>
    </aside>
  );
}
