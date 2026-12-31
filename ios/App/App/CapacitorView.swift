import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        BridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Adds the app's own plugins, before the page loads.
final class BridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppLockPlugin())
        bridge?.registerPluginInstance(PushInfoPlugin())
        bridge?.registerPluginInstance(CityFinderPlugin())
        bridge?.registerPluginInstance(WidgetBridgePlugin())
        if let bridge { LaunchTap.shared.pass(to: bridge.notificationRouter) }
    }
}
