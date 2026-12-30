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

  args.push('-cpu', vm.cpuModel);
  args.push('-smp', `cpus=${vm.cpuCores},cores=${vm.cpuCores},threads=1`);
  args.push('-m', String(vm.ramMB));

  // Firmware for ARM64 / RISC-V
  if (vm.arch === 'aarch64') {
    args.push('-bios', 'QEMU_EFI.fd');
  }

  // Primary disk
  args.push(
    '-drive',
    `if=virtio,file=Documents/${vm.name}/${vm.diskFile},format=qcow2,cache=writeback`
  );

  // Pre-installed cloud-init seed & full ARM64 ISO for Ubuntu
  if (vm.isPreinstalled && vm.osPreset === 'ubuntu-24-04') {
    args.push(
      '-drive',
      `if=virtio,file=Documents/${vm.name}/ubuntu-24.04-seed.iso,media=cdrom,readonly=on`
    );
  }

  // Attached ISO (bundled full Ubuntu ARM64 ISO or any user-selected image)
  if (vm.attachedISO) {
    const isoPath =
      vm.isPreinstalled && vm.attachedISO.fileName === 'ubuntu-24.04-live-server-arm64.iso'
        ? `Bundle/Preinstalled/Ubuntu/${vm.attachedISO.fileName}`
        : `Documents/ISOs/${vm.attachedISO.fileName}`;
    args.push(
      '-drive',
      `if=none,id=cdrom0,file=${isoPath},media=cdrom,readonly=on`
    );
    args.push('-device', vm.arch === 'x86_64' ? 'ide-cd,drive=cdrom0' : 'usb-storage,drive=cdrom0');
  }

  args.push('-boot', vm.bootOrder === 'iso-first' && vm.attachedISO ? 'order=d,menu=on' : 'order=c,menu=on');

  // Display / GPU
  args.push('-device', `${vm.gpu},xres=${vm.resolution.split('x')[0]},yres=${vm.resolution.split('x')[1]}`);
  if (vm.arch === 'aarch64') {
    args.push('-device', 'qemu-xhci');
    args.push('-device', 'usb-kbd');
    args.push('-device', 'usb-tablet');
  }

  // Serial console (TTY)
  args.push('-serial', 'chardev:tty0');
  args.push('-chardev', `socket,id=tty0,path=tmp/${vm.id}-tty.sock,server=on,wait=off`);

  // Networking
  if (vm.networkEnabled) {
    args.push('-device', 'virtio-net-pci,netdev=net0');
    args.push('-netdev', `user,id=net0,hostfwd=tcp::${vm.sshPortForward}-:22`);
  }

  // QMP control socket for pause/resume/snapshot
  args.push('-qmp', `unix:tmp/${vm.id}-qmp.sock,server=on,wait=off`);

  // Display backend bridge for iOS Metal / SPICE framebuffer
  args.push('-display', vm.activeDisplay === 'graphical' ? 'none' : 'none');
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
