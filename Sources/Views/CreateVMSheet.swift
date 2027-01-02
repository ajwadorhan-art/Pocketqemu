import SwiftUI
import UniformTypeIdentifiers

struct CreateVMSheet: View {
    @Environment(\.dismiss) private var dismiss
    let onCreate: (VirtualMachine) -> Void

    enum WizardCategory: String, CaseIterable, Identifiable {
        case macos = "macOS"
        case windows = "Windows"
        case linux = "Linux"
        case other = "Diğer"
        var id: String { rawValue }

        var subtitle: String {
            switch self {
            case .macos: return "Mac OS X PowerPC (G4) veya macOS Intel (x86_64)"
            case .windows: return "Windows 10 / 11 (x86_64 veya ARM64)"
            case .linux: return "Ubuntu, Debian ve Linux ARM64 / x86_64"
            case .other: return "Herhangi bir ISO, DMG, IMG veya QCOW2 kalıbı"
            }
        }

        var iconName: String {
            switch self {
            case .macos: return "apple.logo"
            case .windows: return "square.grid.2x2.fill"
            case .linux: return "terminal.fill"
            case .other: return "opticaldisc.fill"
            }
        }

        var tint: Color {
            switch self {
            case .macos: return Color(red: 0.31, green: 0.27, blue: 0.90)
            case .windows: return Color(red: 0.01, green: 0.52, blue: 0.78)
            case .linux: return Color(red: 0.91, green: 0.33, blue: 0.13)
            case .other: return Color(red: 0.06, green: 0.72, blue: 0.51)
            }
        }
    }

    @State private var step: Int = 1
    @State private var category: WizardCategory = .linux
    @State private var name: String = "Ubuntu"
    @State private var arch: VMArchitecture = .aarch64
    @State private var osFamily: VMOSFamily = .linux
    @State private var ramMB: Int = 2048
    @State private var cpuCores: Int = 4
    @State private var diskGB: Int = 32
    @State private var pickedISOURL: URL?
    @State private var showFileImporter = false

