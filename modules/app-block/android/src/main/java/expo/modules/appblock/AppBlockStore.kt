package expo.modules.appblock

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.telecom.TelecomManager

/**
 * What app pausing knows, kept in SharedPreferences so the service (its own
 * lifetime, bound by the system) and the module (called from JS) read the
 * same thing:
 *
 * - until: when the focus session ends (ms since epoch); nothing is paused after it
 * - apps: packages paused whole; reels: packages whose Reels/Shorts are paused
 * - strict: no 2-minute opens
 * - passPkg / passUntil: a 2-minute open the student took
 * - tried: the paused apps opened this session (the done screen's "N apps opened")
 * - lastPkg / lastKind / lastAt: the last time a paused app was stopped, for the
 *   paused screen GroupMate shows when it comes to the front
 */
object AppBlockStore {
  private const val PREFS = "groupmate_app_block"

  const val INSTAGRAM = "com.instagram.android"
  const val YOUTUBE = "com.google.android.youtube"

  /** Apps whose Reels / Shorts can be paused on their own. */
  val REELS_APPS = setOf(INSTAGRAM, YOUTUBE)

  /**
   * Screens that are Reels or Shorts, by view id. These come from the apps'
   * current builds and change when the apps update: test on a phone.
   */
  val REELS_IDS: Map<String, List<String>> = mapOf(
    INSTAGRAM to listOf("clips_viewer_view_pager", "clips_viewer_pager", "clips_viewer_container"),
    YOUTUBE to listOf("reel_recycler", "reel_player_page_container", "reel_watch_player"),
  )

  data class Config(
    val until: Long,
    val apps: Set<String>,
    val reels: Set<String>,
    val strict: Boolean,
    val passPkg: String?,
    val passUntil: Long,
  ) {
    fun live(now: Long): Boolean = now < until && (apps.isNotEmpty() || reels.isNotEmpty())
    fun watched(): Set<String> = apps + reels
    fun passFor(pkg: String, now: Long): Boolean = passPkg == pkg && now < passUntil
  }

  fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun read(ctx: Context): Config {
    val p = prefs(ctx)
    return Config(
      until = p.getLong("until", 0L),
      apps = p.getStringSet("apps", emptySet())?.toSet() ?: emptySet(),
      reels = p.getStringSet("reels", emptySet())?.toSet() ?: emptySet(),
      strict = p.getBoolean("strict", false),
      passPkg = p.getString("passPkg", null),
      passUntil = p.getLong("passUntil", 0L),
    )
  }

  /** A new session (reset) clears what the last one counted. */
  fun write(ctx: Context, until: Long, apps: Set<String>, reels: Set<String>, strict: Boolean, reset: Boolean) {
    val e = prefs(ctx).edit()
      .putLong("until", until)
      .putStringSet("apps", apps)
      .putStringSet("reels", reels)
      .putBoolean("strict", strict)
    if (reset) {
      e.remove("tried").remove("passPkg").remove("passUntil").remove("lastPkg").remove("lastKind").remove("lastAt")
    }
    if (strict) e.remove("passPkg").remove("passUntil")
    e.apply()
  }

  /** Session over: nothing is paused. "tried" stays for the done screen. */
  fun stop(ctx: Context) {
    prefs(ctx).edit().putLong("until", 0L).remove("passPkg").remove("passUntil").apply()
  }

  fun grantPass(ctx: Context, pkg: String, ms: Long) {
    prefs(ctx).edit().putString("passPkg", pkg).putLong("passUntil", System.currentTimeMillis() + ms).apply()
  }

  fun recordBlock(ctx: Context, pkg: String, kind: String, at: Long) {
    val p = prefs(ctx)
    val tried = HashSet(p.getStringSet("tried", emptySet()) ?: emptySet())
    tried.add(pkg)
    p.edit().putStringSet("tried", tried).putString("lastPkg", pkg).putString("lastKind", kind).putLong("lastAt", at).apply()
  }

  fun triedCount(ctx: Context): Int = prefs(ctx).getStringSet("tried", emptySet())?.size ?: 0

  /** The last stop, if it was in the last minute; read once. */
  fun takeLast(ctx: Context): Map<String, Any>? {
    val p = prefs(ctx)
    val pkg = p.getString("lastPkg", null)
    val kind = p.getString("lastKind", null) ?: "app"
    val at = p.getLong("lastAt", 0L)
    p.edit().remove("lastPkg").remove("lastKind").remove("lastAt").apply()
    if (pkg == null || System.currentTimeMillis() - at > 60_000L) return null
    return mapOf("pkg" to pkg, "kind" to kind, "at" to at.toDouble())
  }

  /** Never paused: GroupMate, calls, WhatsApp, Settings, the home screen. Calculators are checked by name. */
  fun alwaysOpen(ctx: Context): Set<String> {
    val out = hashSetOf(
      ctx.packageName,
      "com.whatsapp",
      "com.whatsapp.w4b",
      "com.android.settings",
      "com.android.phone",
      "com.android.dialer",
      "com.google.android.dialer",
      "com.samsung.android.dialer",
      "com.android.contacts",
      "com.google.android.contacts",
      "com.android.systemui",
      "com.android.emergency",
    )
    try {
      val tm = ctx.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
      tm?.defaultDialerPackage?.let { out.add(it) }
    } catch (e: Exception) {
      // Keep the list above.
    }
    try {
      val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
      for (r in ctx.packageManager.queryIntentActivities(home, 0)) {
        r.activityInfo?.packageName?.let { out.add(it) }
      }
    } catch (e: Exception) {
      // Keep the list above.
    }
    return out
  }

  fun isCalculator(pkg: String, label: String?): Boolean =
    pkg.contains("calculator", ignoreCase = true) ||
      pkg.endsWith(".calc", ignoreCase = true) ||
      (label?.contains("calculator", ignoreCase = true) == true)
}
