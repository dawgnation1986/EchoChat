package expo.modules.echoxnative

import android.content.Context
import com.igexin.sdk.GTIntentService
import com.igexin.sdk.message.GTCmdMessage
import com.igexin.sdk.message.GTNotificationMessage
import com.igexin.sdk.message.GTTransmitMessage

/**
 * 个推回调服务：接收 CID、透传消息、通知到达/点击事件。
 * 通知点击的深链跳转由个推 SDK 的 intent 点击行为 + App Linking 处理完成。
 */
class EchoIntentService : GTIntentService() {
  override fun onReceiveServicePid(context: Context?, pid: Int) {}

  override fun onReceiveMessageData(context: Context?, msg: GTTransmitMessage?) {
    // 目前只发通知消息，不使用透传
  }

  override fun onReceiveClientId(context: Context?, clientid: String?) {
    if (context != null && !clientid.isNullOrBlank()) {
      GetuiBridge.saveCid(context, clientid)
    }
  }

  override fun onReceiveOnlineState(context: Context?, online: Boolean) {
    if (context != null) {
      GetuiBridge.saveOnline(context, online)
    }
  }

  override fun onReceiveCommandResult(context: Context?, cmdMessage: GTCmdMessage?) {}

  override fun onNotificationMessageArrived(context: Context?, message: GTNotificationMessage?) {}

  override fun onNotificationMessageClicked(context: Context?, message: GTNotificationMessage?) {}
}
