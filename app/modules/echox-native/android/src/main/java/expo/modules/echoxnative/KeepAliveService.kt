package expo.modules.echoxnative

import android.Manifest
import android.app.ActivityManager
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import androidx.core.app.NotificationCompat
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * 原生消息推送前台服务（不依赖 JS 线程 / Google FCM / 厂商推送）：
 * - 直接在原生层维护 OkHttp WebSocket（心跳 20s、断线指数退避重连）；
 * - 收到 dm_update / group_update 后原生请求会话接口，选出最新未读会话；
 * - 应用在后台/锁屏时用 NotificationCompat 发系统通知：MAX 渠道 + 高优先级 + 声音/震动/锁屏公开；
 * - 应用在前台时跳过（由 JS 的应用内顶部通知卡负责，避免双弹）；
 * - 点击通知走 echox://dm/<id> 或 echox://group/<id> 深链进入对应聊天；
 * - 即使 RN 的 JS 线程被系统挂起，只要前台服务活着就能实时收到通知。
 */
class KeepAliveService : Service() {
  companion object {
    const val ACTION_START = "expo.modules.echoxnative.START_PUSH"
    const val EXTRA_TOKEN = "token"
    const val EXTRA_BASE = "base_url"
    const val EXTRA_UID = "uid"

    const val PREFS = "echochat_push"
    const val KEY_TOKEN = "token"
    const val KEY_BASE = "base_url"
    const val KEY_UID = "uid"
    const val KEY_LAST = "last_key"

    const val CHANNEL_KEEPALIVE = "echochat-keepalive-v2"
    const val CHANNEL_MESSAGES = "echochat-messages-v3"
    const val CHANNEL_CALLS = "echochat-calls-v1"
    const val NOTIF_KEEPALIVE = 42001
    const val NOTIF_CALL_BASE = 43000
    const val JOB_RESTART = 5021
    const val JOB_WATCHDOG = 5022
    private const val CALL_POLL_INTERVAL_MS = 3000L

    @Volatile
    var running: Boolean = false

    @Volatile
    var wsConnected: Boolean = false

    @Volatile
    var lastError: String = ""

    @Volatile
    var lastEventAt: Long = 0L

    /** 最近任务被划掉后开启的看门狗：定时唤醒服务，尽量弥补部分 ROM 划卡即冻结的问题 */
    @Volatile
    private var watchdogActive: Boolean = false
    private const val WATCHDOG_INTERVAL_MS = 60_000L

    fun start(ctx: Context, token: String, baseUrl: String, uid: Int) {
      try {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
          .edit()
          .putString(KEY_TOKEN, token)
          .putString(KEY_BASE, baseUrl)
          .putInt(KEY_UID, uid)
          .apply()
        val intent = Intent(ctx, KeepAliveService::class.java).apply {
          action = ACTION_START
          putExtra(EXTRA_TOKEN, token)
          putExtra(EXTRA_BASE, baseUrl)
          putExtra(EXTRA_UID, uid)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          ctx.startForegroundService(intent)
        } else {
          ctx.startService(intent)
        }
      } catch (e: Exception) {
        lastError = e.message ?: "startPushService failed"
      }
    }

    fun startFromPrefs(ctx: Context) {
      try {
        val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val token = p.getString(KEY_TOKEN, "") ?: ""
        if (token.isEmpty()) return
        val intent = Intent(ctx, KeepAliveService::class.java).apply { action = ACTION_START }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          ctx.startForegroundService(intent)
        } else {
          ctx.startService(intent)
        }
      } catch (_: Exception) {
      }
    }

