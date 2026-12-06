package expo.modules.appblock

import android.accessibilityservice.AccessibilityServiceInfo
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * App pausing from JS (modules/app-block/index.ts): whether "GroupMate
 * focus" is on in Accessibility settings, the session's paused apps and end,
 * 2-minute opens, and the launcher apps to pick from (XApps).
 */
class AppBlockModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private fun component(): ComponentName = ComponentName(context, AppBlockService::class.java)

  private fun isEnabled(): Boolean {
    val mine = component()
    try {
      val am = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as AccessibilityManager
      val on = am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
      if (on.any { it.resolveInfo?.serviceInfo?.let { s -> s.packageName == mine.packageName && s.name == mine.className } == true }) {
        return true
      }
    } catch (e: Exception) {
      // Fall back to the setting itself.
    }
    return try {
      val list = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
      list.split(':').any { ComponentName.unflattenFromString(it) == mine }
    } catch (e: Exception) {
      false
    }
  }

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

    Function<Boolean>("isEnabled") {
      isEnabled()
    }

    // GroupMate focus's own page in Accessibility settings where the phone has one, else the list.
    AsyncFunction<Boolean>("openSettings") {
      val own = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
        start(Intent("android.settings.ACCESSIBILITY_DETAILS_SETTINGS").putExtra(Intent.EXTRA_COMPONENT_NAME, component().flattenToString()))
      own || start(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
    }.runOnQueue(Queues.MAIN)

    // App info, for Android 13+'s "Allow restricted settings" on an app not installed from Play.
    AsyncFunction<Boolean>("openAppInfo") {
      start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName)))
    }.runOnQueue(Queues.MAIN)

    // A session's paused apps until `until` (ms). reset = a new session (clears its count and opens).
    Function("set") { until: Double, apps: List<String>, reels: List<String>, strict: Boolean, reset: Boolean ->
      val always = AppBlockStore.alwaysOpen(context)
      val whole = apps.filter { it !in always && !AppBlockStore.isCalculator(it, null) }.toSet()
      val only = reels.filter { it in AppBlockStore.REELS_APPS && it !in whole }.toSet()
      AppBlockStore.write(context, until.toLong(), whole, only, strict, reset)
      AppBlockService.reloadSoon()
      true
    }

    Function("stop") {
      AppBlockStore.stop(context)
      AppBlockService.reloadSoon()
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

    // "Open for 2 min": lets one paused app open, then pauses it again.
    AsyncFunction("grantPass") { pkg: String, ms: Double ->
      val c = AppBlockStore.read(context)
      if (c.strict || pkg !in c.watched()) {
        false
      } else {
        AppBlockStore.grantPass(context, pkg, ms.toLong().coerceIn(10_000L, 600_000L))
        AppBlockService.reloadSoon()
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
