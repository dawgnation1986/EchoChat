package expo.modules.echoxnative

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** 开机 / APP 覆盖安装后恢复消息保活服务（只有已登录保存了 token 才会启动） */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context?, intent: Intent?) {
    if (context == null) return
    val action = intent?.action ?: return
    if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
      try {
        KeepAliveService.startFromPrefs(context)
      } catch (_: Exception) {
      }
    }
  }
}
