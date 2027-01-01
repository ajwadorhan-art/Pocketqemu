import SwiftUI

struct VMSettingsView: View {
    @Binding var vm: VirtualMachine
    @EnvironmentObject private var runner: QEMURunner
    @EnvironmentObject private var jitManager: JITManager
    let onPickISO: () -> Void
    let onDetachISO: () -> Void

    var body: some View {
        Form {
            Section("ISO / Disk Kalıbı ve Önyükleme") {
                if let isoName = vm.attachedISOName {
                    HStack {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(isoName)
                                .font(.subheadline.weight(.semibold))
                            if let fmt = vm.attachedISOFormat {
                                Text(fmt)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            if let bytes = vm.attachedISOSizeBytes, bytes > 0 {
                                Text(ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file))
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                        Button("Değiştir", action: onPickISO)
                            .buttonStyle(.bordered)
                        Button("Çıkar", role: .destructive, action: onDetachISO)
                            .buttonStyle(.bordered)
                    }
                } else {
                    Button {
                        onPickISO()
                    } label: {
                        Label("ISO / DMG / IMG / QCOW2 Bağla", systemImage: "opticaldisc")
                    }
                }

                Toggle("Önce ISO/CD Kalıbından Başlat", isOn: $vm.bootFromISO)
            }

            Section("Sistem ve Çeviri Mimarisi") {
                TextField("Makine Adı", text: $vm.name)

                Picker("İşletim Sistemi Ailesi", selection: $vm.osFamily) {
                    ForEach(VMOSFamily.allCases) { family in
                        Text(family.displayName).tag(family)
                    }
                }

                Picker("Mimari", selection: $vm.arch) {
                    ForEach(VMArchitecture.allCases) { arch in
                        Text(arch.displayName).tag(arch)
                    }
                }
                .onChange(of: vm.arch) { nextArch in
                    switch nextArch {
                    case .aarch64:
                        vm.machine = "virt,highmem=on"
                        vm.cpuModel = "cortex-a72"
                        vm.gpuDevice = vm.gpuDevice == "std" || vm.gpuDevice == "VGA" ? "ramfb" : vm.gpuDevice
                    case .x86_64:
                        vm.machine = vm.osFamily == .windows ? "q35,vmport=off" : "q35"
                        vm.cpuModel = vm.osFamily == .macos ? "Haswell-v4" : "max"
                        vm.gpuDevice = "VGA"
                    case .ppc:
                        vm.machine = "mac99,via=pmu"
                        vm.cpuModel = "G4"
                        vm.gpuDevice = "std"
                    case .ppc64:
                        vm.machine = "mac99,via=pmu"
                        vm.cpuModel = "970fx"
                        vm.gpuDevice = "std"
                    case .riscv64:
                        vm.machine = "virt"
                        vm.cpuModel = "rv64"
                        vm.gpuDevice = "ramfb"
                    }
                }

                TextField("QEMU Makine Tipi", text: $vm.machine)
                    .font(.system(.body, design: .monospaced))
                    .autocapitalization(.none)
                    .disableAutocorrection(true)

                TextField("CPU Modeli", text: $vm.cpuModel)
                    .font(.system(.body, design: .monospaced))
                    .autocapitalization(.none)
                    .disableAutocorrection(true)
            }

            Section("Bellek, İşlemci ve Ekran") {
                Picker("RAM", selection: $vm.ramMB) {
                    Text("512 MB").tag(512)
                    Text("1 GB").tag(1024)
                    Text("2 GB").tag(2048)
                    Text("4 GB").tag(4096)
                    Text("6 GB").tag(6144)
                    Text("8 GB").tag(8192)
                }

                Stepper("vCPU Çekirdeği: \(vm.cpuCores)", value: $vm.cpuCores, in: 1...8)

                Picker("Grafik Aygıtı", selection: $vm.gpuDevice) {
                    Text("ramfb (Evrensel UEFI Ekran)").tag("ramfb")
                    Text("virtio-gpu-pci (VirtIO-GPU)").tag("virtio-gpu-pci")
                    Text("VGA (x86_64 macOS/Windows)").tag("VGA")
                    Text("std (PowerPC OpenBIOS)").tag("std")
                }

                Picker("Çözünürlük", selection: $vm.resolution) {
                    Text("1024x768").tag("1024x768")
                    Text("1280x800").tag("1280x800")
                    Text("1440x900").tag("1440x900")
                    Text("1920x1080").tag("1920x1080")
                }
            }

            Section("JIT, Arka Plan ve Ağ") {
                Toggle("TCG Çok Çekirdek JIT (CS_DEBUGGED varsa)", isOn: $vm.enableJIT)
                Picker("JIT Önbelleği", selection: $vm.jitCacheMB) {
                    Text("128 MB").tag(128)
                    Text("256 MB").tag(256)
                    Text("512 MB").tag(512)
                    Text("1024 MB").tag(1024)
                }
                Toggle("Arka Plan Sessiz Ses Döngüsü", isOn: $vm.enableBackgroundAudio)
                Toggle("Kullanıcı Ağı (SLIRP)", isOn: $vm.networkEnabled)
                Stepper("SSH Port Yönlendirme: \(vm.sshPortForward)", value: $vm.sshPortForward, in: 2200...9999)
            }

            Section("QEMU Komut Önizlemesi") {
                let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
                    ?? FileManager.default.temporaryDirectory
                let cmd = runner.buildArguments(for: vm, jitAvailable: jitManager.isJITEnabled, docsURL: docs).joined(separator: " ")
                Text("qemu-system-\(vm.arch.rawValue) \(cmd)")
                    .font(.system(.caption2, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .textSelection(.enabled)
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color(red: 0.055, green: 0.063, blue: 0.078))
    }
}
