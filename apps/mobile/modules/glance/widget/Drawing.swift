import SwiftUI

/// The colours of our screens, light and dark.
enum Tone {
  static let page = both(0xffffff, 0x0f0f0e)
  static let ink = both(0x111110, 0xf2f1ee)
  static let soft = both(0x6d6c66, 0x9b9992)
  static let faint = both(0xa3a29b, 0x5f5e58)
  static let up = both(0x097941, 0x45cf86)
  static let down = both(0xc92a2f, 0xff7a74)

  static func of(_ hex: String) -> Color { Color(uiColor: plain(UInt32(hex.dropFirst(), radix: 16) ?? 0x888888)) }
  private static func both(_ light: UInt32, _ dark: UInt32) -> Color {
    Color(uiColor: UIColor { plain($0.userInterfaceStyle == .dark ? dark : light) })
  }
  private static func plain(_ rgb: UInt32) -> UIColor {
    let part = { (by: UInt32) in CGFloat((rgb >> by) & 0xff) / 255 }
    return UIColor(red: part(16), green: part(8), blue: part(0), alpha: 1)
  }
}

extension Font {
  /// It grows with the size of text they chose, up to what the row still holds.
  static func geist(_ size: CGFloat, _ weight: String = "Medium") -> Font {
    .custom("Geist-\(weight)", size: size, relativeTo: .body)
  }
}

/// A line our server drew, in the size it was drawn for, stretched to the room there is.
struct Line: Shape {
  var d: String
  var box: CGSize

  /// Time runs from left to right in every language.
  var layoutDirectionBehavior: LayoutDirectionBehavior { .fixed }

  func path(in rect: CGRect) -> Path {
    let scan = Scanner(string: d)
    scan.charactersToBeSkipped = CharacterSet(charactersIn: " ,")
    func at() -> CGPoint? {
      guard let x = scan.scanDouble(), let y = scan.scanDouble() else { return nil }
      return CGPoint(
        x: rect.minX + x / box.width * rect.width,
        y: rect.minY + y / box.height * rect.height)
    }
    return Path { path in
      while let what = scan.scanCharacter() {
        if what == "M", let to = at() {
          path.move(to: to)
        } else if what == "C", let a = at(), let b = at(), let to = at() {
          path.addCurve(to: to, control1: a, control2: b)
        } else {
          return
        }
      }
    }
  }
}

struct Logo: View {
  @Environment(\.colorScheme) private var scheme
  var coin: Prices.Coin
  var size: CGFloat

  var body: some View {
    Group {
      if let logo = coin.logo {
        let image = Image(uiImage: logo).resizable().widgetAccentedRenderingMode(.fullColor)
        // Stellar's is black, and on a dark page it's the white one.
        if coin.id == "native" && scheme == .dark { image.colorInvert() } else { image }
      } else {
        Circle().fill(Tone.faint.opacity(0.3))
      }
    }
    .frame(width: size, height: size)
    .clipShape(Circle())
    .accessibilityHidden(true)
  }
}

/// "+0.93%". Its sign says it too, for whoever doesn't see the colour, or chose one colour for the whole home screen.
struct Change: View {
  var coin: Prices.Coin
  var size: CGFloat

  var body: some View {
    Text(coin.change ?? " ")
      .font(.geist(size))
      .foregroundStyle(coin.up == false ? Tone.down : Tone.up)
      .lineLimit(1)
  }
}

/// When these prices were. Grey once that's an hour ago.
struct Clock: View {
  var of: Moment
  var size: CGFloat

  /// In their language, and with twelve or twenty-four hours as they chose for the whole phone.
  private func time(_ when: Date) -> String {
    var its = Locale.Components(identifier: of.says.locale)
    its.hourCycle = Locale.current.hourCycle
    return when.formatted(Date.FormatStyle(date: .omitted, time: .shortened, locale: Locale(components: its)))
  }

  var body: some View {
    if let prices = of.prices {
      Text(time(prices.when))
        .font(.geist(size))
        .foregroundStyle(of.isOld ? Tone.faint : Tone.soft)
        .lineLimit(1)
    }
  }
}

struct Nothing: View {
  var says: Says

  var body: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(says.none).font(.geist(15, "SemiBold")).foregroundStyle(Tone.ink)
      Text(says.later).font(.geist(14)).foregroundStyle(Tone.soft)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .padding(16)
  }
}
