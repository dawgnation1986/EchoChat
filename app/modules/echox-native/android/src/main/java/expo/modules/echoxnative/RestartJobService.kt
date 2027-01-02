package expo.modules.echoxnative

import android.app.job.JobParameters
import android.app.job.JobService

/** JobScheduler 兜底：被 ROM 清理后尽快把消息保活服务拉起来（如果 pref 里还有登录 token） */
class RestartJobService : JobService() {
  override fun onStartJob(params: JobParameters?): Boolean {
    try {
      KeepAliveService.startFromPrefs(applicationContext)
    } catch (_: Exception) {
    }
    return false
  }

  override fun onStopJob(params: JobParameters?): Boolean = false
}
