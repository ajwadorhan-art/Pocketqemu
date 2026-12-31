import SwiftUI
import UniformTypeIdentifiers

struct ContentView: View {
    @EnvironmentObject private var store: VMStore
    @EnvironmentObject private var runner: QEMURunner
    @EnvironmentObject private var jitManager: JITManager
    @EnvironmentObject private var keepAlive: BackgroundKeepAlive
    @State private var selectedVM: VirtualMachine?
    @State private var showImagePicker = false

    var body: some View {
        NavigationSplitView {
            List(store.vms, selection: $selectedVM) { vm in
                VStack(alignment: .leading, spacing: 4) {
                    Text(vm.name)
                        .font(.headline)
                    Text("\(vm.osLabel) · \(vm.ramMB / 1024) GB RAM")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .tag(vm)
            }
            .navigationTitle("QemuPocket")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Menu("Yeni VM") {
                        Button("macOS PowerPC (G4)") {
                            let vm = VirtualMachine.presetMacOSPPC()
                            store.vms.append(vm)
                            selectedVM = vm
                        }
                        Button("macOS Intel (x86_64)") {
                            let vm = VirtualMachine.presetMacOSX64()
                            store.vms.append(vm)
                            selectedVM = vm
                        }
                        Button("Windows 10/11 (x86_64)") {
                            let vm = VirtualMachine.presetWindowsX64()
                            store.vms.append(vm)
                            selectedVM = vm
                        }
                        Button("Windows 11 ARM64") {
                            let vm = VirtualMachine.presetWindowsARM64()
                            store.vms.append(vm)
                            selectedVM = vm
                        }
                    }
                }
                ToolbarItem(placement: .bottomBar) {
                    Text(jitManager.statusDescription)
                        .font(.caption2)
                        .foregroundStyle(jitManager.isJITEnabled ? .green : .orange)
                }
            }
        } detail: {
            if let vm = selectedVM ?? store.vms.first {
                VStack(spacing: 16) {
                    Text(vm.name)
                        .font(.largeTitle.bold())
                    Text(vm.osLabel)
                        .foregroundStyle(.secondary)

                    if vm.isPreinstalled {
                        Text(store.ubuntuISOStatus)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }

                    Text(
                        QEMUEngineBridge.shared.frameworkAvailable(for: vm.arch)
                            ? "QEMU Motoru: \(vm.arch.frameworkName).framework hazır"
                            : "QEMU Motoru: \(vm.arch.frameworkName).framework eksik"
                    )
                    .font(.caption2)
                    .foregroundStyle(QEMUEngineBridge.shared.frameworkAvailable(for: vm.arch) ? .green : .orange)

                    HStack(spacing: 12) {
                        Button(runner.isRunning ? "Çalışıyor" : "Başlat") {
                            if vm.enableBackgroundAudio {
                                keepAlive.start()
                            }
                            runner.launch(vm: vm, jitAvailable: jitManager.isJITEnabled)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(runner.isRunning)

                        Button("ISO / Kalıp Seç") {
                            showImagePicker = true
                        }
                        .buttonStyle(.bordered)
                    }

                    if !runner.consoleLog.isEmpty {
                        ScrollView {
                            Text(runner.consoleLog)
                                .font(.system(.caption, design: .monospaced))
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .frame(maxHeight: 220)
                        .padding(10)
                        .background(Color.black.opacity(0.45))
                        .cornerRadius(8)
                    }
                }
                .padding()
                .fileImporter(
                    isPresented: $showImagePicker,
                    allowedContentTypes: [.item, .data]
                ) { result in
                    if case .success(let url) = result {
                        try? store.importAnyImage(from: url, to: vm.id)
                    }
                }
            }
        }
    }
}
