package expo.modules.appblock

import android.app.AppOpsManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import android.text.format.DateFormat
import java.util.Date

/**
 * Pauses the picked apps while a focus session runs, without Accessibility
 * (6 Dec): Google Play Protect blocks apps installed outside the Play Store
 * that declare an Accessibility service, so GroupMate's GitHub build can't
 * have one.
 *
 * Instead, a foreground service ("Focus on · 4 apps paused") runs only while
 * a session pauses apps. About every 0.7 s, while the screen is on, it reads
 * which app came to the front from the usage log (Usage access). When that
 * app is paused, GroupMate is brought over it (Display over other apps lets
 * it do that from the background) and shows XPaused.
 *
 * It sees only which app is in front: no screen content, so Reels / Shorts
 * can't be told apart from the rest of Instagram / YouTube here. The
 * Accessibility version that could (AppBlockService) is in frontend commit
 * ed54355, for a Play Store build.
 */
class AppBlockWatch : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var front: String? = null
  private var frontAt = 0L
  private var readTo = 0L
  private var lastPkg: String? = null
  private var lastAt = 0L
  private var shown = ""

  private val tick = object : Runnable {
    override fun run() {
      if (check()) handler.postDelayed(this, TICK_MS)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // startForeground comes first, always: a service started with
    // startForegroundService that stops without it crashes the app.
    val c = AppBlockStore.read(this)
    try {
      val note = note(c, System.currentTimeMillis())
      if (Build.VERSION.SDK_INT >= 34) {
        startForeground(NOTE_ID, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      } else {
        startForeground(NOTE_ID, note)
      }
      shown = noteKey(c)
    } catch (e: Exception) {
      stopSelf()
      return START_NOT_STICKY
    }
    handler.removeCallbacks(tick)
    handler.post(tick)
    return START_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    super.onDestroy()
  }

  /** One look at the front app. False: the session is over and the service stops. */
  private fun check(): Boolean {
    val now = System.currentTimeMillis()
    val c = AppBlockStore.read(this)
    if (!c.live(now) || c.apps.isEmpty()) {
      end()
      return false
    }
    refreshNote(c, now)
    val power = getSystemService(Context.POWER_SERVICE) as? PowerManager
    if (power != null && !power.isInteractive) return true
    val pkg = frontApp(now) ?: return true
    if (pkg in c.apps && !c.passFor(pkg, now)) bringBack(pkg, now)
    return true
  }

  /** The app that came to the front last, from the usage log (read in small steps). */
  private fun frontApp(now: Long): String? {
    val usm = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return front
    val from = if (readTo == 0L) now - FIRST_LOOK_MS else readTo - OVERLAP_MS
    val log = try {
      usm.queryEvents(from, now)
    } catch (e: Exception) {
      null
    } ?: return front
    val e = UsageEvents.Event()
    while (log.hasNextEvent()) {
      log.getNextEvent(e)
      if (e.eventType == RESUMED && e.timeStamp >= frontAt) {
        front = e.packageName
        frontAt = e.timeStamp
      }
    }
    readTo = now
    return front
  }

  /** Notes the try and brings GroupMate (its paused screen) over the app. */
  private fun bringBack(pkg: String, now: Long) {
    // GroupMate's own "came to the front" shows up in the log a moment later.
    if (pkg == lastPkg && now - lastAt < AGAIN_MS) return
    lastPkg = pkg
    lastAt = now
    AppBlockStore.recordBlock(this, pkg, "app", now)
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    launch.putExtra(EXTRA_PAUSED, pkg)
    try {
      startActivity(launch)
    } catch (e: Exception) {
      // Without "Display over other apps" Android may refuse; the try still counts.
    }
  }

  private fun end() {
    handler.removeCallbacksAndMessages(null)
    try {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } catch (e: Exception) {
      // Stopping anyway.
    }
    stopSelf()
  }

  @Suppress("DEPRECATION")
  private fun builder(): Notification.Builder =
    if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else Notification.Builder(this)

  // -------------------------------------------------------------------------
  // The notification Android requires while this runs
  // -------------------------------------------------------------------------

  private fun noteKey(c: AppBlockStore.Config): String = "${c.apps.size}|${c.until}"

  private fun refreshNote(c: AppBlockStore.Config, now: Long) {
    val key = noteKey(c)
    if (key == shown) return
    shown = key
    try {
      (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(NOTE_ID, note(c, now))
    } catch (e: Exception) {
      // The old text stays.
    }
  }

  private fun note(c: AppBlockStore.Config, now: Long): Notification {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
      val ch = NotificationChannel(CHANNEL, "Focus", NotificationManager.IMPORTANCE_LOW)
      ch.setShowBadge(false)
      nm.createNotificationChannel(ch)
    }
    val n = c.apps.size
    // A paused timer keeps apps paused up to 12 h: no "till" time then.
    val till = if (c.until - now in 1L..MAX_TILL_MS) " till ${DateFormat.getTimeFormat(this).format(Date(c.until))}" else ""
    val text = "$n ${if (n == 1) "app" else "apps"} paused$till"
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    val icon = resources.getIdentifier("notification_icon", "drawable", packageName).takeIf { it != 0 }
      ?: android.R.drawable.ic_lock_idle_lock
    val b = builder()
    b.setSmallIcon(icon)
      .setContentTitle("Focus on")
      .setContentText(text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
    if (open != null) b.setContentIntent(open)
    if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
    return b.build()
  }

  companion object {
    const val EXTRA_PAUSED = "groupmatePausedApp"
    private const val CHANNEL = "groupmate_focus_pause"
    private const val NOTE_ID = 4207
    private const val TICK_MS = 700L
    private const val AGAIN_MS = 2_000L
    private const val FIRST_LOOK_MS = 10 * 60_000L
    private const val OVERLAP_MS = 3_000L
    private const val MAX_TILL_MS = 6 * 3_600_000L

    /** UsageEvents.Event.ACTIVITY_RESUMED (MOVE_TO_FOREGROUND before Android 10): the same value. */
    private const val RESUMED = 1

    /** Usage access: which app is in front. */
    fun usageOn(ctx: Context): Boolean {
      return try {
        val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= 29) {
          ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
        } else {
          @Suppress("DEPRECATION")
          ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
        }
        if (mode == AppOpsManager.MODE_DEFAULT) {
          ctx.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED
        } else {
          mode == AppOpsManager.MODE_ALLOWED
        }
      } catch (e: Exception) {
        false
      }
    }

    /** Display over other apps: bringing GroupMate to the front from the background. */
    fun overlayOn(ctx: Context): Boolean = Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(ctx)

    /**
     * Runs the watch while a session pauses apps and both settings are on;
     * stops it otherwise. Called from the app while it is in front (Android
     * won't start this from the background).
     */
    fun sync(ctx: Context) {
      val c = AppBlockStore.read(ctx)
      val i = Intent(ctx, AppBlockWatch::class.java)
      val run = c.live(System.currentTimeMillis()) && c.apps.isNotEmpty() && usageOn(ctx) && overlayOn(ctx)
      try {
        if (!run) {
          ctx.stopService(i)
        } else if (Build.VERSION.SDK_INT >= 26) {
          ctx.startForegroundService(i)
        } else {
          ctx.startService(i)
        }
      } catch (e: Exception) {
        // Started again the next time the app comes to the front.
      }
    }
  }
}
