import SwiftUI
import WidgetKit

@main
struct ToujoursWidgets: WidgetBundle {
    var body: some Widget {
        MoodWidget()
        CountdownWidget()
        DistanceWidget()
        AffirmationWidget()
    }
}

struct Entry: TimelineEntry {
    let date: Date
    let situation: Situation
}

/// The same for all four. iOS decides when it really runs; half an hour is a wish.
struct Provider: TimelineProvider {
    private static let every: TimeInterval = 30 * 60

    func placeholder(in context: Context) -> Entry { Entry(date: .now, situation: .known(.example)) }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        // The widget gallery: their own news if there is some, else an example.
        let last = WidgetStore.lastAnswer.flatMap { News.decode($0.data) }
        completion(Entry(date: .now, situation: .known(last ?? .example)))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        Task {
            let situation = await Newsroom.ask()
            let now = Date.now
            var dates: Set<Date> = [now]
            if case .known(let news) = situation {
                // Offline for a while, the widgets still turn over by themselves.
                let midnights = (1...3).compactMap { Calendar.current.date(byAdding: .day, value: $0, to: Calendar.current.startOfDay(for: now)) }
                let turns = midnights + (news.countdown?.turns(after: now) ?? []) + [news.affirmation?.until].compactMap { $0 }
                dates.formUnion(turns.filter { $0 > now && $0 < now.addingTimeInterval(3 * 86_400) })
            }
            let next = min(now.addingTimeInterval(Self.every), dates.filter { $0 > now }.min().map { $0.addingTimeInterval(5) } ?? .distantFuture)
            completion(Timeline(entries: dates.sorted().map { Entry(date: $0, situation: situation) }, policy: .after(next)))
        }
    }
}

private func link(_ path: String) -> URL? {
    var parts = URLComponents(string: "toujours://open")
    parts?.queryItems = [URLQueryItem(name: "path", value: path)]
    return parts?.url
}

private struct Frame<Face: View>: View {
    @Environment(\.widgetFamily) private var family
    let path: String
    let subject: LockSubject
    let entry: Entry
    @ViewBuilder let face: (Bool) -> Face
    var body: some View {
        switch family {
        case .accessoryCircular: lock(.circle)
        case .accessoryRectangular: lock(.rectangle)
        case .accessoryInline: lock(.line)
        default: face(family == .systemMedium).widgetURL(link(path)).containerBackground(Color("Paper"), for: .widget)
        }
    }

    private func lock(_ shape: LockShape) -> some View {
        LockFace(subject: subject, situation: entry.situation, now: entry.date, shape: shape)
            .widgetURL(link(path)).containerBackground(.clear, for: .widget)
    }
}

private let everywhere: [WidgetFamily] = [.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline]

struct MoodWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "mood", provider: Provider()) { entry in
            Frame(path: "/together/check-ins", subject: .mood, entry: entry) { MoodFace(situation: entry.situation, now: entry.date, wide: $0) }
        }
        .configurationDisplayName("mood.name").description("mood.description").supportedFamilies(everywhere)
    }
}

struct CountdownWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "countdown", provider: Provider()) { entry in
            Frame(path: "/", subject: .countdown, entry: entry) { CountdownFace(situation: entry.situation, now: entry.date, wide: $0) }
        }
        .configurationDisplayName("countdown.name").description("countdown.description").supportedFamilies(everywhere)
    }
}

struct DistanceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "distance", provider: Provider()) { entry in
            Frame(path: "/together", subject: .distance, entry: entry) { DistanceFace(situation: entry.situation, wide: $0) }
        }
        .configurationDisplayName("distance.name").description("distance.description").supportedFamilies(everywhere)
    }
}

struct AffirmationWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "affirmation", provider: Provider()) { entry in
            Frame(path: "/", subject: .affirmation, entry: entry) { AffirmationFace(situation: entry.situation, now: entry.date, wide: $0) }
        }
        .configurationDisplayName("affirmation.name").description("affirmation.description")
        // A sentence fits neither a circle nor the line above the clock.
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}
