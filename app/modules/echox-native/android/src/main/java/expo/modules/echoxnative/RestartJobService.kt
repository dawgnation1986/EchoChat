package expo.modules.echoxnative

import android.app.job.JobParameters
import android.app.job.JobService

/** JobScheduler 兜底：被 ROM 清理后尽快把消息保活服务拉起来（如果 pref 里还有登录 token） */
class RestartJobService : JobService() {
  override fun onStartJob(params: JobParameters?): Boolean {
    try {
      if (!KeepAliveService.running) {
        KeepAliveService.startFromPrefs(applicationContext)
      } else {
        KeepAliveService.nudge(applicationContext)
      }
    } catch (_: Exception) {
    }
    // 链式看门狗：约 1 分钟后再次检查，避免被划卡杀掉后只能等 15 分钟周期任务
    try {
      KeepAliveService.scheduleRestartJob(applicationContext, 60_000L, false)
    } catch (_: Exception) {
    }
    return false
  }

  override fun onStopJob(params: JobParameters?): Boolean = false
}
