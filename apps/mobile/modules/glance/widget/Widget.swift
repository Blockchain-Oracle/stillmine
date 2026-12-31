import AppIntents
import SwiftUI
import WidgetKit

@main
struct Glances: WidgetBundle {
  var body: some Widget {
    OneCoin()
    Coins()
  }
}

/// One picture on the home screen, and from when on it's that one.
struct Moment: TimelineEntry {
  var date: Date
  var says: Says
  var prices: Prices?
  var isOld = false

  private static let old: TimeInterval = 60 * 60
  /// The phone decides in the end. It's more like fifteen minutes to an hour.
  private static let next: TimeInterval = 15 * 60

  static func now(rows: Int = 0, _ ids: (Says) -> [String]) async -> Moment {
    let says = Says.now
    let prices = await says.prices(ids(says), rows: rows)
    return Moment(date: .now, says: says, prices: prices, isOld: prices.map { -$0.when.timeIntervalSinceNow > old } ?? false)
  }
  /// This one, and the same with its time in grey for when nobody could ask again.
  var line: Timeline<Moment> {
    var all = [self]
    if let prices, !isOld {
      var later = self
      later.date = prices.when.addingTimeInterval(Moment.old)
      later.isOld = true
      all.append(later)
    }
    return Timeline(entries: all, policy: .after(date.addingTimeInterval(Moment.next)))
  }
}

extension View {
  fileprivate func onHome(_ says: Says) -> some View {
    environment(\.locale, Locale(identifier: says.locale))
      .environment(\.layoutDirection, says.right ? .rightToLeft : .leftToRight)
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
      .monospacedDigit()
      .containerBackground(Tone.page, for: .widget)
  }
}

// One coin, with its whole day

/// The coins they watch, by their names. A name is what iOS keeps: of a type of our own it gave back nothing at all.
struct Watched: DynamicOptionsProvider {
  func results() async -> [String] { Says.now.names.map(\.name) }
  /// What it shows before they choose, so its settings say so.
  func defaultResult() async -> String? { Says.now.names.first?.name }
}
struct PickCoin: WidgetConfigurationIntent {
  static let title: LocalizedStringResource = "Coin"
  @Parameter(title: "Coin", optionsProvider: Watched()) var coin: String?
}

struct OneCoin: Widget {
  struct Times: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> Moment { Moment(date: .now, says: .now) }
    func snapshot(for picked: PickCoin, in context: Context) async -> Moment { await moment(picked) }
    func timeline(for picked: PickCoin, in context: Context) async -> Timeline<Moment> { await moment(picked).line }
    private func moment(_ picked: PickCoin) async -> Moment {
      await Moment.now { [$0.id(of: picked.coin) ?? $0.stars.first?.id ?? "BTC"] }
    }
  }

  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "coin", intent: PickCoin.self, provider: Times()) { it in
      One(it: it).onHome(it.says)
    }
    .configurationDisplayName("One coin")
    .description("What it costs, and its last day.")
    .supportedFamilies([.systemSmall])
    .contentMarginsDisabled()
  }
}

struct One: View {
  var it: Moment

  var body: some View {
    if let coin = it.prices?.coins.first {
      GeometryReader { room in
        ZStack(alignment: .bottom) {
          Day(coin: coin).frame(height: room.size.height * 0.4)
          VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 7) {
              Logo(coin: coin, size: 24)
              Text(coin.code).font(.geist(14, "SemiBold")).foregroundStyle(Tone.ink).lineLimit(1)
              Spacer(minLength: 2)
              Clock(of: it, size: 12).layoutPriority(1)
            }
            Text(coin.price)
              .font(.geist(27, "SemiBold"))
              .tracking(-0.9)
              .foregroundStyle(Tone.ink)
              .lineLimit(1)
              .minimumScaleFactor(0.5)
              .padding(.top, 6)
            Change(coin: coin, size: 13)
          }
          .padding(.horizontal, 16)
          .padding(.top, 14)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
      }
      .accessibilityElement(children: .combine)
      .widgetURL(coin.link)
    } else {
      Nothing(says: it.says)
    }
  }
}

/// The line of its last day, with the threads hanging under it.
struct Day: View {
  var coin: Prices.Coin
  private let box = CGSize(width: 164, height: 66)

  var body: some View {
    ZStack {
      ForEach(coin.under ?? [], id: \.self) { thread in
        Line(d: thread.d, box: box).stroke(Tone.of(coin.tint), lineWidth: 1).opacity(thread.pale)
      }
      Line(d: coin.line ?? "", box: box)
        .stroke(Tone.ink, style: StrokeStyle(lineWidth: 2.2, lineCap: .round, lineJoin: .round))
    }
    .accessibilityHidden(true)
  }
}

// The first ones they watch, each a row

struct Coins: Widget {
  struct Times: TimelineProvider {
    func placeholder(in context: Context) -> Moment { Moment(date: .now, says: .now) }
    func getSnapshot(in context: Context, completion: @escaping (Moment) -> Void) {
      Task { completion(await moment(context)) }
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Moment>) -> Void) {
      Task { completion(await moment(context).line) }
    }
    private func moment(_ context: Context) async -> Moment {
      let most = context.family == .systemLarge ? 6 : 3
      return await Moment.now(rows: most) { $0.stars.prefix(most).map(\.id) }
    }
  }

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "coins", provider: Times()) { it in
      Rows(it: it).onHome(it.says)
    }
    .configurationDisplayName("Watchlist")
    .description("The coins you watch, and then the best known ones.")
    .supportedFamilies([.systemMedium, .systemLarge])
    .contentMarginsDisabled()
  }
}

struct Rows: View {
  @Environment(\.widgetFamily) private var family
  var it: Moment
  private var most: Int { family == .systemLarge ? 6 : 3 }

  var body: some View {
    if let coins = it.prices?.coins.prefix(most), !coins.isEmpty {
      VStack(spacing: 0) {
        ForEach(coins) { coin in
          Link(destination: coin.link) { Row(coin: coin) }
        }
        HStack {
          Spacer()
          Clock(of: it, size: 11)
        }
        .frame(height: 14)
      }
      .padding(EdgeInsets(top: 11, leading: 16, bottom: 9, trailing: 16))
    } else {
      Nothing(says: it.says)
    }
  }
}

struct Row: View {
  var coin: Prices.Coin

  var body: some View {
    HStack(spacing: 10) {
      Logo(coin: coin, size: 28)
      Text(coin.name)
        .font(.geist(15))
        .tracking(-0.15)
        .foregroundStyle(Tone.ink)
        .lineLimit(1)
        .frame(maxWidth: .infinity, alignment: .leading)
      Line(d: coin.row ?? "", box: CGSize(width: 76, height: 30))
        .stroke(Tone.of(coin.tint), style: StrokeStyle(lineWidth: 1.8, lineCap: .round, lineJoin: .round))
        .frame(width: 76, height: 30)
        .accessibilityHidden(true)
      VStack(alignment: .trailing, spacing: 0) {
        Text(coin.price).font(.geist(15)).foregroundStyle(Tone.ink).lineLimit(1).minimumScaleFactor(0.7)
        Change(coin: coin, size: 12)
      }
      .frame(width: 88, alignment: .trailing)
    }
    .frame(maxHeight: .infinity)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}
