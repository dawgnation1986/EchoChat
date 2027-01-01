package expo.modules.echoxnative

import android.app.Activity
import android.app.Application
import android.os.Bundle

/**
 * 用 Activity 生命周期精确判断 App 是否在前台：
 * 只看进程 importance 会把「仅有前台服务」的进程(125)或某些 ROM 的特殊值误判成前台，
 * 导致划掉任务后误以为 App 还开着而不发通知。
 */
class AppVisibility : Application.ActivityLifecycleCallbacks {
  @Volatile
  var startedCount: Int = 0

  val isForeground: Boolean
    get() = startedCount > 0

  override fun onActivityStarted(activity: Activity) {
    startedCount += 1
  }

  override fun onActivityStopped(activity: Activity) {
    startedCount = (startedCount - 1).coerceAtLeast(0)
  }

  override fun onActivityDestroyed(activity: Activity) {
    // Activity 销毁前系统会先回调 onActivityStopped，无需额外处理
  }

  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
  override fun onActivityResumed(activity: Activity) {}
  override fun onActivityPaused(activity: Activity) {}
  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}

  companion object {
    val instance = AppVisibility()

    @Volatile
    private var registered: Boolean = false

    fun ensureRegistered(application: Application?, initiallyForeground: Boolean) {
      if (registered || application == null) return
      registered = true
      if (initiallyForeground) {
        instance.startedCount = 1
      }
      try {
        application.registerActivityLifecycleCallbacks(instance)
      } catch (_: Exception) {
        registered = false
      }
    }

    fun isRegistered(): Boolean = registered
  }
}
