package expo.modules.appblock

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * App pausing from JS (modules/app-block/index.ts): whether the two phone
 * settings it needs are on (Usage access, Display over other apps), the
 * session's paused apps and end, 2-minute opens, and the launcher apps to
 * pick from (XApps). The pausing itself is AppBlockWatch.
 */
class AppBlockModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private fun start(intent: Intent): Boolean {
    return try {
      val activity = appContext.currentActivity
      if (activity != null) {
        activity.startActivity(intent)
      } else {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    } catch (e: Exception) {
      false
    }
  }

  private fun launch(pkg: String): Boolean {
    val i = context.packageManager.getLaunchIntentForPackage(pkg) ?: return false
    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return try {
      context.startActivity(i)
      true
    } catch (e: Exception) {
      false
    }
  }

  private fun listApps(): List<Map<String, Any>> {
    val pm = context.packageManager
    val seen = LinkedHashMap<String, String>()
    val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    for (r in pm.queryIntentActivities(main, 0)) {
      val pkg = r.activityInfo?.packageName ?: continue
      if (pkg in seen) continue
      seen[pkg] = try {
        r.loadLabel(pm).toString()
      } catch (e: Exception) {
        pkg
      }
    }
    val always = AppBlockStore.alwaysOpen(context)
    return seen.map { (pkg, label) ->
      mapOf("pkg" to pkg, "label" to label, "always" to (pkg in always || AppBlockStore.isCalculator(pkg, label)))
    }
  }

  override fun definition() = ModuleDefinition {
    Name("AppBlock")

    // Both settings on: app pausing can work.
    Function<Boolean>("isEnabled") {
      AppBlockWatch.usageOn(context) && AppBlockWatch.overlayOn(context)
    }

    Function("status") {
      mapOf("usage" to AppBlockWatch.usageOn(context), "overlay" to AppBlockWatch.overlayOn(context))
    }

    // The next setting still off: Usage access first, then Display over other apps.
    // GroupMate's own switch where the phone has one, else the list.
    AsyncFunction<Boolean>("openSettings") {
      val own = Uri.parse("package:" + context.packageName)
      if (!AppBlockWatch.usageOn(context)) {
        start(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, own)) || start(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
      } else {
        start(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, own)) || start(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION))
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction<Boolean>("openAppInfo") {
      start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName)))
    }.runOnQueue(Queues.MAIN)

    // A session's paused apps until `until` (ms). reset = a new session (clears its count and opens).
    // Reels / Shorts on their own need Accessibility, which this build doesn't have: `reels` is ignored.
    Function("set") { until: Double, apps: List<String>, reels: List<String>, strict: Boolean, reset: Boolean ->
      val always = AppBlockStore.alwaysOpen(context)
      val whole = apps.filter { it !in always && !AppBlockStore.isCalculator(it, null) }.toSet()
      AppBlockStore.write(context, until.toLong(), whole, emptySet(), strict, reset)
      AppBlockWatch.sync(context)
      true
    }

    Function("stop") {
      AppBlockStore.stop(context)
      AppBlockWatch.sync(context)
      true
    }

    // The app is in front again: starts the watch if a session needs it and it isn't running
    // (a setting turned on mid-session, or Android stopped it).
    Function("refresh") {
      AppBlockWatch.sync(context)
      true
    }

    // How many different paused apps were opened this session.
    Function<Int>("tried") {
      AppBlockStore.triedCount(context)
    }

    // The paused app that just sent the student here: { pkg, kind, at } or null. Read once.
    Function("takeBlocked") {
      AppBlockStore.takeLast(context)
    }

    // "Open for 2 min": lets one paused app open, then pauses it again (the watch reads the pass).
    AsyncFunction("grantPass") { pkg: String, ms: Double ->
      val c = AppBlockStore.read(context)
      if (c.strict || pkg !in c.apps) {
        false
      } else {
        AppBlockStore.grantPass(context, pkg, ms.toLong().coerceIn(10_000L, 600_000L))
        launch(pkg)
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction<Boolean>("goHome") {
      start(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }.runOnQueue(Queues.MAIN)

    // Apps with a home-screen icon: { pkg, label, always } ("always" = never paused).
    AsyncFunction("listApps") {
      listApps()
    }
  }
}
