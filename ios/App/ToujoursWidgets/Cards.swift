import SwiftUI
import WidgetKit

/// The four widgets' faces. Quiet paper, Newsreader for words and numbers, Manrope for labels,
/// one tone each: the same as their sections in Toujours.
enum Type {
    static func label(_ size: CGFloat = 12) -> Font { .custom("Manrope-SemiBold", fixedSize: size) }
    static func note(_ size: CGFloat = 12) -> Font { .custom("Manrope-Medium", fixedSize: size) }
    static func serif(_ size: CGFloat) -> Font { .custom("Newsreader16pt-Regular", fixedSize: size) }
    static func numeral(_ size: CGFloat) -> Font { .custom("NewsreaderRoman-Light", fixedSize: size) }
    static func italic(_ size: CGFloat) -> Font { .custom("Newsreader16pt-Italic", fixedSize: size) }
}

/// Shows the news, or a sentence saying why there is none.
struct Face<Content: View>: View {
    let situation: Situation
    @ViewBuilder let content: (News, Words) -> Content

    var body: some View {
        switch situation {
        case .known(let news): content(news, Words(news))
        case .signedOut: Quiet(text: Words(nil).signedOut)
        case .unknown: Quiet(text: Words(nil).unknown)
        }
    }
}

struct Quiet: View {
    let text: String
    var body: some View {
        Text(text).font(Type.italic(17)).foregroundStyle(Color("InkSoft")).lineSpacing(1)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

private struct Label: View {
    let text: String
    var tone = "InkSoft"
    var body: some View { Text(text).font(Type.label()).foregroundStyle(Color(tone)).lineLimit(1) }
}

private struct Icon: View {
    let name: String
    let size: CGFloat
    let tone: String
    var body: some View {
        Image(name).resizable().scaledToFit().frame(width: size, height: size).foregroundStyle(Color(tone)).accessibilityHidden(true)
    }
}

struct MoodFace: View {
    let situation: Situation
    let now: Date
    let wide: Bool

    var body: some View {
        Face(situation: situation) { news, words in
            let name = news.partner ?? words.partner
            if let mood = news.mood {
                let shown = words.mood(mood.mood)
                HStack(alignment: .center, spacing: 16) {
                    VStack(alignment: .leading, spacing: 0) {
                        Label(text: name, tone: "Rosewood")
                        Spacer(minLength: 6)
                        if !wide { Icon(name: shown.icon, size: 34, tone: "Rosewood").padding(.bottom, 8) }
                        Text(shown.name).font(Type.serif(wide ? 36 : 27)).foregroundStyle(Color("Ink")).lineLimit(1).minimumScaleFactor(0.6)
                        Text(words.when(mood.at, now: now)).font(Type.note()).foregroundStyle(Color("InkSoft")).lineLimit(1).minimumScaleFactor(0.8).padding(.top, 2)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                    if wide { Icon(name: "\(shown.icon)-large", size: 72, tone: "Rosewood").padding(.trailing, 8) }
                }
                .privacySensitive()
                .accessibilityElement(children: .combine)
            } else {
                Quiet(text: words.noMood(name))
            }
        }
    }
}

struct CountdownFace: View {
    let situation: Situation
    let now: Date
    let wide: Bool

    var body: some View {
        Face(situation: situation) { news, words in
            if let countdown = news.countdown, countdown.phase(at: now) != .past {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(alignment: .top, spacing: 8) {
                        Text(countdown.title).font(Type.serif(wide ? 22 : 17)).foregroundStyle(Color("Ink")).lineLimit(2).minimumScaleFactor(0.85)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        if let icon = countdown.icon { Icon(name: "date-\(icon)", size: wide ? 24 : 18, tone: "Brand").padding(.top, 2) }
                    }
                    Spacer(minLength: 4)
                    left(countdown, words)
                    Text(words.day(countdown.startAt, zone: countdown.timezone)).font(Type.note()).foregroundStyle(Color("InkSoft"))
                        .lineLimit(1).minimumScaleFactor(0.7)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .accessibilityElement(children: .combine)
            } else {
                Quiet(text: words.noCountdown)
            }
        }
    }

    @ViewBuilder private func left(_ countdown: News.Countdown, _ words: Words) -> some View {
        let size: CGFloat = wide ? 60 : 50
        switch countdown.phase(at: now) {
        case .days(let days):
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(days.formatted(.number.locale(words.locale))).font(Type.numeral(size)).foregroundStyle(Color("Brand")).lineLimit(1).minimumScaleFactor(0.6)
                Text(words.days(days)).font(Type.italic(wide ? 22 : 19)).foregroundStyle(Color("InkSoft"))
            }
        case .hours:
            // Ticks by itself, without a refresh.
            Text(timerInterval: now...countdown.startAt, countsDown: true).font(Type.numeral(wide ? 48 : 34)).monospacedDigit()
                .foregroundStyle(Color("Brand")).lineLimit(1).minimumScaleFactor(0.6).padding(.bottom, 4)
        case .today: Text(words.today).font(Type.serif(wide ? 40 : 29)).foregroundStyle(Color("Brand")).lineLimit(1).minimumScaleFactor(0.6).padding(.bottom, 4)
        case .now, .past: Text(words.now).font(Type.serif(wide ? 40 : 29)).foregroundStyle(Color("Brand")).lineLimit(1).minimumScaleFactor(0.6).padding(.bottom, 4)
        }
    }
}

struct DistanceFace: View {
    let situation: Situation
    let wide: Bool

    var body: some View {
        Face(situation: situation) { news, words in
            if let distance = news.distance {
                let length = words.length(distance)
                VStack(alignment: .leading, spacing: 0) {
                    Label(text: words.distance)
                    Spacer(minLength: 4)
                    HStack(alignment: .firstTextBaseline, spacing: 5) {
                        Text(length.value).font(Type.numeral(wide ? 46 : 40)).foregroundStyle(Color("Ink"))
                        Text(length.unit).font(Type.italic(wide ? 22 : 18)).foregroundStyle(Color("InkSoft"))
                    }
                    .lineLimit(1).minimumScaleFactor(0.6)
                    if wide {
                        Arc().stroke(Color("InkFaint"), style: StrokeStyle(lineWidth: 1.2, lineCap: .round, dash: [2, 5])).frame(height: 18)
                            .overlay(alignment: .bottomLeading) { Dot(tone: "Sage") }.overlay(alignment: .bottomTrailing) { Dot(tone: "Clay") }
                            .padding(.bottom, 6)
                        HStack(alignment: .top) {
                            City(name: distance.mine, tone: "Sage")
                            Spacer(minLength: 12)
                            City(name: distance.theirs, tone: "Clay")
                        }
                    } else {
                        VStack(alignment: .leading, spacing: 2) { City(name: distance.mine, tone: "Sage"); City(name: distance.theirs, tone: "Clay") }.padding(.top, 6)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .privacySensitive()
                .accessibilityElement(children: .combine)
            } else {
                Quiet(text: words.noDistance)
            }
        }
    }

    private struct City: View {
        let name: String
        let tone: String
        /// "Lyon, France" is "Lyon" here.
        var body: some View {
            Text(name.split(separator: ",").first.map(String.init) ?? name).font(Type.label()).foregroundStyle(Color(tone)).lineLimit(1).minimumScaleFactor(0.8)
        }
    }

    private struct Dot: View {
        let tone: String
        var body: some View { Circle().fill(Color(tone)).frame(width: 6, height: 6).offset(y: 3) }
    }

    private struct Arc: Shape {
        func path(in rect: CGRect) -> Path {
            Path { path in
                path.move(to: CGPoint(x: rect.minX + 3, y: rect.maxY))
                path.addQuadCurve(to: CGPoint(x: rect.maxX - 3, y: rect.maxY), control: CGPoint(x: rect.midX, y: rect.minY - rect.height))
            }
        }
    }
}

struct AffirmationFace: View {
    let situation: Situation
    let now: Date
    let wide: Bool

    var body: some View {
        Face(situation: situation) { news, words in
            if let affirmation = news.affirmation, let text = affirmation.text, now < affirmation.until {
                VStack(alignment: .leading, spacing: 0) {
                    Label(text: words.affirmation)
                    Spacer(minLength: 6)
                    Text(text).font(Type.italic(wide ? 25 : 19)).foregroundStyle(Color("Ink")).lineSpacing(1).minimumScaleFactor(0.6)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Spacer(minLength: 0)
                }
                .privacySensitive()
                .accessibilityElement(children: .combine)
            } else {
                Quiet(text: words.noAffirmation)
            }
        }
    }
}