    var body: some View {
        NavigationStack {
            Group {
                if step == 1 {
                    wizardStep1OSCards
                } else {
                    wizardStep2Config
                }
            }
            .navigationTitle(step == 1 ? "Başlat" : "\(category.rawValue) Yapılandırması")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    if step == 1 {
                        Button("İptal") { dismiss() }
                    } else {
                        Button("Geri") { step = 1 }
                    }
                }
                if step == 2 {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Kaydet") {
                            let vm = buildVM()
                            onCreate(vm)
                            dismiss()
                        }
                        .fontWeight(.semibold)
                    }
                }
            }
            .fileImporter(
                isPresented: $showFileImporter,
                allowedContentTypes: [.item, .data]
            ) { result in
                if case .success(let url) = result {
                    pickedISOURL = url
                    inferFromURL(url)
                }
            }
        }
    }

    private var wizardStep1OSCards: some View {
        List {
            Section {
                Text("Öykünmek istediğiniz işletim sistemini seçin. UTM mimarisiyle tüm CPU mimarileri desteklenir.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .listRowBackground(Color.clear)
            }

            Section("İşletim Sistemi") {
                ForEach(WizardCategory.allCases) { item in
                    Button {
                        selectCategory(item)
                        step = 2
                    } label: {
                        HStack(spacing: 14) {
                            ZStack {
                                RoundedRectangle(cornerRadius: 10)
                                    .fill(item.tint)
                                    .frame(width: 42, height: 42)
                                Image(systemName: item.iconName)
                                    .font(.title3)
                                    .foregroundStyle(.white)
                            }
                            VStack(alignment: .leading, spacing: 3) {
                                Text(item.rawValue)
                                    .font(.headline)
                                    .foregroundStyle(.primary)
                                Text(item.subtitle)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            Image(systemName: "chevron.right")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.tertiary)
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
        }
    }

    private var wizardStep2Config: some View {
        Form {
            Section("Önyükleme ISO / Kalıp Dosyası") {
                HStack {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(pickedISOURL?.lastPathComponent ?? "Henüz kalıp seçilmedi")
                            .font(.subheadline.weight(.medium))
                        Text("ISO, DMG, IMG, RAW, QCOW2, VMDK, VHDX")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button("Gözat...") {
                        showFileImporter = true
                    }
                    .buttonStyle(.borderedProminent)
                }
            }

            Section("Genel ve Mimari") {
                TextField("Ad", text: $name)

                if category == .macos {
                    Picker("macOS Türü", selection: $arch) {
                        Text("PowerPC (Mac OS X Tiger/Leopard · mac99)").tag(VMArchitecture.ppc)
                        Text("PowerPC 64 (G5 · 970fx)").tag(VMArchitecture.ppc64)
                        Text("Intel (macOS x86_64 · q35 + AppleSMC)").tag(VMArchitecture.x86_64)
                    }
                } else if category == .windows {
                    Picker("Windows Sürümü", selection: $arch) {
                        Text("Windows 10/11 (x86_64)").tag(VMArchitecture.x86_64)
                        Text("Windows 11 ARM64 (aarch64)").tag(VMArchitecture.aarch64)
                    }
                } else {
                    Picker("Mimari", selection: $arch) {
                        ForEach(VMArchitecture.allCases) { item in
                            Text(item.displayName).tag(item)
                        }
                    }
                }
            }

            Section("Donanım") {
                Picker("Bellek (RAM)", selection: $ramMB) {
                    Text("512 MB").tag(512)
                    Text("1024 MB (1 GB)").tag(1024)
                    Text("2048 MB (2 GB)").tag(2048)
                    Text("3072 MB (3 GB)").tag(3072)
                    Text("4096 MB (4 GB)").tag(4096)
                    Text("6144 MB (6 GB)").tag(6144)
                }
                Stepper("CPU Çekirdeği: \(cpuCores)", value: $cpuCores, in: 1...8)
                Stepper("Disk Boyutu: \(diskGB) GB", value: $diskGB, in: 8...256, step: 8)
            }
        }
    }

    private func selectCategory(_ cat: WizardCategory) {
        category = cat
        switch cat {
        case .macos:
            osFamily = .macos
            name = "macOS PowerPC"
            arch = .ppc
            ramMB = 1024
            cpuCores = 1
            diskGB = 20
        case .windows:
            osFamily = .windows
            name = "Windows x64"
            arch = .x86_64
            ramMB = 2048
            cpuCores = 4
            diskGB = 64
        case .linux:
            osFamily = .linux
            name = "Ubuntu"
            arch = .aarch64
            ramMB = 2048
            cpuCores = 4
            diskGB = 32
        case .other:
            osFamily = .linux
            name = "Özel VM"
            arch = .aarch64
            ramMB = 2048
            cpuCores = 2
            diskGB = 24
        }
    }

    private func inferFromURL(_ url: URL) {
        let lower = url.lastPathComponent.lowercased()
        if lower.contains("ppc") || lower.contains("tiger") || lower.contains("leopard") || lower.contains("panther") || lower.contains("os9") {
            arch = .ppc
            osFamily = .macos
            ramMB = 1024
        } else if lower.contains("x86_64") || lower.contains("amd64") || lower.contains("x64") || lower.contains("win10") || lower.contains("win11") {
            arch = .x86_64
        } else if lower.contains("arm64") || lower.contains("aarch64") {
            arch = .aarch64
        }
        if name == "Ubuntu" || name == "Özel VM" || name == "macOS PowerPC" || name == "Windows x64" {
            let base = url.deletingPathExtension().lastPathComponent
            if !base.isEmpty {
                name = String(base.prefix(24))
            }
        }
    }

    private func buildVM() -> VirtualMachine {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let vmName = trimmed.isEmpty ? category.rawValue : trimmed
        var vm: VirtualMachine

        if osFamily == .macos && (arch == .ppc || arch == .ppc64) {
            vm = VirtualMachine.presetMacOSPPC(name: vmName)
        } else if osFamily == .macos {
            vm = VirtualMachine.presetMacOSX64(name: vmName)
        } else if osFamily == .windows && arch == .x86_64 {
            vm = VirtualMachine.presetWindowsX64(name: vmName)
        } else if osFamily == .windows {
            vm = VirtualMachine.presetWindowsARM64(name: vmName)
        } else {
            vm = VirtualMachine.presetCustomLinux(name: vmName, arch: arch)
        }

        vm.arch = arch
        if arch == .ppc64 { vm.cpuModel = "970fx" }
        vm.ramMB = ramMB
        vm.cpuCores = cpuCores
        vm.diskGB = diskGB

        if let url = pickedISOURL {
            // Copy security-scoped file into Documents/ISOs
            let accessed = url.startAccessingSecurityScopedResource()
            defer {
                if accessed { url.stopAccessingSecurityScopedResource() }
            }
            if let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first {
                let isoDir = docs.appendingPathComponent("ISOs")
                try? FileManager.default.createDirectory(at: isoDir, withIntermediateDirectories: true)
                let dest = isoDir.appendingPathComponent(url.lastPathComponent)
                try? FileManager.default.removeItem(at: dest)
                if (try? FileManager.default.copyItem(at: url, to: dest)) != nil {
                    vm.attachedISOPath = dest.path
                    vm.attachedISOName = dest.lastPathComponent
                    vm.attachedISOFormat = "Seçilen Kalıp (\(dest.pathExtension.uppercased()))"
                    vm.attachedISOSizeBytes = (try? FileManager.default.attributesOfItem(atPath: dest.path)[.size] as? NSNumber)?.int64Value
                    vm.bootFromISO = true
                }
            }
        }
        return vm
    }
}
