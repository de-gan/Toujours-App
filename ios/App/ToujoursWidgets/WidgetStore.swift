import Foundation
import Security

/// What the app gives the widgets so they can ask for news by themselves (in both targets).
/// The key opens `widget_state()` and nothing else; it isn't the person's session.
struct WidgetAccess: Codable, Equatable {
    var url: URL
    var publishableKey: String
    var key: String
    /// Whose it is, so that someone else signing in on this iPhone gets their own.
    var user: String
}

/// Shared by the app and its widgets through the App Group: the key in the Keychain, the last
/// answer in a file. Both are readable while the iPhone is locked, once it has been unlocked.
enum WidgetStore {
    static let group = "group.toujours.app"

    private static let item: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword,
        kSecAttrService: "toujours.widgets",
        kSecAttrAccount: "access",
        kSecAttrAccessGroup: group,
    ]
    private static var file: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("widget-state.json")
    }

    static var access: WidgetAccess? {
        var found: CFTypeRef?
        let query = item.merging([kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]) { $1 }
        guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
        return try? JSONDecoder().decode(WidgetAccess.self, from: data)
    }

    static func save(_ access: WidgetAccess) -> Bool {
        guard let data = try? JSONEncoder().encode(access) else { return false }
        clear()
        let new = item.merging([kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 }
        return SecItemAdd(new as CFDictionary, nil) == errSecSuccess
    }

    /// The key and everything it brought.
    static func clear() {
        SecItemDelete(item as CFDictionary)
        if let file { try? FileManager.default.removeItem(at: file) }
    }

    static var lastAnswer: (data: Data, at: Date)? {
        guard let file, let data = try? Data(contentsOf: file),
              let at = try? FileManager.default.attributesOfItem(atPath: file.path)[.modificationDate] as? Date
        else { return nil }
        return (data, at)
    }

    static func keep(answer: Data) {
        guard let file else { return }
        try? answer.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    /// The app has just been used: whatever the widgets know may be old.
    static func outdate() {
        if let file { try? FileManager.default.setAttributes([.modificationDate: Date.distantPast], ofItemAtPath: file.path) }
    }
}
