import SwiftUI
import WidgetKit

/// The four widgets on the Lock Screen. iOS draws everything there in one tint, so they use no
/// colours of their own: only strong and soft.
enum LockShape { case circle, rectangle, line }

enum LockSubject { case mood, countdown, distance, affirmation }

struct LockFace: View {
    let subject: LockSubject
    let situation: Situation
    let now: Date
    let shape: LockShape

    var body: some View {
        Group {
            switch situation {
            case .signedOut: nothing(Words(nil).signedOut)
            case .unknown: nothing(Words(nil).unknown)
            case .known(let news):
                let words = Words(news)
                switch subject {
                case .mood: mood(news, words)
                case .countdown: countdown(news, words)
                case .distance: distance(news, words)
                case .affirmation: affirmation(news, words)
                }
            }
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: The four

    @ViewBuilder private func mood(_ news: News, _ words: Words) -> some View {
        let name = news.partner ?? words.partner
        if let mood = news.mood {
            let shown = words.mood(mood.mood)
            Group {
                switch shape {
                case .circle: LockCircle { LockIcon(name: shown.icon, size: 30) }.accessibilityLabel("\(name), \(shown.name)")
                case .line: Text(verbatim: "\(name) · \(shown.name)")
                case .rectangle:
                    HStack(spacing: 10) {
                        LockIcon(name: shown.icon, size: 30)
                        LockLines(top: name, main: shown.name, bottom: words.when(mood.at, now: now))
                    }
                }
            }
            .privacySensitive()
        } else {
            nothing(words.noMood(name))
        }
    }

    @ViewBuilder private func countdown(_ news: News, _ words: Words) -> some View {
        if let countdown = news.countdown, countdown.phase(at: now) != .past {
            let phase = countdown.phase(at: now)
            switch shape {
            case .circle:
                LockCircle {
                    switch phase {
                    case .days(let days): LockFigure(value: days.formatted(.number.locale(words.locale)), unit: words.days(days))
                    case .hours:
                        // A running clock doesn't shrink to fit: whole hours, then the last hour's minutes.
                        let hours = Int(countdown.startAt.timeIntervalSince(now) / 3600)
                        if hours > 0 {
                            LockFigure(value: String(hours), unit: words.hours(hours))
                        } else {
                            clock(countdown).font(Type.label(14)).monospacedDigit().multilineTextAlignment(.center).lineLimit(1)
                        }
                    default: LockIcon(name: "date-\(countdown.icon ?? "heart")", size: 28)
                    }
                }
                .accessibilityLabel(Text(verbatim: countdown.title) + Text(verbatim: ", ") + left(countdown, phase, words))
            case .line: left(countdown, phase, words) + Text(verbatim: " · \(countdown.title)")
            case .rectangle:
                LockLines(top: countdown.title, main: left(countdown, phase, words), bottom: words.day(countdown.startAt, zone: countdown.timezone))
            }
        } else {
            nothing(words.noCountdown)
        }
    }

    @ViewBuilder private func distance(_ news: News, _ words: Words) -> some View {
        if let distance = news.distance {
            let length = words.length(distance), cities = [distance.mine, distance.theirs].map(words.city)
            Group {
                switch shape {
                case .circle: LockCircle { LockFigure(value: length.value, unit: length.unit) }
                case .line: Text(verbatim: "\(length.value)\u{A0}\(length.unit) · \(cities[1])")
                case .rectangle: LockLines(top: words.distance, main: "\(length.value)\u{A0}\(length.unit)", bottom: cities.joined(separator: " – "))
                }
            }
            .privacySensitive()
        } else {
            nothing(words.noDistance)
        }
    }

    @ViewBuilder private func affirmation(_ news: News, _ words: Words) -> some View {
        if let affirmation = news.affirmation, let text = affirmation.text, now < affirmation.until {
            Text(text).font(Type.italic(16)).minimumScaleFactor(0.7).widgetAccentable()
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).privacySensitive()
        } else {
            nothing(words.noAffirmation)
        }
    }

    // MARK: Shared

    /// No room for a sentence in a circle: the brand's letter stands there.
    @ViewBuilder private func nothing(_ why: String) -> some View {
        switch shape {
        case .circle: LockCircle { Text(verbatim: "t").font(Type.italic(32)).padding(.bottom, 4) }.accessibilityLabel(why)
        case .line: Text(verbatim: why)
        case .rectangle:
            Text(why).font(Type.italic(15)).foregroundStyle(.secondary).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }

    private func clock(_ countdown: News.Countdown) -> Text { Text(timerInterval: now...countdown.startAt, countsDown: true) }

    private func left(_ countdown: News.Countdown, _ phase: News.Countdown.Phase, _ words: Words) -> Text {
        switch phase {
        case .days(let days): Text(verbatim: "\(days.formatted(.number.locale(words.locale)))\u{A0}\(words.days(days))")
        case .hours: clock(countdown)
        case .today: Text(verbatim: words.today)
        case .now, .past: Text(verbatim: words.now)
        }
    }
}

private struct LockCircle<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            content.widgetAccentable().padding(7)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .clipShape(Circle())
    }
}

private struct LockFigure: View {
    let value: String
    let unit: String
    var body: some View {
        VStack(spacing: -3) {
            Text(value).font(Type.serif(value.count > 3 ? 18 : 25)).lineLimit(1).minimumScaleFactor(0.5).padding(.horizontal, 1)
            Text(unit).font(Type.label(10)).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
}

private struct LockIcon: View {
    let name: String
    let size: CGFloat
    var body: some View { Image(name).resizable().scaledToFit().frame(width: size, height: size).widgetAccentable().accessibilityHidden(true) }
}

private struct LockLines: View {
    let top: String
    let main: Text
    let bottom: String
    init(top: String, main: Text, bottom: String) { (self.top, self.main, self.bottom) = (top, main, bottom) }
    init(top: String, main: String, bottom: String) { self.init(top: top, main: Text(verbatim: main), bottom: bottom) }
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(top).font(Type.label(12)).lineLimit(1).minimumScaleFactor(0.85)
            main.font(Type.serif(24)).lineLimit(1).minimumScaleFactor(0.6).widgetAccentable()
            Text(bottom).font(Type.note(12)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}
