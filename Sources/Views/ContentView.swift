import SwiftUI
import UniformTypeIdentifiers

struct ContentView: View {
    @EnvironmentObject private var store: VMStore
    @EnvironmentObject private var runner: QEMURunner
    @EnvironmentObject private var jitManager: JITManager
    @EnvironmentObject private var keepAlive: BackgroundKeepAlive

    @State private var selectedVMID: UUID?
    @State private var showCreateSheet = false
    @State private var showImagePicker = false

    private var activeVMIndex: Int? {
        if let id = selectedVMID, let idx = store.vms.firstIndex(where: { $0.id == id }) {
            return idx
        }
        return store.vms.isEmpty ? nil : 0
    }

    var body: some View {
        NavigationSplitView {
            List(selection: $selectedVMID) {
                Section("Sanal Makineler") {
                    ForEach(store.vms) { vm in
                        HStack(spacing: 12) {
                            ZStack {
                                RoundedRectangle(cornerRadius: 9)
                                    .fill(Color(hex: vm.accentHex))
                                    .frame(width: 38, height: 38)
                                Image(systemName: iconForVM(vm))
                                    .font(.system(size: 17, weight: .semibold))
                                    .foregroundStyle(.white)
                            }

                            VStack(alignment: .leading, spacing: 2) {
                                Text(vm.name)
                                    .font(.headline)
                                    .lineLimit(1)
                                Text(vm.osLabel)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .lineLimit(1)
                            }

                            Spacer()

                            if runner.isRunning && runner.activeVMID == vm.id {
                                Image(systemName: runner.isPaused ? "pause.circle.fill" : "play.circle.fill")
                                    .foregroundStyle(runner.isPaused ? .orange : .green)
                            }
                        }
                        .padding(.vertical, 2)
                        .tag(vm.id)
                        .contextMenu {
                            Button {
                                let copy = store.cloneVM(vm)
                                selectedVMID = copy.id
                            } label: {
                                Label("Kopyala", systemImage: "doc.on.doc")
                            }
                            Button(role: .destructive) {
                                store.deleteVM(vm)
                                if selectedVMID == vm.id {
                                    selectedVMID = store.vms.first?.id
                                }
                            } label: {
                                Label("Sil", systemImage: "trash")
                            }
                        }
                    }
                }
            }
            .listStyle(.sidebar)
            .navigationTitle("UTM · QemuPocket")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button {
                        showCreateSheet = true
                    } label: {
                        Image(systemName: "plus")
                    }
                }
                ToolbarItem(placement: .bottomBar) {
                    HStack(spacing: 6) {
                        Circle()
                            .fill(jitManager.isJITEnabled ? Color.green : Color.orange)
                            .frame(width: 8, height: 8)
                        Text(jitManager.statusDescription)
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
            }
        } detail: {
            if let idx = activeVMIndex {
                let targetVM = store.vms[idx]
                VMDetailView(
                    vm: $store.vms[idx],
                    onPickISO: { showImagePicker = true },
                    onDetachISO: { store.detachISO(from: targetVM.id) },
                    onClone: {
                        let copy = store.cloneVM(targetVM)
                        selectedVMID = copy.id
                    },
                    onDelete: {
                        store.deleteVM(targetVM)
                        selectedVMID = store.vms.first?.id
                    }
                )
            } else {
                // 1:1 UTM Welcome Screen
                VStack(spacing: 18) {
                    Image(systemName: "desktopcomputer")
                        .font(.system(size: 54))
                        .foregroundStyle(.secondary)
                    Text("UTM'e Hoş Geldiniz")
                        .font(.largeTitle.bold())
                    Text("Başlamak için yeni bir sanal makine oluşturun ve cihazınızdaki bir ISO, DMG, IMG veya QCOW2 dosyasını bağlayın.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 420)

                    Button {
                        showCreateSheet = true
                    } label: {
                        Label("Yeni Bir Sanal Makine Oluştur", systemImage: "plus.circle.fill")
                            .font(.headline)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                    }
                    .buttonStyle(.borderedProminent)
                }
                .padding()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .sheet(isPresented: $showCreateSheet) {
            CreateVMSheet { newVM in
                store.addVM(newVM)
                selectedVMID = newVM.id
            }
        }
        .fileImporter(
            isPresented: $showImagePicker,
            allowedContentTypes: [.item, .data]
        ) { result in
            if case .success(let url) = result, let idx = activeVMIndex {
                try? store.importAnyImage(from: url, to: store.vms[idx].id)
            }
        }
        .onAppear {
            if selectedVMID == nil {
                selectedVMID = store.vms.first?.id
            }
        }
    }

    private func iconForVM(_ vm: VirtualMachine) -> String {
        switch vm.osFamily {
        case .macos: return "apple.logo"
        case .windows: return "square.grid.2x2.fill"
        case .linux: return "terminal.fill"
        }
    }
}
