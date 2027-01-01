import Foundation

/// What `widget_state()` answers (supabase/migrations/20270110120000_widgets.sql).
struct News: Codable, Equatable {
    struct Mood: Codable, Equatable { var mood: String; var at: Date }
    struct Countdown: Codable, Equatable {
        var title: String
        var startAt: Date
        var endAt: Date?
        var timezone: String
        var icon: String?
    }
    struct Distance: Codable, Equatable { var km: Int; var unit: String; var mine: String; var theirs: String }
    struct Affirmation: Codable, Equatable { var text: String?; var until: Date }

    var locale: String
    var partner: String?
    var mood: Mood?
    var countdown: Countdown?
    var distance: Distance?
    var affirmation: Affirmation?

    static func decode(_ data: Data) -> News? {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        decoder.dateDecodingStrategy = .custom { decoder in
            let text = try decoder.singleValueContainer().decode(String.self)
            // Postgres gives up to six decimals, which Apple's parser doesn't take. Seconds are enough.
            let plain = text.replacingOccurrences(of: #"\.\d+"#, with: "", options: .regularExpression)
            guard let date = ISO8601DateFormatter().date(from: plain) else {
                throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "date"))
            }
            return date
        }
        return try? decoder.decode(News.self, from: data)
    }
}

enum Situation: Equatable {
    /// Nobody is signed in here, or the key was cancelled.
    case signedOut
    /// Never reached the server yet.
    case unknown
    case known(News)
}

enum Newsroom {
    /// Four widgets refresh together; one question is enough.
    private static let fresh: TimeInterval = 60

    static func ask() async -> Situation {
        guard let access = WidgetStore.access else { return .signedOut }
        let last = WidgetStore.lastAnswer
        if let last, abs(last.at.timeIntervalSinceNow) < fresh, let news = News.decode(last.data) { return .known(news) }

        var request = URLRequest(url: access.url.appendingPathComponent("rest/v1/rpc/widget_state"), timeoutInterval: 15)
        request.httpMethod = "POST"
        request.cachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        request.setValue(access.publishableKey, forHTTPHeaderField: "apikey")
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        request.httpBody = try? JSONEncoder().encode(["p_key": access.key])

        if let (data, response) = try? await URLSession(configuration: .ephemeral).data(for: request), (response as? HTTPURLResponse)?.statusCode == 200 {
            if let news = News.decode(data) {
                // Signed out while this was on its way: nothing is kept.
                guard WidgetStore.access == access else { return .signedOut }
                WidgetStore.keep(answer: data)
                return .known(news)
            }
            if String(decoding: data, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines) == "null" {
                // Cancelled or forgotten. The app gets a new key the next time it is opened.
                if WidgetStore.access == access { WidgetStore.clear() }
                return .signedOut
            }
        }
        // Offline: the last answer, if there is one.
        return last.flatMap { News.decode($0.data) }.map(Situation.known) ?? .unknown
    }
}

extension News.Countdown {
    enum Phase: Equatable { case days(Int), hours, today, now, past }

    private func calendar() -> Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: timezone) ?? .current
        return calendar
    }

    /// The rules of features/countdowns/time.ts: whole days left, and "today" by the calendar where it happens.
    func phase(at date: Date) -> Phase {
        if let endAt, date >= startAt, date < endAt { return .now }
        let left = startAt.timeIntervalSince(date)
        if left >= 86_400 { return .days(Int(left / 86_400)) }
        if left > 0 { return .hours }
        return calendar().isDate(date, inSameDayAs: startAt) ? .today : .past
    }

    /// The moments its widget reads differently.
    func turns(after date: Date) -> [Date] {
        let days = max(0, Int(startAt.timeIntervalSince(date) / 86_400))
        let each = (0...3).map { startAt.addingTimeInterval(-86_400 * Double(days - $0)) }.filter { $0 <= startAt }
        let over = calendar().dateInterval(of: .day, for: startAt)?.end
        let hours = (1...23).map { startAt.addingTimeInterval(-3600 * Double($0)) }
        return each + hours + [startAt, over, endAt].compactMap { $0 }
    }
}
