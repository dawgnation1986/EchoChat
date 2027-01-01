package expo.modules.echoxnative

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * 后台消息保活前台服务：
 * 不依赖 Google / 厂商推送 / 代理，常驻通知栏保持进程与 WebSocket 实时连接，
 * 收到新消息由 JS 发本地通知（国内网络可直接收到）。
 * Android 14+ 使用 specialUse 类型避免 dataSync 的 6 小时超时限制。
 */
class KeepAliveService : Service() {
  companion object {
    const val CHANNEL_ID = "echochat-keepalive"
    const val NOTIF_ID = 42001

    @Volatile
    var running: Boolean = false

    fun start(ctx: Context) {
      try {
        val intent = Intent(ctx, KeepAliveService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          ctx.startForegroundService(intent)
        } else {
          ctx.startService(intent)
        }
      } catch (_: Exception) {
      }
    }

    fun stop(ctx: Context) {
      try {
        ctx.stopService(Intent(ctx, KeepAliveService::class.java))
      } catch (_: Exception) {
      }
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    running = true
    createChannel()
    val launch = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    var flags = PendingIntent.FLAG_UPDATE_CURRENT
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      flags = flags or PendingIntent.FLAG_IMMUTABLE
    }
    val pi = if (launch != null) PendingIntent.getActivity(this, 0, launch, flags) else null
    val builder = NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.stat_notify_chat)
      .setContentTitle("EchoChat")
      .setContentText("正在保持消息连接")
      .setOngoing(true)
      .setShowWhen(false)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
    if (pi != null) {
      builder.setContentIntent(pi)
    }
    val notification = builder.build()
    if (Build.VERSION.SDK_INT >= 34) {
      try {
        startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      } catch (_: Exception) {
        startForeground(NOTIF_ID, notification)
      }
    } else {
      startForeground(NOTIF_ID, notification)
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    running = true
    return START_STICKY
  }

  override fun onDestroy() {
    running = false
    super.onDestroy()
  }

  private fun createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    try {
      val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (mgr.getNotificationChannel(CHANNEL_ID) != null) return
      val channel = NotificationChannel(
        CHANNEL_ID,
        "后台消息连接",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "保持消息实时连接，及时接收新消息"
        setShowBadge(false)
        enableLights(false)
        enableVibration(false)
        setSound(null, null)
      }
      mgr.createNotificationChannel(channel)
    } catch (_: Exception) {
    }
  }
}
