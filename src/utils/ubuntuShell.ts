import { TerminalLine, VirtualMachine } from '../types/vm';
import { formatBytes } from './isoParser';

export interface EditorRequest {
  path: string;
  content: string;
}

export interface ShellResult {
  lines: TerminalLine[];
  newCwd?: string;
  clear?: boolean;
  switchToGraphical?: boolean;
  openEditor?: EditorRequest;
}

export interface VirtualFS {
  files: Record<string, string>;
  dirs: string[];
}

export function createInitialFS(vm: VirtualMachine): VirtualFS {
  return {
    dirs: ['/home', '/home/ubuntu', '/home/ubuntu/projects', '/etc', '/var/log', '/mnt/iso'],
    files: {
      '/home/ubuntu/README.txt': [
        `QemuPocket — ${vm.name} (${vm.osLabel})`,
        `Mimari: ${vm.arch} · CPU: ${vm.cpuCores}x ${vm.cpuModel} · RAM: ${vm.ramMB} MB`,
        `JIT Motoru: ${vm.jitEngine === 'tcg-jit' ? `TCG Çok Çekirdek (${vm.jitCacheMB} MB)` : 'TCI Güvenli Mod'}`,
        '',
        'NOT: Bu tarayıcı konsolu QemuPocket iOS arayüzünün etkileşimli önizlemesidir.',
        'Gerçek Linux çekirdeği ve QEMU/JIT yürütmesi yalnızca GitHub IPA projesindeki',
        'iOS uygulamasında (qemu-system-aarch64.xcframework bağlıyken) çalışır.',
      ].join('\n'),
      '/home/ubuntu/projects/hello.sh': '#!/usr/bin/env bash\necho "Merhaba Ubuntu 24.04.2 LTS Server!"\n',
      '/etc/os-release': [
        'PRETTY_NAME="Ubuntu 24.04.2 LTS"',
        'NAME="Ubuntu"',
        'VERSION_ID="24.04"',
        'VERSION="24.04.2 LTS (Noble Numbat)"',
        'VERSION_CODENAME=noble',
        'ID=ubuntu',
        'HOME_URL="https://www.ubuntu.com/"',
      ].join('\n'),
      '/etc/hostname': vm.name.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
      '/var/log/qemupocket-boot.log': [
        `[    0.000000] Booting Linux on physical CPU 0x0 (${vm.arch})`,
        `[    0.042110] Machine model: QEMU ${vm.machine}`,
        `[    0.318400] Memory: ${vm.ramMB * 1024}K available`,
        `[    0.912040] virtio_gpu: fb0 initialized (${vm.resolution})`,
        `[    1.402190] cloud-init: Ubuntu user configured (ubuntu/ubuntu)`,
      ].join('\n'),
    },
  };
}

function makeLine(text: string, tone: TerminalLine['tone'] = 'default'): TerminalLine {
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text, tone };
}

export function normalizePath(cwd: string, target: string): string {
  if (!target || target === '~') return '/home/ubuntu';
  const raw = target.startsWith('/') ? target : target.startsWith('~/') ? `/home/ubuntu/${target.slice(2)}` : `${cwd}/${target}`;
  const parts = raw.split('/').filter(Boolean);
  const stack: string[] = [];
  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return `/${stack.join('/')}`;
}

export function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const AVAILABLE_COMMANDS = [
  'help', 'clear', 'ls', 'cd', 'pwd', 'cat', 'nano', 'vi', 'mkdir', 'touch', 'rm', 'cp', 'mv',
  'echo', 'head', 'tail', 'wc', 'grep', 'whoami', 'hostname', 'date', 'env', 'uname',
  'lsb_release', 'lscpu', 'free', 'df', 'lsblk', 'ip', 'ps', 'uptime', 'dmesg', 'systemctl',
  'apt', 'sudo', 'startx', 'jit-status', 'bg-status', 'iso-info',
];

