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
                Section("Sanal Makineler (\(store.vms.count))") {
                    ForEach(store.vms) { vm in
                        HStack(spacing: 12) {
                            ZStack {
                                RoundedRectangle(cornerRadius: 8)
                                    .fill(Color(hex: vm.accentHex))
                                    .frame(width: 34, height: 34)
                                Text(String(vm.name.prefix(1)).uppercased())
                                    .font(.subheadline.bold())
                                    .foregroundStyle(.white)
                            }

                            VStack(alignment: .leading, spacing: 3) {
                                HStack {
                                    Text(vm.name)
                                        .font(.headline)
                                    Spacer()
                                    if runner.isRunning && runner.activeVMID == vm.id {
                                        Text(runner.isPaused ? "Duraklatıldı" : "Çalışıyor")
                                            .font(.caption2.weight(.semibold))
                                            .foregroundStyle(runner.isPaused ? .orange : .green)
                                    }
                                }
                                Text(vm.osLabel)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .lineLimit(1)
                                Text("\(vm.arch.rawValue) · \(vm.ramMB / 1024) GB RAM")
                                    .font(.caption2.monospaced())
                                    .foregroundStyle(.secondary)
                            }
                        }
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
            .navigationTitle("QemuPocket")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button {
                        showCreateSheet = true
                    } label: {
                        Label("Yeni VM", systemImage: "plus")
                    }
                }
                ToolbarItem(placement: .bottomBar) {
                    HStack(spacing: 6) {
                        Circle()
                            .fill(jitManager.isJITEnabled ? Color.green : Color.orange)
                            .frame(width: 7, height: 7)
                        Text(jitManager.statusDescription)
                            .font(.caption2)
                            .foregroundStyle(jitManager.isJITEnabled ? .green : .orange)
                            .lineLimit(1)
                    }
                }
            }
        } detail: {
            if let idx = activeVMIndex {
                VMDetailView(
                    vm: $store.vms[idx],
                    onPickISO: { showImagePicker = true },
                    onDetachISO: { store.detachISO(from: store.vms[idx].id) }
                )
            } else {
                VStack(spacing: 16) {
                    Image(systemName: "desktopcomputer")
                        .font(.system(size: 48))
                        .foregroundStyle(.secondary)
                    Text("Henüz sanal makine yok")
                        .font(.title2.bold())
                    Text("Dahili ISO içermez. Yeni bir sanal makine oluşturup cihazınızdaki herhangi bir ISO, DMG, IMG veya QCOW2 dosyasını bağlayın.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 420)
                    Button {
                        showCreateSheet = true
                    } label: {
                        Label("Yeni VM Oluştur", systemImage: "plus")
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                    }
                    .buttonStyle(.borderedProminent)
                }
                .padding()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color(red: 0.04, green: 0.047, blue: 0.063))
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
}
