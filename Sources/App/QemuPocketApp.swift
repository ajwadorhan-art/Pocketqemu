import SwiftUI

@main
struct QemuPocketApp: App {
    @StateObject private var store = VMStore()
    @StateObject private var runner = QEMURunner()
    @StateObject private var jitManager = JITManager()
    @StateObject private var keepAlive = BackgroundKeepAlive()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .environmentObject(runner)
                .environmentObject(jitManager)
                .environmentObject(keepAlive)
                .preferredColorScheme(.dark)
                .onAppear {
                    jitManager.refreshStatus()
                    store.ensurePreinstalledUbuntu()
                }
                .onOpenURL { url in
                    if url.scheme == "qemupocket" && url.host == "jit-enabled" {
                        jitManager.refreshStatus()
                    }
                }
        }
    }
}