    /** 用 JobScheduler 立即安排一次重启尝试（国产 ROM 划掉任务会清 Alarm，但 JobScheduler 往往还保留） */
    fun scheduleRestartJob(ctx: Context, delayMs: Long = 800L, periodic: Boolean = false) {
      try {
        val jm = ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
        val comp = ComponentName(ctx, RestartJobService::class.java)
        val builder = if (periodic) {
          JobInfo.Builder(JOB_WATCHDOG, comp)
            .setPeriodic(15 * 60 * 1000L)
            .setPersisted(true)
        } else {
          JobInfo.Builder(JOB_RESTART, comp)
            .setMinimumLatency(delayMs.coerceAtLeast(0L))
            .setOverrideDeadline(delayMs.coerceAtLeast(1000L) + 3000L)
            .setPriority(JobInfo.PRIORITY_HIGH)
        }
        jm.schedule(builder.build())
      } catch (_: Exception) {
      }
    }

    fun cancelWatchdogJob(ctx: Context) {
      try {
        val jm = ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
        jm.cancel(JOB_WATCHDOG)
      } catch (_: Exception) {
      }
    }

    /** 轻推一下正在运行的服务：如果 WS 断了就立刻重连 */
    fun nudge(ctx: Context) {
      try {
        val intent = Intent(ctx, KeepAliveService::class.java).apply { action = ACTION_START }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(intent) else ctx.startService(intent)
      } catch (_: Exception) {
      }
    }

