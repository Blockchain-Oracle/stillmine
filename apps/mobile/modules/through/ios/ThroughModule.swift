import ExpoModulesCore
import UIKit

/// A round goes on without its page. So the page becomes the plus, which shows it from then on, and comes out of it again.
/// The page that leaves is held as a picture over the one that comes, and the phone cuts it to a circle.
public class ThroughModule: Module {
  private var held: UIView?

  public func definition() -> ModuleDefinition {
    Name("StillmineThrough")

    /// From here on they see the page as it is now, whatever changes behind it.
    AsyncFunction("hold") { () -> Bool in
      self.drop()
      let windows = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }
      guard let window = windows.first, let picture = window.snapshotView(afterScreenUpdates: false) else { return false }
      let all = UIView(frame: window.bounds)
      picture.frame = all.bounds
      all.addSubview(picture)
      window.addSubview(all)
      self.held = all
      return true
    }.runOnQueue(.main)

    /// `out`: the next page comes out of that place. Otherwise the held one goes into it. `small` is what's left of it.
    AsyncFunction("go") { (x: Double, y: Double, small: Double, out: Bool) in
      guard let all = self.held else { return }
      let (wide, high) = (all.bounds.width, all.bounds.height)
      let far = hypot(max(x, wide - x), max(y, high - y))
      let cut = CAShapeLayer()
      cut.frame = all.bounds
      cut.fillRule = .evenOdd
      func path(_ r: Double) -> CGPath {
        let path = CGMutablePath()
        if out { path.addRect(all.bounds) }
        path.addEllipse(in: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r))
        return path
      }
      let (from, to) = out ? (small, far) : (far, small)
      cut.path = path(to)
      all.layer.mask = cut

      CATransaction.begin()
      CATransaction.setCompletionBlock { [weak self] in
        // Another one may be held by now.
        if self?.held === all { self?.held = nil }
        all.removeFromSuperview()
      }
      let moves = CABasicAnimation(keyPath: "path")
      moves.fromValue = path(from)
      moves.toValue = path(to)
      moves.duration = out ? 0.46 : 0.42
      moves.timingFunction =
        out
        ? CAMediaTimingFunction(controlPoints: 0.4, 0, 0.1, 1)
        : CAMediaTimingFunction(controlPoints: 0.5, 0, 0.2, 1)
      cut.add(moves, forKey: "path")
      CATransaction.commit()
    }.runOnQueue(.main)

    /// There's no plus on the page that came: the held one is just gone.
    AsyncFunction("drop") { self.drop() }.runOnQueue(.main)
  }

  private func drop() {
    held?.removeFromSuperview()
    held = nil
  }
}
