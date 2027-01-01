import { useState } from 'react';
import JSZip from 'jszip';
import { Download, Copy, Check, FileCode } from 'lucide-react';
import { IOS_PROJECT_FILES } from '../data/iosProjectFiles';

export function GitHubIPAPanel() {
  const [selectedPath, setSelectedPath] = useState(IOS_PROJECT_FILES[0].path);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  const activeFile = IOS_PROJECT_FILES.find((f) => f.path === selectedPath) || IOS_PROJECT_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleDownloadZip = async () => {
    setExporting(true);
    try {
      const zip = new JSZip();
      for (const file of IOS_PROJECT_FILES) {
        zip.file(file.path, file.content);
      }
      try {
        const iconRes = await fetch('/qemupocket-icon.png');
        if (iconRes.ok) {
          const iconBytes = await iconRes.arrayBuffer();
          zip.file('Resources/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png', iconBytes);
        }
      } catch {
        // ignore icon fetch failure
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'QemuPocket-iOS-GitHub-IPA.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#232833] bg-[#13161C] px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-[#F1F4F9]">GitHub Actions iOS IPA Projesi</h2>
          <p className="mt-0.5 text-xs text-[#8C95A6]">
            UTM QEMU iOS frameworkleri (<span className="font-mono text-[#C8D0DD]">aarch64</span>, <span className="font-mono text-[#C8D0DD]">x86_64</span>, <span className="font-mono text-[#C8D0DD]">ppc/ppc64</span>), canlı QMP ekranı, seri konsol, <span className="font-mono text-[#C8D0DD]">OVMF_CODE.fd</span> ve uygulama ikonu dahil — dahili ISO yoktur ({IOS_PROJECT_FILES.length} dosya).
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={exporting}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2F80ED] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#256FD1] disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          {exporting ? 'Paketleniyor...' : 'GitHub Projesini .ZIP İndir'}
        </button>
      </div>

      {/* 3-Step Guide Strip */}
      <div className="grid grid-cols-1 divide-y divide-[#232833] border-b border-[#232833] bg-[#0F1218] text-xs md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="px-5 py-3">
          <div className="font-semibold text-[#F1F4F9]">1. Depo Dosyaları Hazır</div>
          <p className="mt-0.5 text-[#8C95A6]">
            <span className="font-mono text-[#C8D0DD]">.github/workflows/build-ipa.yml</span>, <span className="font-mono text-[#C8D0DD]">Sources/</span> ve <span className="font-mono text-[#C8D0DD]">scripts/</span> doğrudan ana dizindedir (AI Studio GitHub Sync ile direkt eşitlenir).
          </p>
        </div>
        <div className="px-5 py-3">
          <div className="font-semibold text-[#F1F4F9]">2. Hafif .IPA Üret</div>
          <p className="mt-0.5 text-[#8C95A6]">
            <span className="font-mono text-[#C8D0DD]">macos-latest</span> (macOS 15+) koşucusu yalnızca QEMU frameworklerini ve UEFI firmware dosyalarını derleyip <span className="font-mono text-[#C8D0DD]">QemuPocket-unsigned.ipa</span> üretir (dahili ISO gömülmez).
          </p>
        </div>
        <div className="px-5 py-3">
          <div className="font-semibold text-[#F1F4F9]">3. Yükle ve Kendi ISO'nu Seç</div>
          <p className="mt-0.5 text-[#8C95A6]">
            TrollStore veya SideStore + AltJIT / StikDebug ile kurup istediğiniz ISO, DMG, IMG veya QCOW2 kalıbını Dosyalar'dan bağlayın.
          </p>
        </div>
      </div>

      {/* File Explorer + Code Viewer */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row md:overflow-hidden">
        <div className="max-h-56 w-full shrink-0 overflow-y-auto overscroll-contain border-b border-[#232833] bg-[#11141A] p-2 md:max-h-none md:min-h-0 md:w-[290px] md:border-b-0 md:border-r">
          <ul className="space-y-0.5">
            {IOS_PROJECT_FILES.map((file) => {
              const active = file.path === activeFile.path;
              return (
                <li key={file.path}>
                  <button
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'bg-[#202632] text-white'
                        : 'text-[#9AA3B5] hover:bg-[#181C24] hover:text-[#E6E9EF]'
                    }`}
                  >
                    <FileCode className="h-3.5 w-3.5 shrink-0 text-[#788296]" />
                    <span className="truncate font-mono text-[11.5px]">{file.path}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex min-h-[420px] flex-1 flex-col bg-[#0B0D12] md:min-h-0 md:overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-[#232833] px-4 py-2.5">
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-medium text-[#F1F4F9]">
                {activeFile.path}
              </div>
              <p className="truncate text-[11px] text-[#8C95A6]">{activeFile.description}</p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3340] px-2.5 py-1.5 text-xs font-medium text-[#D7DCE6] hover:bg-[#1D222C] whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#5FD39E]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
          </div>
          <pre className="min-h-0 flex-1 overflow-auto overscroll-contain p-4 font-mono text-[12px] leading-relaxed text-[#D7DCE6]">
            {activeFile.content}
          </pre>
        </div>
      </div>
    </div>
  );
}
