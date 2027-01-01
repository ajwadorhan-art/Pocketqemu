import SwiftUI

struct CreateVMSheet: View {
    @Environment(\.dismiss) private var dismiss
    let onCreate: (VirtualMachine) -> Void

    enum Template: String, CaseIterable, Identifiable {
        case macosPPC = "macOS PowerPC (Mac OS X Tiger/Leopard · G4)"
        case macosX64 = "macOS Intel (x86_64 · AppleSMC + Q35)"
        case windowsX64 = "Windows 10 / 11 (x86_64)"
        case windowsARM64 = "Windows 11 ARM64 (aarch64)"
        case ubuntu = "Ubuntu 24.04 LTS Server (ARM64)"
        case custom = "Özel ISO / Disk Kalıbı"
        var id: String { rawValue }
    }

    @State private var template: Template = .macosPPC
    @State private var name: String = "macOS PowerPC"
    @State private var arch: VMArchitecture = .ppc
    @State private var ramMB: Int = 1024
    @State private var cpuCores: Int = 1

    var body: some View {
        NavigationStack {
            Form {
                Section("İşletim Sistemi Şablonu") {
                    Picker("Şablon", selection: $template) {
                        ForEach(Template.allCases) { item in
                            Text(item.rawValue).tag(item)
                        }
                    }
                    .onChange(of: template) { next in
                        applyTemplate(next)
                    }

                    TextField("Sanal Makine Adı", text: $name)
                }

                Section("Donanım") {
                    Picker("Mimari", selection: $arch) {
                        ForEach(VMArchitecture.allCases) { item in
                            Text(item.displayName).tag(item)
                        }
                    }

                    Picker("Bellek (RAM)", selection: $ramMB) {
                        Text("512 MB").tag(512)
                        Text("1 GB").tag(1024)
                        Text("2 GB").tag(2048)
                        Text("4 GB").tag(4096)
                        Text("6 GB").tag(6144)
                        Text("8 GB").tag(8192)
                    }

                    Picker("İşlemci Çekirdeği", selection: $cpuCores) {
                        Text("1 vCPU").tag(1)
                        Text("2 vCPU").tag(2)
                        Text("4 vCPU").tag(4)
                        Text("6 vCPU").tag(6)
                    }
                }
            }
            .navigationTitle("Yeni Sanal Makine")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("İptal") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Oluştur") {
                        let created = buildVM()
                        onCreate(created)
                        dismiss()
                    }
                    .fontWeight(.semibold)
                }
            }
        }
    }

    private func applyTemplate(_ item: Template) {
        switch item {
        case .macosPPC:
            name = "macOS PowerPC"
            arch = .ppc
            ramMB = 1024
            cpuCores = 1
        case .macosX64:
            name = "macOS x86_64"
            arch = .x86_64
            ramMB = 4096
            cpuCores = 4
        case .windowsX64:
            name = "Windows x64"
            arch = .x86_64
            ramMB = 4096
            cpuCores = 4
        case .windowsARM64:
            name = "Windows ARM64"
            arch = .aarch64
            ramMB = 4096
            cpuCores = 4
        case .ubuntu:
            name = "Ubuntu Özel"
            arch = .aarch64
            ramMB = 4096
            cpuCores = 4
        case .custom:
            name = "Özel VM"
            arch = .aarch64
            ramMB = 2048
            cpuCores = 2
        }
    }

    private func buildVM() -> VirtualMachine {
        let finalName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let vmName = finalName.isEmpty ? "Yeni VM" : finalName
        var vm: VirtualMachine
        switch template {
        case .macosPPC:
            vm = VirtualMachine.presetMacOSPPC(name: vmName)
        case .macosX64:
            vm = VirtualMachine.presetMacOSX64(name: vmName)
        case .windowsX64:
            vm = VirtualMachine.presetWindowsX64(name: vmName)
        case .windowsARM64:
            vm = VirtualMachine.presetWindowsARM64(name: vmName)
        case .ubuntu:
            vm = VirtualMachine.presetUbuntuARM64(name: vmName)
        case .custom:
            vm = VirtualMachine.presetCustomLinux(name: vmName, arch: arch)
        }
        vm.arch = arch
        vm.ramMB = ramMB
        vm.cpuCores = cpuCores
        return vm
    }
}
