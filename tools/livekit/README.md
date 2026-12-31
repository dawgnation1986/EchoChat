# EchoChat 语音 / 视频通话（LiveKit）部署包

> 语言说明：
> - **LiveKit Server**：官方服务端为 **Go** 编写的单二进制 `livekit-server`（本包直接下载官方 Linux 二进制，无需编译）
> - **管理面板**：`tools/rtc-panel` 是 **Go** 编写的 `echox-panel`（通话记录、实时房间/参与者、LiveKit 服务启停与日志）
> - **应用后台**：Laravel 12 + Filament 3（PHP）里的「IM 配置中心」可配置 LiveKit 地址 / Key / Secret 与通话开关
> - **本部署包脚本**：Bash + YAML + systemd

## 目录
| 文件 | 说明 |
| --- | --- |
| `install-livekit.sh` | 一键安装脚本：下载 livekit-server、写 `/etc/livekit.yaml`、安装 systemd 服务、放行防火墙端口（7880/7881/50000-50020UDP）并启动 |
| `livekit.yaml.example` | LiveKit 配置模板（信令端口、RTC TCP/UDP、API Key/Secret） |
| `livekit.service` | systemd 服务单元 |
| `../rtc-panel/` | Go 编写的 LiveKit 通话管理面板（可选，独立部署） |

## 一键安装（CentOS 7 / Ubuntu 20+，root）
```bash
bash tools/livekit/install-livekit.sh
# 自定义版本 / Key / Secret / 公网 IP：
LIVEKIT_VERSION=1.14.1 LIVEKIT_KEY=echochat LIVEKIT_SECRET=你的长随机密钥 bash tools/livekit/install-livekit.sh
```
脚本执行后会输出：
- `LiveKit URL`：`ws://<服务器IP>:7880`
- `API Key` / `API Secret`

把这三项填入后台 **http://<服务器IP>/admin/im-settings → 语音 / 视频通话（LiveKit）**，并打开「开启语音 / 视频通话」开关即可。

## 端口
| 端口 | 协议 | 用途 |
| --- | --- | --- |
| 7880 | TCP | HTTP / WebSocket 信令 |
| 7881 | TCP | WebRTC over TCP |
| 50000-50020 | UDP | WebRTC 媒体流 |

## 手动安装
```bash
curl -sSL -o /tmp/livekit.tar.gz \
  https://github.com/livekit/livekit/releases/download/v1.14.1/livekit_1.14.1_linux_amd64.tar.gz
tar xzf /tmp/livekit.tar.gz -C /usr/local/bin livekit-server
cp tools/livekit/livekit.yaml.example /etc/livekit.yaml   # 修改 keys
cp tools/livekit/livekit.service /etc/systemd/system/livekit.service
systemctl daemon-reload && systemctl enable --now livekit
```

## 接口与鉴权
- APP 通过 `GET /api/call/config` 获取是否开启与信令地址
- `POST /api/call/create` 等接口由 `backend/server/api/call.php` 使用 API Key/Secret 签发 LiveKit JWT（HS256），服务端代码在仓库 `backend/server/api/call.php`
- 客户端代码：`app/src/shared/call/`（`@livekit/react-native` + `livekit-client`）
