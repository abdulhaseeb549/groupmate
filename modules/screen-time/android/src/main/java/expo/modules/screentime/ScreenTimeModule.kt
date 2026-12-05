package expo.modules.screentime

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import android.util.Base64
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream

/**
 * Screen time (boards SToday, SWeek, SUsage): how long each app was on
 * screen between two moments, and how often the phone was unlocked.
 *
 * Read from UsageStatsManager's event log once the student has turned on
 * "Usage access" for GroupMate. Foreground time is counted from each app's
 * activity resumed/paused events, cut when the screen turns off or locks,
 * the way the phone's own Digital Wellbeing counts it. Nothing is stored or
 * sent anywhere: every call reads the phone's log again.
 */
class ScreenTimeModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private fun hasAccess(): Boolean {
    val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
      @Suppress("DEPRECATION")
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    return if (mode == AppOpsManager.MODE_DEFAULT) {
      context.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED
    } else {
      mode == AppOpsManager.MODE_ALLOWED
    }
  }

  private fun startSettings(intent: Intent): Boolean {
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

  /** Home-screen launchers and the system bar: phone furniture, not time spent in an app. */
  private fun furniture(): Set<String> {
    val out = HashSet<String>()
    out.add("com.android.systemui")
    try {
      val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
      for (r in context.packageManager.queryIntentActivities(home, 0)) {
        r.activityInfo?.packageName?.let { out.add(it) }
      }
    } catch (e: Exception) {
      // Keep the system bar only.
    }
    return out
  }

  private fun usage(start: Long, endAsked: Long): Map<String, Any> {
    val end = minOf(endAsked, System.currentTimeMillis())
    if (end <= start || !hasAccess()) {
      return mapOf("totalMs" to 0.0, "unlocks" to 0, "apps" to emptyList<Map<String, Any>>())
    }
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val log = usm.queryEvents(start, end)
    val ms = HashMap<String, Long>()
    var cur: String? = null
    var curStart = start
    val open = HashSet<String>()
    var unlocks = 0
    var sawAny = false
    val e = UsageEvents.Event()

    fun add(pkg: String, d: Long) {
      if (d > 0) ms[pkg] = (ms[pkg] ?: 0L) + d
    }
    fun close(at: Long) {
      val p = cur ?: return
      add(p, at - curStart)
      cur = null
      open.clear()
    }

    while (log.hasNextEvent()) {
      log.getNextEvent(e)
      val t = e.timeStamp.coerceIn(start, end)
      when (e.eventType) {
        RESUMED -> {
          val p = e.packageName ?: continue
          if (cur != p) {
            close(t)
            cur = p
            curStart = t
          }
          open.add(e.className ?: "")
          sawAny = true
        }
        PAUSED, STOPPED -> {
          val p = e.packageName ?: continue
          if (cur == p) {
            open.remove(e.className ?: "")
            if (open.isEmpty()) close(t)
          } else if (!sawAny) {
            // On screen since before `start`.
            add(p, t - start)
          }
          sawAny = true
        }
        SCREEN_OFF, LOCKED, SHUTDOWN -> close(t)
        UNLOCKED -> unlocks += 1
      }
    }
    close(end)

    val skip = furniture()
    val pm = context.packageManager
    var total = 0L
    val apps = ArrayList<Map<String, Any>>()
    for ((pkg, d) in ms.entries.sortedByDescending { it.value }) {
      if (pkg in skip) continue
      total += d
      if (apps.size < 40) {
        val launchable = try {
          pm.getLaunchIntentForPackage(pkg) != null
        } catch (x: Exception) {
          false
        }
        apps.add(mapOf("pkg" to pkg, "ms" to d.toDouble(), "launchable" to launchable, "own" to (pkg == context.packageName)))
      }
    }
    return mapOf("totalMs" to total.toDouble(), "unlocks" to unlocks, "apps" to apps)
  }

  private fun appInfo(pkg: String, size: Int): Map<String, Any?> {
    val pm = context.packageManager
    return try {
      val info = pm.getApplicationInfo(pkg, 0)
      val label = pm.getApplicationLabel(info).toString()
      val icon = try {
        val d = pm.getApplicationIcon(info)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        d.setBounds(0, 0, size, size)
        d.draw(canvas)
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
        bmp.recycle()
        "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
      } catch (x: Exception) {
        null
      }
      mapOf("pkg" to pkg, "label" to label, "icon" to icon)
    } catch (x: Exception) {
      mapOf("pkg" to pkg, "label" to null, "icon" to null)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("ScreenTime")

    Function<Boolean>("hasAccess") {
      hasAccess()
    }

    // The system "Usage access" page: GroupMate's own switch where the
    // phone supports it, else the list of apps.
    AsyncFunction<Boolean>("openAccessSettings") {
      val own = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:" + context.packageName))
      startSettings(own) || startSettings(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
    }.runOnQueue(Queues.MAIN)

    // One window per [start, end) pair (epoch ms), read on a background thread.
    AsyncFunction("windows") { starts: List<Double>, ends: List<Double> ->
      starts.indices.map { i -> usage(starts[i].toLong(), ends.getOrElse(i) { starts[i] }.toLong()) }
    }

    // Names and icons (PNG data URIs, `size` px square) for app packages.
    AsyncFunction("apps") { pkgs: List<String>, size: Int ->
      pkgs.map { appInfo(it, size.coerceIn(24, 256)) }
    }
  }

  companion object {
    // UsageEvents.Event types (the constants are newer than minSdk on some).
    private const val RESUMED = 1 // ACTIVITY_RESUMED / MOVE_TO_FOREGROUND
    private const val PAUSED = 2 // ACTIVITY_PAUSED / MOVE_TO_BACKGROUND
    private const val SCREEN_OFF = 16 // SCREEN_NON_INTERACTIVE
    private const val LOCKED = 17 // KEYGUARD_SHOWN
    private const val UNLOCKED = 18 // KEYGUARD_HIDDEN
    private const val STOPPED = 23 // ACTIVITY_STOPPED
    private const val SHUTDOWN = 26 // DEVICE_SHUTDOWN
  }
}