export function executeShellCommand(
  input: string,
  cwd: string,
  vm: VirtualMachine,
  fs: VirtualFS,
  audioKeepAliveActive: boolean
): ShellResult {
  const trimmed = input.trim();
  if (!trimmed) return { lines: [] };

  const tokens = trimmed.split(/\s+/);
  const cmd = tokens[0] === 'sudo' && tokens.length > 1 ? tokens[1] : tokens[0];
  const args = tokens[0] === 'sudo' && tokens.length > 1 ? tokens.slice(2) : tokens.slice(1);

  if (cmd === 'clear') return { lines: [], clear: true };

  if (cmd === 'help') {
    return {
      lines: [
        makeLine('Bu tarayıcı konsolu etkileşimli bir önizlemedir (gerçek QEMU değildir).', 'warn'),
        makeLine('Desteklenen önizleme komutları:', 'accent'),
        makeLine('  Dosya/Editör: ls, cd, pwd, cat, nano, mkdir, touch, rm, cp, mv, echo, head, tail, wc, grep'),
        makeLine('  Sistem      : uname -a, lsb_release -a, lscpu, free -h, df -h, lsblk, uptime, date, env, dmesg'),
        makeLine('  Ağ & Servis : ip addr, ps aux, systemctl status, apt update / install'),
        makeLine('  QemuPocket  : jit-status, bg-status, iso-info, startx, clear'),
      ],
    };
  }

  if (cmd === 'nano' || cmd === 'vi') {
    const targetName = args[0] || 'untitled.txt';
    const dest = normalizePath(cwd, targetName);
    const existing = fs.files[dest] ?? '';
    return {
      lines: [makeLine(`GNU nano 7.2 açılıyor: ${dest}`, 'muted')],
      openEditor: { path: dest, content: existing },
    };
  }

  if (cmd === 'pwd') return { lines: [makeLine(cwd)] };
  if (cmd === 'whoami') return { lines: [makeLine(tokens[0] === 'sudo' ? 'root' : 'ubuntu')] };
  if (cmd === 'hostname') return { lines: [makeLine(vm.name.toLowerCase().replace(/[^a-z0-9-]/g, '-'))] };
  if (cmd === 'date') return { lines: [makeLine(new Date().toString())] };
  if (cmd === 'env') {
    return {
      lines: [
        makeLine('USER=ubuntu'),
        makeLine(`HOME=/home/ubuntu`),
        makeLine(`PWD=${cwd}`),
        makeLine('SHELL=/bin/bash'),
        makeLine('TERM=xterm-256color'),
        makeLine(`LANG=tr_TR.UTF-8`),
      ],
    };
  }

  if (cmd === 'echo') {
    const body = tokens[0] === 'sudo' ? args.join(' ') : trimmed.slice(4).trim();
    const redirMatch = body.match(/^(.*?)\s*>\s*(\S+)$/);
    if (redirMatch) {
      const content = redirMatch[1].replace(/^["']|["']$/g, '');
      const dest = normalizePath(cwd, redirMatch[2]);
      fs.files[dest] = `${content}\n`;
      return { lines: [] };
    }
    return { lines: [makeLine(body.replace(/^["']|["']$/g, ''))] };
  }

  if (cmd === 'cd') {
    const next = normalizePath(cwd, args[0] || '~');
    if (fs.dirs.includes(next)) return { lines: [], newCwd: next };
    return { lines: [makeLine(`bash: cd: ${args[0]}: Böyle bir dosya ya da dizin yok`, 'error')] };
  }

  if (cmd === 'mkdir') {
    if (!args[0]) return { lines: [makeLine('mkdir: eksik hedef', 'error')] };
    const next = normalizePath(cwd, args[0]);
    if (!fs.dirs.includes(next)) fs.dirs.push(next);
    return { lines: [] };
  }

  if (cmd === 'touch') {
    if (!args[0]) return { lines: [makeLine('touch: eksik dosya adı', 'error')] };
    const dest = normalizePath(cwd, args[0]);
    if (!(dest in fs.files)) fs.files[dest] = '';
    return { lines: [] };
  }

  if (cmd === 'rm') {
    const targetArg = args.find((a) => !a.startsWith('-'));
    if (!targetArg) return { lines: [makeLine('rm: dosya adı belirtin', 'error')] };
    const target = normalizePath(cwd, targetArg);
    if (target in fs.files) {
      delete fs.files[target];
      return { lines: [] };
    }
    const dirIdx = fs.dirs.indexOf(target);
    if (dirIdx !== -1 && target !== '/home/ubuntu' && target !== '/home') {
      fs.dirs.splice(dirIdx, 1);
      return { lines: [] };
    }
    return { lines: [makeLine(`rm: '${targetArg}' silinemedi: Dosya yok`, 'error')] };
  }

  if (cmd === 'cp') {
    if (args.length < 2) return { lines: [makeLine('cp: kaynak ve hedef gerekli', 'error')] };
    const src = normalizePath(cwd, args[0]);
    const dst = normalizePath(cwd, args[1]);
    if (!(src in fs.files)) return { lines: [makeLine(`cp: '${args[0]}' bulunamadı`, 'error')] };
    fs.files[dst] = fs.files[src];
    return { lines: [] };
  }

  if (cmd === 'mv') {
    if (args.length < 2) return { lines: [makeLine('mv: kaynak ve hedef gerekli', 'error')] };
    const src = normalizePath(cwd, args[0]);
    const dst = normalizePath(cwd, args[1]);
    if (!(src in fs.files)) return { lines: [makeLine(`mv: '${args[0]}' bulunamadı`, 'error')] };
    fs.files[dst] = fs.files[src];
    delete fs.files[src];
    return { lines: [] };
  }

  if (cmd === 'ls') {
    const target = normalizePath(cwd, args.find((a) => !a.startsWith('-')) || cwd);
    const prefix = target === '/' ? '/' : `${target}/`;
    const entries = new Set<string>();
    for (const d of fs.dirs) {
      if (d.startsWith(prefix) && d !== target) {
        const rest = d.slice(prefix.length).split('/')[0];
        if (rest) entries.add(`${rest}/`);
      }
    }
    for (const f of Object.keys(fs.files)) {
      if (f.startsWith(prefix)) {
        const rest = f.slice(prefix.length).split('/')[0];
        if (rest) entries.add(rest);
      }
    }
    if (target === '/mnt/iso' && vm.attachedISO) {
      entries.add(vm.attachedISO.fileName);
    }
    const sorted = Array.from(entries).sort();
    return { lines: [makeLine(sorted.length ? sorted.join('  ') : '(boş dizin)', sorted.length ? 'default' : 'muted')] };
  }

  if (cmd === 'cat' || cmd === 'head' || cmd === 'tail') {
    const fileArg = args.find((a) => !a.startsWith('-'));
    if (!fileArg) return { lines: [makeLine(`${cmd}: dosya adı belirtin`, 'error')] };
    const target = normalizePath(cwd, fileArg);
    if (target in fs.files) {
      let contentLines = fs.files[target].split('\n').filter((l, i, arr) => i < arr.length - 1 || l);
      if (cmd === 'head') contentLines = contentLines.slice(0, 10);
      if (cmd === 'tail') contentLines = contentLines.slice(-10);
      return { lines: contentLines.map((l) => makeLine(l)) };
    }
    return { lines: [makeLine(`${cmd}: ${fileArg}: Dosya bulunamadı`, 'error')] };
  }

  if (cmd === 'wc') {
    const fileArg = args.find((a) => !a.startsWith('-'));
    if (!fileArg) return { lines: [makeLine('wc: dosya adı belirtin', 'error')] };
    const target = normalizePath(cwd, fileArg);
    if (!(target in fs.files)) return { lines: [makeLine(`wc: ${fileArg}: Dosya bulunamadı`, 'error')] };
    const text = fs.files[target];
    const lineCount = text ? text.split('\n').length : 0;
    const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
    return { lines: [makeLine(` ${lineCount}  ${wordCount} ${text.length} ${fileArg}`)] };
  }

  if (cmd === 'grep') {
    if (args.length < 2) return { lines: [makeLine('grep: kullanım: grep <aranan> <dosya>', 'error')] };
    const pattern = args[0].toLowerCase();
    const target = normalizePath(cwd, args[1]);
    if (!(target in fs.files)) return { lines: [makeLine(`grep: ${args[1]}: Dosya bulunamadı`, 'error')] };
    const matched = fs.files[target].split('\n').filter((l) => l.toLowerCase().includes(pattern));
    return { lines: matched.length ? matched.map((l) => makeLine(l)) : [makeLine('(eşleşme yok)', 'muted')] };
  }

  if (cmd === 'uname') {
    return {
      lines: [
        makeLine(
          `Linux ${vm.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')} 6.8.0-52-generic #53-Ubuntu SMP PREEMPT_DYNAMIC ${vm.arch} GNU/Linux`
        ),
      ],
    };
  }

  if (cmd === 'lsb_release') {
    return {
      lines: [
        makeLine('Distributor ID:\tUbuntu'),
        makeLine('Description:\tUbuntu 24.04.2 LTS'),
        makeLine('Release:\t24.04'),
        makeLine('Codename:\tnoble'),
      ],
    };
  }

  if (cmd === 'lscpu') {
    return {
      lines: [
        makeLine(`Architecture:            ${vm.arch}`),
        makeLine(`CPU(s):                  ${vm.cpuCores}`),
        makeLine(`Model name:              ${vm.cpuModel}`),
        makeLine(`Virtualization:          QEMU ${vm.jitEngine === 'tcg-jit' ? `TCG JIT (${vm.jitCacheMB} MB TB)` : 'TCI Interpreter'}`),
        makeLine(`Machine type:            ${vm.machine}`),
      ],
    };
  }

  if (cmd === 'free') {
    const used = Math.max(vm.memoryUsedMB, 312);
    const buff = Math.round(vm.ramMB * 0.14);
    const avail = Math.max(vm.ramMB - used, 0);
    return {
      lines: [
        makeLine('               total        used        free      shared  buff/cache   available', 'muted'),
        makeLine(
          `Mem:         ${String(vm.ramMB).padStart(5)}Mi     ${String(used).padStart(5)}Mi     ${String(Math.max(avail - buff, 0)).padStart(5)}Mi        12Mi     ${String(buff).padStart(5)}Mi     ${String(avail).padStart(5)}Mi`
        ),
        makeLine('Swap:         2048Mi         0Mi      2048Mi'),
      ],
    };
  }

  if (cmd === 'df') {
    return {
      lines: [
        makeLine('Filesystem      Size  Used Avail Use% Mounted on', 'muted'),
        makeLine(`/dev/vda1        ${vm.diskGB}G  4.8G  ${Math.max(vm.diskGB - 5, 1)}.2G  15% /`),
        makeLine(`tmpfs           ${Math.round(vm.ramMB / 2)}M   12M  ${Math.round(vm.ramMB / 2) - 12}M   1% /run`),
        ...(vm.attachedISO
          ? [makeLine(`/dev/sr0        ${formatBytes(vm.attachedISO.fileSizeBytes)}  100%     0 100% /mnt/iso`, 'accent')]
          : []),
      ],
    };
  }

  if (cmd === 'lsblk') {
    return {
      lines: [
        makeLine('NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS', 'muted'),
        makeLine(`vda    252:0    0   ${vm.diskGB}G  0 disk`),
        makeLine(`└─vda1 252:1    0   ${vm.diskGB}G  0 part /`),
        ...(vm.isPreinstalled ? [makeLine('vdb    252:16   0   64K  1 disk /run/cloud-init', 'muted')] : []),
        ...(vm.attachedISO ? [makeLine(`sr0     11:0    1  ${formatBytes(vm.attachedISO.fileSizeBytes)}  1 rom  /mnt/iso`, 'accent')] : []),
      ],
    };
  }

  if (cmd === 'ip') {
    return {
      lines: [
        makeLine('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536'),
        makeLine('    inet 127.0.0.1/8 scope host lo'),
        makeLine(`2: enp0s1: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 (${vm.networkEnabled ? 'UP' : 'DOWN'})`),
        ...(vm.networkEnabled
          ? [makeLine(`    inet 10.0.2.15/24 brd 10.0.2.255 scope global enp0s1 (SSH hostfwd :${vm.sshPortForward} -> :22)`, 'success')]
          : []),
      ],
    };
  }

  if (cmd === 'uptime') {
    return {
      lines: [
        makeLine(`up ${formatUptime(vm.uptimeSeconds)},  1 user,  load average: ${(vm.cpuUsagePercent / 100).toFixed(2)}, 0.14, 0.08`),
      ],
    };
  }

  if (cmd === 'ps') {
    return {
      lines: [
        makeLine('USER       PID %CPU %MEM COMMAND', 'muted'),
        makeLine('root         1  0.1  0.3 /sbin/init'),
        makeLine('root       241  0.0  0.4 /lib/systemd/systemd-journald'),
        makeLine(`ubuntu     512  ${(vm.cpuUsagePercent / 2).toFixed(1)}  1.2 -bash`),
        makeLine('root       588  0.0  0.3 sshd: /usr/sbin/sshd -D'),
        makeLine(`root       612  0.2  0.8 /usr/bin/qemu-virtio-agent --gpu=${vm.gpu}`),
      ],
    };
  }

  if (cmd === 'systemctl') {
    return {
      lines: [
        makeLine(`● ${vm.name.toLowerCase()}`, 'success'),
        makeLine('    State: running (web önizleme)'),
        makeLine('    Jobs: 0 queued · Failed: 0 units'),
        makeLine('    Active: ssh.service, cloud-init.service, qemu-guest-agent.service'),
      ],
    };
  }

  if (cmd === 'dmesg') {
    return { lines: fs.files['/var/log/qemupocket-boot.log'].split('\n').map((l) => makeLine(l, 'muted')) };
  }

  if (cmd === 'apt' || cmd === 'apt-get') {
    const sub = args[0] || 'update';
    if (sub === 'install') {
      const pkg = args.slice(1).filter((a) => !a.startsWith('-')).join(', ') || 'paket';
      return {
        lines: [
          makeLine('Reading package lists... Done', 'muted'),
          makeLine(`Not: Tarayıcı önizlemesinde gerçek paket kurulumu (${pkg}) yapılmaz.`, 'warn'),
          makeLine('Gerçek Ubuntu paket yöneticisi iOS üzerinde derlenen QEMU IPA içinde çalışır.', 'muted'),
        ],
      };
    }
    return {
      lines: [
        makeLine('Hit:1 http://ports.ubuntu.com/ubuntu-ports noble InRelease', 'muted'),
        makeLine('Hit:2 http://ports.ubuntu.com/ubuntu-ports noble-updates InRelease', 'muted'),
        makeLine('Hit:3 http://ports.ubuntu.com/ubuntu-ports noble-security InRelease', 'muted'),
        makeLine('Reading package lists... Done (önizleme)', 'success'),
      ],
    };
  }

  if (cmd === 'jit-status') {
    return {
      lines: [
        makeLine(
          vm.jitEngine === 'tcg-jit'
            ? `TCG JIT: Yapılandırıldı (tb-size=${vm.jitCacheMB} MB, multi-thread)`
            : 'TCG JIT: Kapalı (TCI güvenli yorumlayıcı modu)',
          vm.jitEngine === 'tcg-jit' ? 'success' : 'warn'
        ),
        makeLine('iOS CS_DEBUGGED kontrolü gerçek IPA içinde JITManager.swift ile csops() üzerinden yapılır.', 'muted'),
      ],
    };
  }

  if (cmd === 'bg-status') {
    return {
      lines: [
        makeLine(`Arka plan modu: ${vm.backgroundMode === 'audio-pip' ? 'Sessiz Ses + PiP' : vm.backgroundMode === 'audio-only' ? 'Sessiz Ses Döngüsü' : 'Kapalı'}`),
        makeLine(`Tarayıcı WebAudio Keep-Alive: ${audioKeepAliveActive ? 'Aktif' : 'Beklemede'}`, audioKeepAliveActive ? 'success' : 'muted'),
      ],
    };
  }

  if (cmd === 'iso-info') {
    if (!vm.attachedISO) {
      return { lines: [makeLine('Takılı bir kalıp yok. Üst araç çubuğundan veya Ayarlar bölümünden herhangi bir ISO/disk kalıbı seçin.', 'warn')] };
    }
    const iso = vm.attachedISO;
    return {
      lines: [
        makeLine(`Dosya       : ${iso.fileName}`, 'accent'),
        makeLine(`Boyut       : ${formatBytes(iso.fileSizeBytes)}`),
        makeLine(`Biçim       : ${iso.formatLabel} (Geçerli — ${iso.rawHeaderSignature})`, 'success'),
        makeLine(`Volume ID   : ${iso.volumeId}`),
        makeLine(`System ID   : ${iso.systemId}`),
        makeLine(`Önyükleme   : ${iso.bootSystemId}`),
        makeLine(`Tahmini Arch: ${iso.detectedArch}`),
      ],
    };
  }

  if (cmd === 'startx') {
    return {
      lines: [
        makeLine(`VirtIO-GPU framebuffer başlatılıyor (${vm.gpu} · ${vm.resolution})...`, 'accent'),
        makeLine('Grafik oturuma geçildi.', 'success'),
      ],
      switchToGraphical: true,
    };
  }

  return {
    lines: [makeLine(`bash: ${cmd}: bu web önizlemesinde tanımlı değil (yardım için "help" yazın)`, 'error')],
  };
}
