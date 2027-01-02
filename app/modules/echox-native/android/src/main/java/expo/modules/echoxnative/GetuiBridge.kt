package expo.modules.echoxnative

import android.content.Context
import com.igexin.sdk.PushManager

/**
 * 个推 SDK 桥接：
 * - init：在 MainApplication.onCreate 与原生模块加载时调用（幂等）；
 * - 保存个推 CID / 在线状态到 SharedPreferences，供 JS 取 CID 上报后端；
 * - 推送到达/点击的业务处理由个推 SDK + 通知点击深链完成。
 */
object GetuiBridge {
  private const val PREFS = "echochat_getui"
  private const val KEY_CID = "cid"
  private const val KEY_ONLINE = "online"

  @Volatile
  var initialized: Boolean = false

  fun init(context: Context) {
    if (initialized) return
    try {
      val app = context.applicationContext
      val pm = PushManager.getInstance()
      pm.preInit(app)
      pm.initialize(app)
      initialized = true
    } catch (_: Exception) {
    }
  }

  fun saveCid(context: Context, cid: String) {
    try {
      context.applicationContext
        .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit()
        .putString(KEY_CID, cid)
        .apply()
    } catch (_: Exception) {
    }
  }

  fun saveOnline(context: Context, online: Boolean) {
    try {
      context.applicationContext
        .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit()
        .putBoolean(KEY_ONLINE, online)
        .apply()
    } catch (_: Exception) {
    }
  }

  fun getCid(context: Context): String {
    val app = context.applicationContext
    var cid = ""
    try {
      cid = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_CID, "") ?: ""
    } catch (_: Exception) {
    }
    if (cid.isEmpty()) {
      try {
        cid = PushManager.getInstance().getClientid(app) ?: ""
        if (cid.isNotEmpty()) saveCid(app, cid)
      } catch (_: Exception) {
      }
    }
    return cid
  }
}
