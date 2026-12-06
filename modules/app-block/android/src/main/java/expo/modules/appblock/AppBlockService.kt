package expo.modules.appblock

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * "GroupMate focus" in Accessibility settings: pauses the apps the student
 * picked while a focus session runs.
 *
 * - Whole app: when a paused app comes to the front, GroupMate is brought
 *   over it (the paused screen, XPaused).
 * - Reels / Shorts: when Instagram or YouTube shows its Reels or Shorts
 *   player, the service presses Back and then brings GroupMate over it.
 *
 * Outside a session (and before one) it listens to GroupMate's own package
 * only, so it hears nothing from other apps. It reads no text: only which
 * app is in front and, for Instagram and YouTube, whether a Reels / Shorts
 * view is on screen.
 */
class AppBlockService : AccessibilityService() {
  private val handler = Handler(Looper.getMainLooper())
  private var config: AppBlockStore.Config? = null
  private var lastPkg: String? = null
  private var lastAt = 0L
  private var reelsPending = false

  private val wake = Runnable { reload() }
  private val reelsCheck = Runnable {
    reelsPending = false
    checkFront()
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
    reload()
  }

  override fun onUnbind(intent: Intent?): Boolean {
    clear()
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    clear()
    super.onDestroy()
  }

  override fun onInterrupt() {}

  private fun clear() {
    if (instance === this) instance = null
    handler.removeCallbacksAndMessages(null)
  }

  /** Reads the store again and listens to the paused apps only while the session lasts. */
  fun reload() {
    val c = AppBlockStore.read(this)
    config = c
    val now = System.currentTimeMillis()
    val live = c.live(now)
    try {
      val info = serviceInfo
      if (info != null) {
        info.packageNames = if (live) c.watched().toTypedArray() else arrayOf(packageName)
        info.eventTypes = if (live) {
          AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
        } else {
          AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
        }
        serviceInfo = info
      }
    } catch (e: Exception) {
      // The events are still checked against the store below.
    }
    handler.removeCallbacks(wake)
    if (!live) return
    // Wake when a 2-minute open runs out (the app may still be on screen) and when the session ends.
    val next = listOf(c.until, c.passUntil).filter { it > now }.minOrNull()
    if (next != null) handler.postDelayed(wake, (next - now + 250L).coerceAtMost(MAX_WAIT))
    // A paused app may already be on screen when the session starts.
    handler.post { checkFront() }
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    val e = event ?: return
    val c = config ?: return
    val pkg = e.packageName?.toString() ?: return
    val now = System.currentTimeMillis()
    if (!c.live(now) || c.passFor(pkg, now)) return
    if (pkg in c.apps) {
      if (e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) stop(pkg, "app")
      return
    }
    if (pkg in c.reels && !reelsPending) {
      // Screens change many times a second while a video plays: look at most every 350 ms.
      reelsPending = true
      handler.postDelayed(reelsCheck, 350L)
    }
  }

  /** Looks at the app in front now. */
  private fun checkFront() {
    val c = config ?: return
    val now = System.currentTimeMillis()
    if (!c.live(now)) return
    val root = try {
      rootInActiveWindow
    } catch (e: Exception) {
      null
    } ?: return
    val pkg = root.packageName?.toString() ?: return
    if (c.passFor(pkg, now)) return
    if (pkg in c.apps) {
      stop(pkg, "app")
    } else if (pkg in c.reels && showsReels(pkg, root)) {
      performGlobalAction(GLOBAL_ACTION_BACK)
      stop(pkg, "reels")
    }
  }

  private fun showsReels(pkg: String, root: AccessibilityNodeInfo): Boolean {
    for (id in AppBlockStore.REELS_IDS[pkg] ?: emptyList()) {
      val found = try {
        root.findAccessibilityNodeInfosByViewId("$pkg:id/$id")
      } catch (e: Exception) {
        null
      }
      if (found != null && found.any { it.isVisibleToUser }) return true
    }
    if (pkg == AppBlockStore.INSTAGRAM) {
      // The Reels tab picked in Instagram's bottom bar.
      val tab = try {
        root.findAccessibilityNodeInfosByViewId("$pkg:id/clips_tab")
      } catch (e: Exception) {
        null
      }
      if (tab != null && tab.any { it.isSelected }) return true
    }
    return false
  }

  /** Notes the try and brings GroupMate to the front (its paused screen). */
  private fun stop(pkg: String, kind: String) {
    val now = System.currentTimeMillis()
    if (pkg == lastPkg && now - lastAt < 1500L) return
    lastPkg = pkg
    lastAt = now
    AppBlockStore.recordBlock(this, pkg, kind, now)
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    if (launch == null) {
      performGlobalAction(GLOBAL_ACTION_HOME)
      return
    }
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    launch.putExtra(EXTRA_PAUSED, pkg)
    try {
      startActivity(launch)
    } catch (e: Exception) {
      performGlobalAction(GLOBAL_ACTION_HOME)
    }
  }

  companion object {
    const val EXTRA_PAUSED = "groupmatePausedApp"
    private const val MAX_WAIT = 6 * 3_600_000L

    @Volatile
    var instance: AppBlockService? = null

    /** The store changed (from JS): the running service reads it again on the main thread. */
    fun reloadSoon() {
      val s = instance ?: return
      Handler(Looper.getMainLooper()).post { s.reload() }
    }
  }
}
