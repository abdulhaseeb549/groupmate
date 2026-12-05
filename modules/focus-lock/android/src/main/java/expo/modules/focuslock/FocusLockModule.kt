package expo.modules.focuslock

import android.app.ActivityManager
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Focus mode without the Accessibility API (Google Play restricts it):
 *
 * - Screen pinning: Activity.startLockTask() from an app that is not a
 *   device owner asks the student with the system's own "Pin this app?"
 *   prompt. While pinned, Home and Recents do nothing until GroupMate calls
 *   stopLockTask() (or the student holds Back + Overview).
 * - Do Not Disturb: NotificationManager.setInterruptionFilter(), only when
 *   the student has turned on "Do Not Disturb access" for GroupMate in
 *   system settings. The phone's own filter and policy are saved first and
 *   put back afterwards; calls from anyone still ring.
 * - Exact alarms (Android 12+): whether the study alarm can ring on the
 *   minute, and the settings page that allows it.
 */
class FocusLockModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private val prefs: SharedPreferences
    get() = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun notificationManager(): NotificationManager =
    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun pinState(): String {
    val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    return when (am.lockTaskModeState) {
      ActivityManager.LOCK_TASK_MODE_PINNED -> "pinned"
      ActivityManager.LOCK_TASK_MODE_LOCKED -> "locked"
      else -> "none"
    }
  }

  /** Opens a system settings page, from the current activity when there is one. */
  private fun openSettings(intent: Intent): Boolean {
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

  private fun focusPolicy(): NotificationManager.Policy {
    var categories = NotificationManager.Policy.PRIORITY_CATEGORY_CALLS or
      NotificationManager.Policy.PRIORITY_CATEGORY_REPEAT_CALLERS
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      categories = categories or NotificationManager.Policy.PRIORITY_CATEGORY_ALARMS
    }
    return NotificationManager.Policy(
      categories,
      NotificationManager.Policy.PRIORITY_SENDERS_ANY,
      NotificationManager.Policy.PRIORITY_SENDERS_STARRED
    )
  }

  private fun savedPolicy(p: SharedPreferences): NotificationManager.Policy {
    val categories = p.getInt(KEY_CATEGORIES, 0)
    val calls = p.getInt(KEY_CALLS, NotificationManager.Policy.PRIORITY_SENDERS_STARRED)
    val messages = p.getInt(KEY_MESSAGES, NotificationManager.Policy.PRIORITY_SENDERS_STARRED)
    val effects = p.getInt(KEY_EFFECTS, 0)
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      NotificationManager.Policy(
        categories,
        calls,
        messages,
        effects,
        p.getInt(KEY_CONVERSATIONS, NotificationManager.Policy.CONVERSATION_SENDERS_IMPORTANT)
      )
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      NotificationManager.Policy(categories, calls, messages, effects)
    } else {
      NotificationManager.Policy(categories, calls, messages)
    }
  }

  private fun turnDndOn(nm: NotificationManager): Boolean {
    if (!nm.isNotificationPolicyAccessGranted) return false
    val p = prefs
    // Save the phone's own settings once, so a second "on" never overwrites them with ours.
    if (!p.getBoolean(KEY_ACTIVE, false)) {
      val old = nm.notificationPolicy
      val editor = p.edit()
        .putBoolean(KEY_ACTIVE, true)
        .putInt(KEY_FILTER, nm.currentInterruptionFilter)
        .putInt(KEY_CATEGORIES, old.priorityCategories)
        .putInt(KEY_CALLS, old.priorityCallSenders)
        .putInt(KEY_MESSAGES, old.priorityMessageSenders)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        editor.putInt(KEY_EFFECTS, old.suppressedVisualEffects)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        editor.putInt(KEY_CONVERSATIONS, old.priorityConversationSenders)
      }
      editor.commit()
    }
    return try {
      nm.notificationPolicy = focusPolicy()
      nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
      true
    } catch (e: Exception) {
      false
    }
  }

  /** Puts the phone's own Do Not Disturb back, if GroupMate changed it. Safe to call any time. */
  private fun restoreDnd(nm: NotificationManager): Boolean {
    val p = prefs
    if (!p.getBoolean(KEY_ACTIVE, false)) return true
    if (nm.isNotificationPolicyAccessGranted) {
      try {
        nm.notificationPolicy = savedPolicy(p)
      } catch (e: Exception) {
        // Keep going: the filter matters more than the policy.
      }
      try {
        val filter = p.getInt(KEY_FILTER, NotificationManager.INTERRUPTION_FILTER_ALL)
        nm.setInterruptionFilter(
          if (filter == NotificationManager.INTERRUPTION_FILTER_UNKNOWN) NotificationManager.INTERRUPTION_FILTER_ALL else filter
        )
      } catch (e: Exception) {
        // Nothing more to do.
      }
    }
    p.edit().putBoolean(KEY_ACTIVE, false).commit()
    return true
  }

  override fun definition() = ModuleDefinition {
    Name("FocusLock")

    // "none" | "pinned" | "locked"
    Function<String>("pinState") {
      pinState()
    }

    // Shows the system's "Pin this app?" prompt. Resolves before the
    // student answers; read pinState() afterwards.
    AsyncFunction<Boolean>("startPinning") {
      val activity = appContext.currentActivity
      if (activity == null) {
        false
      } else {
        try {
          activity.startLockTask()
          true
        } catch (e: Exception) {
          false
        }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction<Boolean>("stopPinning") {
      val activity = appContext.currentActivity
      if (activity == null || pinState() == "none") {
        false
      } else {
        try {
          activity.stopLockTask()
          true
        } catch (e: Exception) {
          false
        }
      }
    }.runOnQueue(Queues.MAIN)

    Function<Boolean>("hasDndAccess") {
      notificationManager().isNotificationPolicyAccessGranted
    }

    AsyncFunction<Boolean>("openDndSettings") {
      openSettings(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
    }.runOnQueue(Queues.MAIN)

    // true = Do Not Disturb is now as asked; false = no access (skipped).
    AsyncFunction("setDoNotDisturb") { on: Boolean ->
      val nm = notificationManager()
      if (on) turnDndOn(nm) else restoreDnd(nm)
    }

    Function<Boolean>("canScheduleExactAlarms") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
        true
      } else {
        (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()
      }
    }

    AsyncFunction<Boolean>("openExactAlarmSettings") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
        false
      } else {
        openSettings(
          Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + context.packageName))
        )
      }
    }.runOnQueue(Queues.MAIN)
  }

  companion object {
    private const val PREFS = "groupmate.focuslock"
    private const val KEY_ACTIVE = "dndActive"
    private const val KEY_FILTER = "dndFilter"
    private const val KEY_CATEGORIES = "dndCategories"
    private const val KEY_CALLS = "dndCalls"
    private const val KEY_MESSAGES = "dndMessages"
    private const val KEY_EFFECTS = "dndEffects"
    private const val KEY_CONVERSATIONS = "dndConversations"
  }
}
