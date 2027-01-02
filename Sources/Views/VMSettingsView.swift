import SwiftUI

struct VMSettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @Binding var vm: VirtualMachine
    @EnvironmentObject private var runner: QEMURunner
    @EnvironmentObject private var jitManager: JITManager
    let onPickISO: () -> Void
    let onDetachISO: () -> Void

    var body: some View {
        NavigationStack {
            Form {
                Section("Bilgi") {
                    TextField("Ad", text: $vm.name)
                    TextField("Notlar", text: $vm.notes, axis: .vertical)
                        .lineLimit(2...4)
                }

                Section("Sistem") {
                    Picker("İşletim Sistemi", selection: $vm.osFamily) {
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
                            vm.gpuDevice = "ramfb"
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

                    Picker("Bellek", selection: $vm.ramMB) {
                        Text("512 MB").tag(512)
                        Text("1024 MB").tag(1024)
                        Text("2048 MB").tag(2048)
                        Text("3072 MB").tag(3072)
                        Text("4096 MB").tag(4096)
                        Text("6144 MB").tag(6144)
                    }

                    Stepper("CPU Çekirdeği: \(vm.cpuCores)", value: $vm.cpuCores, in: 1...8)
                }

                Section("QEMU") {
                    TextField("Makine Tipi", text: $vm.machine)
                        .font(.system(.body, design: .monospaced))
                        .autocapitalization(.none)
                        .disableAutocorrection(true)

                    TextField("CPU Modeli", text: $vm.cpuModel)
                        .font(.system(.body, design: .monospaced))
                        .autocapitalization(.none)
                        .disableAutocorrection(true)

                    Toggle("TCG Çok Çekirdek JIT", isOn: $vm.enableJIT)
                    Picker("JIT Önbelleği", selection: $vm.jitCacheMB) {
                        Text("64 MB").tag(64)
                        Text("128 MB").tag(128)
                        Text("256 MB").tag(256)
                    }
                    Toggle("Önce CD/DVD (ISO) Önyükle", isOn: $vm.bootFromISO)
                }

                Section("Ekran") {
                    Picker("Emüle Edilen Ekran Kartı", selection: $vm.gpuDevice) {
                        Text("ramfb (UEFI Evrensel)").tag("ramfb")
                        Text("virtio-gpu-pci (VirtIO-GPU)").tag("virtio-gpu-pci")
                        Text("VGA (x86_64)").tag("VGA")
                        Text("std (PowerPC OpenBIOS)").tag("std")
                    }

                    Picker("Çözünürlük", selection: $vm.resolution) {
                        Text("1024x768").tag("1024x768")
                        Text("1280x800").tag("1280x800")
                        Text("1440x900").tag("1440x900")
                        Text("1920x1080").tag("1920x1080")
                    }
                }

                Section("Ağ ve Ses") {
                    Toggle("Paylaşımlı Ağ (SLIRP)", isOn: $vm.networkEnabled)
                    Stepper("SSH Yönlendirme Portu: \(vm.sshPortForward)", value: $vm.sshPortForward, in: 2200...9999)
                    Toggle("Arka Plan Sessiz Ses", isOn: $vm.enableBackgroundAudio)
                }

                Section("Sürücüler") {
                    HStack {
                        Label("Sabit Disk", systemImage: "internaldrive")
                        Spacer()
                        Text("\(vm.diskGB) GB · qcow2")
                            .font(.caption.monospaced())
                            .foregroundStyle(.secondary)
                    }

                    HStack {
                        Label("CD/DVD (ISO)", systemImage: "opticaldisc")
                        Spacer()
                        Text(vm.attachedISOName ?? "Boş")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }

                    HStack {
                        Button("Gözat...", action: onPickISO)
                        if vm.attachedISOPath != nil {
                            Spacer()
                            Button("Temizle", role: .destructive, action: onDetachISO)
                        }
                    }
                }

                Section("QEMU Argümanları") {
                    let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
                        ?? FileManager.default.temporaryDirectory
                    let cmd = runner.buildArguments(for: vm, jitAvailable: jitManager.isJITEnabled, docsURL: docs).joined(separator: " ")
                    Text("qemu-system-\(vm.arch.rawValue) \(cmd)")
                        .font(.system(.caption2, design: .monospaced))
                        .foregroundStyle(.secondary)
                        .textSelection(.enabled)
                }
            }
            .navigationTitle("Ayarlar")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Kaydet") { dismiss() }
                        .fontWeight(.semibold)
                }
            }
        }
    }
}
