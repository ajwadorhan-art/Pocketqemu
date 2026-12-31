import { VirtualMachine } from '../types/vm';

export function buildQemuArgs(vm: VirtualMachine): string[] {
  const binary = `qemu-system-${vm.arch}`;
  const args: string[] = [binary];

  args.push('-name', `"${vm.name}"`);
  args.push('-machine', vm.machine);

  if (vm.jitEngine === 'tcg-jit') {
    args.push('-accel', `tcg,thread=multi,tb-size=${vm.jitCacheMB}`);
  } else {
    args.push('-accel', 'tcg,thread=single,tb-size=64');
  }

  // CPU & Hyper-V / Apple SMC platform hooks
  if (vm.osFamily === 'windows' && vm.arch === 'x86_64') {
    args.push('-cpu', `${vm.cpuModel},hv_relaxed,hv_spinlocks=0x1fff,hv_vapic,hv_time`);
  } else {
    args.push('-cpu', vm.cpuModel);
  }

  args.push('-smp', `cpus=${vm.cpuCores},cores=${vm.cpuCores},threads=1`);
  args.push('-m', String(vm.ramMB));

  // Platform-specific firmware and Apple hardware emulation
  if (vm.arch === 'aarch64') {
    args.push('-bios', 'QEMU_EFI.fd');
  } else if (vm.osFamily === 'macos' && vm.arch === 'x86_64') {
    args.push('-bios', 'OVMF_CODE.fd');
    args.push('-smbios', 'type=2');
    args.push(
      '-device',
      'isa-applesmc,osk=ourhardworkbythesewordsguardedpleasedontsteal(c)AppleComputerInc'
    );
  } else if (vm.osFamily === 'macos' && (vm.arch === 'ppc' || vm.arch === 'ppc64')) {
    args.push('-prom-env', 'auto-boot?=true');
    args.push('-prom-env', 'boot-args=-v');
  } else if (vm.osFamily === 'windows' && vm.arch === 'x86_64') {
    args.push('-bios', 'OVMF_CODE.fd');
  }

  // Primary disk controller per architecture / OS
  const diskIf = vm.arch === 'ppc' || vm.arch === 'ppc64' ? 'ide' : vm.osFamily === 'macos' ? 'none' : 'virtio';
  if (vm.osFamily === 'macos' && vm.arch === 'x86_64') {
    args.push('-device', 'ich9-ahci,id=sata');
    args.push('-drive', `id=MacHDD,if=none,file=Documents/${vm.name}/${vm.diskFile},format=qcow2,cache=writeback`);
    args.push('-device', 'ide-hd,bus=sata.0,drive=MacHDD');
  } else {
    args.push(
      '-drive',
      `if=${diskIf},file=Documents/${vm.name}/${vm.diskFile},format=qcow2,cache=writeback`
    );
  }

  // Pre-installed cloud-init seed & full ARM64 ISO for Ubuntu
  if (vm.isPreinstalled && vm.osPreset === 'ubuntu-24-04') {
    args.push(
      '-drive',
      `if=virtio,file=Documents/${vm.name}/ubuntu-24.04-seed.iso,media=cdrom,readonly=on`
    );
  }

  // Attached ISO / Disk Image
  if (vm.attachedISO) {
    const isoPath =
      vm.isPreinstalled && vm.attachedISO.fileName === 'ubuntu-24.04-live-server-arm64.iso'
        ? `Bundle/Preinstalled/Ubuntu/${vm.attachedISO.fileName}`
        : `Documents/ISOs/${vm.attachedISO.fileName}`;
    args.push('-drive', `if=none,id=cdrom0,file=${isoPath},media=cdrom,readonly=on`);
    if (vm.arch === 'ppc' || vm.arch === 'ppc64') {
      args.push('-device', 'ide-cd,drive=cdrom0');
    } else if (vm.osFamily === 'macos' && vm.arch === 'x86_64') {
      args.push('-device', 'ide-cd,bus=sata.1,drive=cdrom0');
    } else {
      args.push('-device', vm.arch === 'x86_64' ? 'ide-cd,drive=cdrom0' : 'usb-storage,drive=cdrom0');
    }
  }

  args.push('-boot', vm.bootOrder === 'iso-first' && vm.attachedISO ? 'order=d,menu=on' : 'order=c,menu=on');

  // Display / GPU
  const [xres, yres] = vm.resolution.split('x');
  if (vm.arch === 'ppc' || vm.arch === 'ppc64') {
    args.push('-g', `${xres || '1024'}x${yres || '768'}x32`);
    args.push('-vga', 'std');
  } else if (vm.gpu === 'VGA' || vm.gpu === 'std') {
    args.push('-vga', vm.gpu === 'std' ? 'std' : 'VGA');
  } else {
    args.push('-device', `${vm.gpu},xres=${xres},yres=${yres}`);
  }

  // Input devices
  if (vm.arch === 'ppc' || vm.arch === 'ppc64') {
    args.push('-device', 'usb-kbd');
    args.push('-device', 'usb-mouse');
  } else if (vm.arch === 'aarch64' || vm.osFamily === 'macos' || vm.osFamily === 'windows') {
    args.push('-device', vm.arch === 'x86_64' ? 'usb-ehci,id=ehci' : 'qemu-xhci');
    args.push('-device', 'usb-kbd');
    args.push('-device', 'usb-tablet');
  }

  // Networking tailored for macOS PPC (sungem), macOS x64 (e1000-82545em), Windows (e1000), Linux (virtio-net-pci)
  if (vm.networkEnabled) {
    const netDevice =
      vm.arch === 'ppc' || vm.arch === 'ppc64'
        ? 'sungem'
        : vm.osFamily === 'macos' && vm.arch === 'x86_64'
          ? 'e1000-82545em'
          : vm.osFamily === 'windows' && vm.arch === 'x86_64'
            ? 'e1000'
            : 'virtio-net-pci';
    args.push('-device', `${netDevice},netdev=net0`);
    args.push('-netdev', `user,id=net0,hostfwd=tcp::${vm.sshPortForward}-:22`);
  }

  // QMP & SPICE framebuffer socket for iOS Metal
  args.push('-qmp', `unix:tmp/${vm.id}-qmp.sock,server=on,wait=off`);
  args.push('-display', 'none');
  args.push('-spice', `unix=on,addr=tmp/${vm.id}-spice.sock,disable-ticketing=on`);

  return args;
}

export function formatQemuCommand(vm: VirtualMachine): string {
  const args = buildQemuArgs(vm);
  const [bin, ...rest] = args;
  const lines: string[] = [bin];
  for (let i = 0; i < rest.length; i += 2) {
    const flag = rest[i];
    const value = rest[i + 1];
    lines.push(value !== undefined ? `  ${flag} ${value}` : `  ${flag}`);
  }
  return lines.join(' \\\n');
}