    fun stop(ctx: Context) {
      try {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
      } catch (_: Exception) {
      }
      try {
        val jm = ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler
        jm?.cancel(JOB_RESTART)
        jm?.cancel(JOB_WATCHDOG)
      } catch (_: Exception) {
      }
      try {
        ctx.stopService(Intent(ctx, KeepAliveService::class.java))
      } catch (_: Exception) {
      }
    }
  }

  private val handler = Handler(Looper.getMainLooper())
  private val executor = Executors.newSingleThreadExecutor()

  private var token: String = ""
  private var baseUrl: String = ""
  private var uid: Int = 0
  private var shouldRun: Boolean = false
  private var webSocket: WebSocket? = null
  private var socketGeneration: Int = 0
  private var reconnectAttempt: Int = 0
  private var reconnectPending: Boolean = false
  private var lastAuthKey: String = ""

  private val httpClient: OkHttpClient by lazy {
    OkHttpClient.Builder()
      .connectTimeout(10, TimeUnit.SECONDS)
      .readTimeout(15, TimeUnit.SECONDS)
      .writeTimeout(15, TimeUnit.SECONDS)
      .build()
  }

  private val wsClient: OkHttpClient by lazy {
    OkHttpClient.Builder()
      .pingInterval(20, TimeUnit.SECONDS)
      .connectTimeout(10, TimeUnit.SECONDS)
      .readTimeout(0, TimeUnit.MILLISECONDS)
      .build()
  }

  private val fetchRunnable = Runnable {
    executor.execute {
      try {
        fetchAndNotify()
      } catch (e: Exception) {
        lastError = e.message ?: "fetchAndNotify failed"
      }
    }
  }

  @Volatile
  private var callPolling: Boolean = false
  @Volatile
  private var lastCallId: Long = 0L
  @Volatile
  private var callNotifId: Int = 0

  private val callPollRunnable = Runnable { pollIncomingCall() }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    running = true
    try {
      AppVisibility.ensureRegistered(application, isForegroundByImportance())
    } catch (_: Exception) {
    }
    ensureForeground()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    running = true
    ensureForeground()
    val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
    if (intent != null && intent.action == ACTION_START) {
      val t = intent.getStringExtra(EXTRA_TOKEN) ?: ""
      val b = intent.getStringExtra(EXTRA_BASE) ?: ""
      val u = intent.getIntExtra(EXTRA_UID, 0)
      if (t.isNotEmpty() && b.isNotEmpty()) {
        prefs.edit().putString(KEY_TOKEN, t).putString(KEY_BASE, b).putInt(KEY_UID, u).apply()
        // App 主动启动（用户打开/登录）时结束看门狗模式
        watchdogActive = false
      }
    }
    if (watchdogActive) {
      scheduleWatchdog(WATCHDOG_INTERVAL_MS)
    }
    // 常驻兜底：无论是否触发过 onTaskRemoved，都挂一个持久化周期 Job（JobScheduler 最小 15 分钟）
    scheduleRestartJob(this, 0L, true)
    token = prefs.getString(KEY_TOKEN, "") ?: ""
    baseUrl = prefs.getString(KEY_BASE, "") ?: ""
    uid = prefs.getInt(KEY_UID, 0)
    if (token.isEmpty() || baseUrl.isEmpty()) {
      shouldRun = false
      stopSelf()
      return START_NOT_STICKY
    }
    shouldRun = true
    val authKey = "$baseUrl|$token"
    if (authKey != lastAuthKey || webSocket == null || !wsConnected) {
      lastAuthKey = authKey
      reconnectAttempt = 0
      reconnectPending = false
      handler.removeCallbacksAndMessages(null)
      callPolling = false
      connectSocket()
    }
    if (!callPolling) {
      callPolling = true
      handler.removeCallbacks(callPollRunnable)
      handler.postDelayed(callPollRunnable, 1200)
    }
    return START_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    super.onTaskRemoved(rootIntent)
    // 从最近任务划掉 App：服务按 stopWithTask=false 继续存活；
    // 这里主动重连 WS，并启用 AlarmManager 看门狗，部分 ROM 会冻结/顺带杀进程时能尽快拉起。
    if (shouldRun) {
      watchdogActive = true
      if (!wsConnected) {
        reconnectPending = false
        reconnectAttempt = 0
        handler.removeCallbacksAndMessages(null)
        connectSocket()
      }
      // 立刻再次 startForegroundService 重申前台身份（ROM 划卡时可能削弱服务优先级）
      try {
        val self = Intent(this, KeepAliveService::class.java).apply { action = ACTION_START }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(self) else startService(self)
      } catch (_: Exception) {
      }
      // 三重兜底：Alarm 看门狗 + JobScheduler 立即重启 + 周期 Job 看门狗
      scheduleWatchdog(1500L)
      scheduleRestartJob(this, 800L)
      scheduleRestartJob(this, 0L, true)
    }
  }

  override fun onDestroy() {
    running = false
    watchdogActive = false
    callPolling = false
    shouldRun = false
    wsConnected = false
    handler.removeCallbacksAndMessages(null)
    try {
      webSocket?.close(1000, "service stopped")
    } catch (_: Exception) {
    }
    try {
      webSocket?.cancel()
    } catch (_: Exception) {
    }
    webSocket = null
    try {
      executor.shutdownNow()
    } catch (_: Exception) {
    }
    super.onDestroy()
  }

  /* ------------------------------------------------------------------ 前台服务通知 */

  private fun ensureForeground() {
    try {
      createKeepAliveChannel()
      val launch = packageManager.getLaunchIntentForPackage(packageName)?.apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      }
      var piFlags = PendingIntent.FLAG_UPDATE_CURRENT
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        piFlags = piFlags or PendingIntent.FLAG_IMMUTABLE
      }
      val pi = if (launch != null) PendingIntent.getActivity(this, 0, launch, piFlags) else null
      val builder = NotificationCompat.Builder(this, CHANNEL_KEEPALIVE)
        .setSmallIcon(android.R.drawable.stat_notify_chat)
        .setContentTitle("EchoChat")
        .setContentText("正在保持消息连接")
        .setOngoing(true)
        .setShowWhen(false)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_SERVICE)
        .setSilent(true)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      if (pi != null) {
        builder.setContentIntent(pi)
      }
      val notification = builder.build()
      if (Build.VERSION.SDK_INT >= 34) {
        try {
          startForeground(NOTIF_KEEPALIVE, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } catch (_: Exception) {
          startForeground(NOTIF_KEEPALIVE, notification)
        }
      } else {
        startForeground(NOTIF_KEEPALIVE, notification)
      }
    } catch (e: Exception) {
      lastError = e.message ?: "startForeground failed"
    }
  }

  private fun createKeepAliveChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    try {
      val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (mgr.getNotificationChannel(CHANNEL_KEEPALIVE) != null) return
      // 国产 ROM（ColorOS/MIUI 等）会把 LOW 重要级的前台服务通知判定为「非核心」直接强杀，
      // 这里用 HIGH 重要级但关闭声音/震动/角标，让系统仍按前台服务保护，同时不打扰用户。
      val channel = NotificationChannel(
        CHANNEL_KEEPALIVE,
        "后台消息连接",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "保持消息实时连接，及时接收新消息"
        setShowBadge(false)
        enableLights(false)
        enableVibration(false)
        setSound(null, null)
        lockscreenVisibility = Notification.VISIBILITY_SECRET
      }
      mgr.createNotificationChannel(channel)
    } catch (_: Exception) {
    }
  }

  /* ------------------------------------------------------------------ WebSocket */

  private fun buildWsUrl(): String {
    var b = baseUrl.trim().trimEnd('/')
    b = when {
      b.startsWith("https://", ignoreCase = true) -> "wss://" + b.substring(8)
      b.startsWith("http://", ignoreCase = true) -> "ws://" + b.substring(7)
      b.startsWith("ws://", ignoreCase = true) || b.startsWith("wss://", ignoreCase = true) -> b
      else -> "ws://$b"
    }
    return "$b/ws?token=" + Uri.encode(token)
  }

  private fun connectSocket() {
    if (!shouldRun || token.isEmpty() || baseUrl.isEmpty()) return
    val gen = ++socketGeneration
    try {
      val request = Request.Builder().url(buildWsUrl()).build()
      val listener = object : WebSocketListener() {
        override fun onOpen(webSocket: WebSocket, response: Response) {
          if (gen != socketGeneration) return
          wsConnected = true
          reconnectAttempt = 0
          lastError = ""
          // 连上后补一次检查：断线期间可能已经有新消息
          scheduleFetch(300)
        }

        override fun onMessage(webSocket: WebSocket, text: String) {
          if (gen != socketGeneration) return
          try {
            val obj = JSONObject(text)
            val type = obj.optString("type", "")
            if (type == "dm_update" || type == "group_update") {
              lastEventAt = System.currentTimeMillis()
              scheduleFetch(350)
            }
          } catch (_: Exception) {
          }
        }

        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
          try {
            webSocket.close(1000, null)
          } catch (_: Exception) {
          }
        }

        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
          if (gen != socketGeneration) return
          handleSocketLost("closed: $code")
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
          if (gen != socketGeneration) return
          val code = response?.code ?: 0
          lastError = if (code > 0) "ws http $code: ${t.message ?: ""}" else (t.message ?: "ws failure")
          handleSocketLost(lastError)
        }
      }
      webSocket = wsClient.newWebSocket(request, listener)
    } catch (e: Exception) {
      lastError = e.message ?: "ws connect failed"
      handleSocketLost(lastError)
    }
  }

  private fun handleSocketLost(reason: String) {
    wsConnected = false
    if (!shouldRun || reconnectPending) return
    reconnectPending = true
    val delay = when (reconnectAttempt) {
      0 -> 2000L
      1 -> 3000L
      2 -> 5000L
      3 -> 8000L
      else -> 15000L
    }
    reconnectAttempt += 1
    handler.postDelayed({
      reconnectPending = false
      if (shouldRun) connectSocket()
    }, delay)
  }

  private fun scheduleFetch(delayMs: Long) {
    handler.removeCallbacks(fetchRunnable)
    handler.postDelayed(fetchRunnable, delayMs)
  }

  /* ------------------------------------------------------------------ 拉取未读并推送 */

  private fun fetchJson(path: String): JSONObject? {
    return try {
      val url = baseUrl.trim().trimEnd('/') + path
      val req = Request.Builder()
        .url(url)
        .header("Accept", "application/json")
        .header("Authorization", "Bearer $token")
        .get()
        .build()
      val resp = httpClient.newCall(req).execute()
      resp.use {
        if (!it.isSuccessful) return null
        val text = it.body?.string() ?: return null
        JSONObject(text)
      }
    } catch (e: Exception) {
      lastError = e.message ?: "http failed"
      null
    }
  }

  private fun jstr(o: JSONObject, key: String): String {
    if (!o.has(key) || o.isNull(key)) return ""
    return o.optString(key, "")
  }

  /** 仅按进程 importance 判断（前台 Activity=100；前台服务进程为 125，不算前台） */
  private fun isForegroundByImportance(): Boolean {
    return try {
      val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val procs = am.runningAppProcesses ?: return false
      for (p in procs) {
        if (p.processName == packageName) {
          return p.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
        }
      }
      false
    } catch (_: Exception) {
      false
    }
  }

  /** 应用是否处于前台：优先用 Activity 生命周期计数，未注册时退回 importance 判断 */
  private fun isAppInForeground(): Boolean {
    return if (AppVisibility.isRegistered()) {
      AppVisibility.instance.isForeground
    } else {
      isForegroundByImportance()
    }
  }

  /** 看门狗：过一段时间发一个广播尝试拉起/唤醒服务（不额外申请精确闹钟权限） */
  private fun scheduleWatchdog(delayMs: Long) {
    try {
      val am = (getSystemService(Context.ALARM_SERVICE) as? AlarmManager) ?: return
      val intent = Intent(this, BootReceiver::class.java).apply {
        action = BootReceiver.ACTION_WAKE_PUSH
      }
      var flags = PendingIntent.FLAG_UPDATE_CURRENT
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        flags = flags or PendingIntent.FLAG_IMMUTABLE
      }
      val pi = PendingIntent.getBroadcast(this, 5021, intent, flags)
      val at = SystemClock.elapsedRealtime() + delayMs
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi)
      } else {
        am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi)
      }
    } catch (_: Exception) {
    }
  }

  private fun fetchAndNotify() {
    if (!shouldRun || token.isEmpty()) return
    val dm = fetchJson("/api/dm/conversations")
    val gr = fetchJson("/api/groups")
    val pf = fetchJson("/api/conversations/prefs")

    val blocked = HashMap<String, Boolean>()
    pf?.optJSONObject("data")?.optJSONArray("list")?.let { arr ->
      for (i in 0 until arr.length()) {
        val o = arr.optJSONObject(i) ?: continue
        val scene = o.optString("scene", "")
        val tid = o.optLong("target_id", 0)
        if (o.optInt("muted", 0) == 1 || o.optInt("hidden", 0) == 1) {
          blocked["$scene:$tid"] = true
        }
      }
    }

    var bestScene: String? = null
    var bestId = 0L
    var bestTitle = ""
    var bestBody = ""
    var bestTs = ""
    var bestKey = ""

    fun consider(scene: String, id: Long, title: String, body: String, unread: Int, ts: String) {
      if (id <= 0L || unread <= 0 || blocked["$scene:$id"] == true) return
      val key = "$scene:$id:$unread:$ts:$body"
      if (bestScene == null || ts > bestTs) {
        bestScene = scene
        bestId = id
        bestTitle = title.ifBlank { "新消息" }
        bestBody = body.ifBlank { "[新消息]" }
        bestTs = ts
        bestKey = key
      }
    }

    dm?.optJSONObject("data")?.optJSONArray("list")?.let { arr: JSONArray ->
      for (i in 0 until arr.length()) {
        val item = arr.optJSONObject(i) ?: continue
        val u = item.optJSONObject("user") ?: continue
        val id = u.optLong("id", 0)
        val unread = item.optInt("unread", 0)
        val title = jstr(u, "nickname").ifBlank { jstr(u, "username") }.ifBlank { "新消息" }
        val body = jstr(item, "last_message").ifBlank { "[新消息]" }
        consider("dm", id, title, body, unread, jstr(item, "updated_at"))
      }
    }

    gr?.optJSONObject("data")?.optJSONArray("list")?.let { arr ->
      for (i in 0 until arr.length()) {
        val item = arr.optJSONObject(i) ?: continue
        if (item.optInt("muted", 0) == 1) continue
        val id = item.optLong("id", 0)
        val unread = item.optInt("unread", 0)
        val title = jstr(item, "name").ifBlank { "群聊" }
        val body = jstr(item, "last_message").ifBlank { "[新消息]" }
        consider("group", id, title, body, unread, jstr(item, "last_time"))
      }
    }

    val scene = bestScene ?: return
    if (bestId <= 0L || bestKey.isEmpty()) return
    val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
    val lastKey = prefs.getString(KEY_LAST, "") ?: ""
    if (lastKey == bestKey) return
    prefs.edit().putString(KEY_LAST, bestKey).apply()

    // 前台：JS 的应用内顶部通知卡会处理，不重复弹系统通知
    if (isAppInForeground()) return
    postMessageNotification(scene, bestId, bestTitle, bestBody)
  }

  /* ------------------------------------------------------------------ 来电轮询与通知 */

  private fun pollIncomingCall() {
    if (!shouldRun) {
      callPolling = false
      return
    }
    if (isAppInForeground()) {
      // 前台 JS 的 CallProvider 负责来电界面，清掉可能残留的来电通知
      if (callNotifId != 0) {
        clearCallNotification()
      }
      lastCallId = 0L
      handler.postDelayed(callPollRunnable, 2000L)
      return
    }
    executor.execute {
      try {
        val res = fetchJson("/api/call/incoming")
        val call = res?.optJSONObject("data")?.optJSONObject("call")
        if (call == null) {
          if (callNotifId != 0) {
            clearCallNotification()
          }
          lastCallId = 0L
        } else {
          val id = call.optLong("id", 0)
          val status = jstr(call, "status")
          val role = jstr(call, "role")
          if (id > 0 && status == "ringing" && role == "callee" && id != lastCallId) {
            lastCallId = id
            postIncomingCallNotification(id, call.optInt("type", 1), call.optJSONObject("peer"))
          }
        }
      } catch (_: Exception) {
      }
      if (shouldRun) {
        handler.postDelayed(callPollRunnable, CALL_POLL_INTERVAL_MS)
      }
    }
  }

  private fun clearCallNotification() {
    try {
      val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      mgr.cancel(callNotifId)
    } catch (_: Exception) {
    }
    callNotifId = 0
  }

  private fun ensureCallChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    try {
      val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (mgr.getNotificationChannel(CHANNEL_CALLS) != null) return
      val sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
      val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      val channel = NotificationChannel(CHANNEL_CALLS, "来电通知", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "语音通话、视频通话来电提醒"
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 800, 600, 800, 600, 800)
        enableLights(true)
        lightColor = Color.parseColor("#07C160")
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        setShowBadge(true)
        setSound(sound, attrs)
      }
      mgr.createNotificationChannel(channel)
    } catch (_: Exception) {
    }
  }

  private fun postIncomingCallNotification(callId: Long, type: Int, peer: JSONObject?) {
    if (!canPostNotifications()) return
    try {
      ensureCallChannel()
      val isVideo = type == 2
      val name = (peer?.let { jstr(it, "nickname") } ?: "").ifBlank {
        peer?.let { jstr(it, "username") } ?: ""
      }.ifBlank { "好友" }
      val title = if (isVideo) "视频来电" else "语音来电"
      val body = if (isVideo) "$name 邀请你进行视频通话" else "$name 邀请你进行语音通话"
      val launch = packageManager.getLaunchIntentForPackage(packageName)?.apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      }
      var piFlags = PendingIntent.FLAG_UPDATE_CURRENT
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        piFlags = piFlags or PendingIntent.FLAG_IMMUTABLE
      }
      val pi = if (launch != null) {
        PendingIntent.getActivity(this, NOTIF_CALL_BASE + (callId % 1000).toInt(), launch, piFlags)
      } else {
        null
      }
      val builder = NotificationCompat.Builder(this, CHANNEL_CALLS)
        .setSmallIcon(android.R.drawable.stat_notify_chat)
        .setColor(Color.parseColor("#07C160"))
        .setContentTitle(title)
        .setContentText(body)
        .setTicker(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_CALL)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setAutoCancel(true)
        .setOngoing(false)
        .setShowWhen(true)
        .setWhen(System.currentTimeMillis())
        .setDefaults(NotificationCompat.DEFAULT_ALL)
      if (pi != null) {
        builder.setContentIntent(pi)
        // 锁屏/后台来电：全屏通知直接拉起 App 来电界面（无权限时退化为普通高优先级横幅）
        builder.setFullScreenIntent(pi, true)
      }
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        builder.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE))
        builder.setVibrate(longArrayOf(0, 800, 600, 800, 600, 800))
      }
      val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val notifId = NOTIF_CALL_BASE + (callId % 1000).toInt()
      callNotifId = notifId
      mgr.notify(notifId, builder.build())
    } catch (e: Exception) {
      lastError = e.message ?: "call notify failed"
    }
  }

  /* ------------------------------------------------------------------ 系统通知 */

  private fun canPostNotifications(): Boolean {
    return try {
      if (Build.VERSION.SDK_INT >= 33) {
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
          return false
        }
      }
      val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        mgr.areNotificationsEnabled()
      } else {
        true
      }
    } catch (_: Exception) {
      false
    }
  }

  private fun ensureMessageChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    try {
      val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      // 清理历史消息渠道，避免旧渠道（可能被系统记为低重要级/无声音）继续生效
      for (legacy in listOf("echochat-messages", "echochat-messages-v2")) {
        try {
          if (mgr.getNotificationChannel(legacy) != null) mgr.deleteNotificationChannel(legacy)
        } catch (_: Exception) {
        }
      }
      val existing = mgr.getNotificationChannel(CHANNEL_MESSAGES)
      if (existing != null && existing.importance >= NotificationManager.IMPORTANCE_HIGH) {
        return
      }
      if (existing != null) {
        mgr.deleteNotificationChannel(CHANNEL_MESSAGES)
      }
      val channel = NotificationChannel(
        CHANNEL_MESSAGES,
        "新消息通知",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "收到私信、群聊消息时提醒"
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 250, 200, 250)
        enableLights(true)
        lightColor = Color.parseColor("#07C160")
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        setShowBadge(true)
        val attrs = AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_NOTIFICATION)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
        setSound(Settings.System.DEFAULT_NOTIFICATION_URI, attrs)
      }
      mgr.createNotificationChannel(channel)
    } catch (_: Exception) {
    }
  }

  private fun postMessageNotification(scene: String, targetId: Long, title: String, body: String) {
    if (!canPostNotifications()) return
    try {
      ensureMessageChannel()
      val deepLink = "echox://" + scene + "/" + targetId + (if (title.isNotBlank()) "?title=" + Uri.encode(title) else "")
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(deepLink)).apply {
        setPackage(packageName)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      }
      var piFlags = PendingIntent.FLAG_UPDATE_CURRENT
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        piFlags = piFlags or PendingIntent.FLAG_IMMUTABLE
      }
      val pi = PendingIntent.getActivity(this, "$scene:$targetId".hashCode(), intent, piFlags)
      val builder = NotificationCompat.Builder(this, CHANNEL_MESSAGES)
        .setSmallIcon(android.R.drawable.stat_notify_chat)
        .setColor(Color.parseColor("#07C160"))
        .setContentTitle(title)
        .setContentText(body)
        .setTicker(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setCategory(NotificationCompat.CATEGORY_MESSAGE)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setAutoCancel(true)
        .setOnlyAlertOnce(false)
        .setShowWhen(true)
        .setWhen(System.currentTimeMillis())
        .setDefaults(NotificationCompat.DEFAULT_SOUND or NotificationCompat.DEFAULT_VIBRATE or NotificationCompat.DEFAULT_LIGHTS)
        .setContentIntent(pi)
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        builder.setSound(Settings.System.DEFAULT_NOTIFICATION_URI)
        builder.setVibrate(longArrayOf(0, 250, 200, 250))
      }
      val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val notifId = ("msg:$scene:$targetId").hashCode()
      mgr.notify(notifId, builder.build())
    } catch (e: Exception) {
      lastError = e.message ?: "notify failed"
    }
  }
}
