<?php
/**
 * 离线消息推送：FCM HTTP v1
 * - 设备在 App 端用 expo-notifications 的 getDevicePushTokenAsync() 取 FCM token，注册到 /push/register；
 * - 服务账号 JSON 存在 app_config('fcm_service_account')，不写进代码仓库；
 * - 私信 / 群消息 / 站内通知触发推送，点通知由 App 跳转到对应会话。
 */

function push_tokens_table_ok(): bool
{
    static $ok = null;
    if ($ok !== null) {
        return $ok;
    }
    try {
        db()->query('SELECT 1 FROM push_tokens LIMIT 1');
        $ok = true;
    } catch (Throwable $e) {
        $ok = false;
    }
    return $ok;
}

/** 读取并校验 FCM 服务账号（存 app_config，支持 JSON 字符串或文件路径） */
function fcm_service_account(): ?array
{
    static $cached = false;
    if ($cached !== false) {
        return $cached;
    }
    $raw = trim((string)app_config('fcm_service_account', ''));
    if ($raw === '') {
        $cached = null;
        return null;
    }
    if ($raw[0] !== '{') {
        $file = $raw;
        if (is_file($file)) {
            $raw = (string)@file_get_contents($file);
        }
    }
    $data = json_decode($raw, true);
    if (!is_array($data) || empty($data['client_email']) || empty($data['private_key']) || empty($data['project_id'])) {
        $cached = null;
        return null;
    }
    $cached = $data;
    return $cached;
}

/** 服务端推送总开关：后台 push_enabled 不为 0 且已配置 FCM 服务账号 */
function push_enabled(): bool
{
    if ((string)app_config('push_enabled', '1') === '0') {
        return false;
    }
    return fcm_service_account() !== null && push_tokens_table_ok();
}

function push_b64url(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function push_http_request(string $url, string $method, array $headers, ?string $body = null, int $timeout = 10): array
{
    if (!function_exists('curl_init')) {
        return ['status' => 0, 'body' => '', 'error' => 'curl 扩展不可用'];
    }
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    }
    $resp = curl_exec($ch);
    $err = curl_error($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return ['status' => $status, 'body' => is_string($resp) ? $resp : '', 'error' => $err];
}

function push_token_cache_file(): string
{
    return dirname(__DIR__, 2) . '/storage/cache/fcm_access_token.json';
}

function push_clear_token_cache(): void
{
    $file = push_token_cache_file();
    if (is_file($file)) {
        @unlink($file);
    }
}

/** 用服务账号私钥换 OAuth2 access_token，带文件缓存（约 55 分钟有效） */
function fcm_access_token(array $sa): string
{
    $file = push_token_cache_file();
    $keyHash = md5(($sa['client_email'] ?? '') . '|' . ($sa['private_key'] ?? ''));
    if (is_file($file)) {
        $cached = json_decode((string)@file_get_contents($file), true);
        if (is_array($cached) && ($cached['key'] ?? '') === $keyHash && (int)($cached['exp'] ?? 0) > time() + 60) {
            return (string)($cached['token'] ?? '');
        }
    }
    $now = time();
    $header = push_b64url(json_encode(['alg' => 'RS256', 'typ' => 'JWT'], JSON_UNESCAPED_SLASHES));
    $claim = push_b64url(json_encode([
        'iss' => (string)$sa['client_email'],
        'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
        'aud' => 'https://oauth2.googleapis.com/token',
        'iat' => $now,
        'exp' => $now + 3600,
    ], JSON_UNESCAPED_SLASHES));
    $signing = $header . '.' . $claim;
    $sig = '';
    $pkey = @openssl_pkey_get_private((string)$sa['private_key']);
    if (!$pkey || !@openssl_sign($signing, $sig, $pkey, OPENSSL_ALGO_SHA256)) {
        log_line('fcm: 服务账号私钥签名失败');
        return '';
    }
    $res = push_http_request(
        'https://oauth2.googleapis.com/token',
        'POST',
        ['Content-Type: application/x-www-form-urlencoded'],
        http_build_query([
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            'assertion' => $signing . '.' . push_b64url($sig),
        ]),
        10
    );
    $json = json_decode($res['body'], true);
    $token = is_array($json) ? (string)($json['access_token'] ?? '') : '';
    if ($token === '') {
        log_line('fcm: 获取 access_token 失败 status=' . $res['status'] . ' body=' . mb_substr($res['body'], 0, 200));
        return '';
    }
    $expires = max(600, (int)($json['expires_in'] ?? 3600));
    $dir = dirname($file);
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    @file_put_contents($file, json_encode(['token' => $token, 'exp' => $now + $expires, 'key' => $keyHash]), LOCK_EX);
    return $token;
}

/**
 * 给单个设备发一条 FCM 通知
 * @return array{ok:bool,invalid:bool,unauthorized:bool,error?:string}
 */
function fcm_send_one(array $sa, string $accessToken, string $deviceToken, string $title, string $body, array $data = []): array
{
    $dataStrings = [];
    foreach ($data as $k => $v) {
        if ($v === null) {
            continue;
        }
        $dataStrings[(string)$k] = is_bool($v) ? ($v ? '1' : '0') : (string)$v;
    }
    $message = [
        'token' => $deviceToken,
        'notification' => [
            'title' => mb_substr($title, 0, 80),
            'body' => mb_substr($body, 0, 200),
        ],
        'data' => $dataStrings,
        'android' => [
            'priority' => 'HIGH',
            'notification' => [
                'channel_id' => 'echochat-messages-v3',
                'sound' => 'default',
                'color' => '#07C160',
            ],
        ],
    ];
    $url = 'https://fcm.googleapis.com/v1/projects/' . rawurlencode((string)$sa['project_id']) . '/messages:send';
    $res = push_http_request(
        $url,
        'POST',
        [
            'Authorization: Bearer ' . $accessToken,
            'Content-Type: application/json; charset=utf-8',
        ],
        json_encode(['message' => $message], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        10
    );
    if ($res['status'] === 200) {
        return ['ok' => true, 'invalid' => false, 'unauthorized' => false];
    }
    $json = json_decode($res['body'], true);
    $errorCode = '';
    $invalid = false;
    if (is_array($json)) {
        foreach ((array)($json['error']['details'] ?? []) as $d) {
            $code = strtoupper((string)($d['errorCode'] ?? ''));
            if ($code === 'UNREGISTERED' || $code === 'INVALID_ARGUMENT' || $code === 'SENDER_ID_MISMATCH') {
                $invalid = true;
            }
            if ($code !== '') {
                $errorCode = $code;
            }
        }
        if (empty($errorCode)) {
            $errorCode = (string)($json['error']['status'] ?? '');
        }
        if (strpos($res['body'], 'registration token') !== false || strpos($res['body'], 'Requested entity was not found') !== false) {
            $invalid = true;
        }
    }
    return [
        'ok' => false,
        'invalid' => $invalid,
        'unauthorized' => $res['status'] === 401 || $errorCode === 'UNAUTHENTICATED',
        'error' => 'status=' . $res['status'] . ' ' . $errorCode . ' ' . mb_substr($res['body'], 0, 200),
    ];
}

/** 给指定用户的所有已注册设备推送一条系统通知（App 不在线也能收到） */
function push_send_to_user(int $userId, string $title, string $body, array $data = []): void
{
    try {
        if ($userId <= 0 || !push_enabled()) {
            return;
        }
        $sa = fcm_service_account();
        if (!$sa) {
            return;
        }
        $stmt = db()->prepare('SELECT token FROM push_tokens WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20');
        $stmt->execute([$userId]);
        $tokens = array_values(array_filter(array_map(static fn($r) => (string)$r['token'], $stmt->fetchAll())));
        if (!$tokens) {
            return;
        }
        $access = fcm_access_token($sa);
        if ($access === '') {
            return;
        }
        foreach ($tokens as $tk) {
            $res = fcm_send_one($sa, $access, $tk, $title, $body, $data);
            if (!empty($res['unauthorized'])) {
                push_clear_token_cache();
                $access = fcm_access_token($sa);
                if ($access === '') {
                    break;
                }
                $res = fcm_send_one($sa, $access, $tk, $title, $body, $data);
            }
            if (!empty($res['invalid'])) {
                try {
                    db()->prepare('DELETE FROM push_tokens WHERE token = ?')->execute([$tk]);
                } catch (Throwable $e) {
                    // 忽略清理失败
                }
                continue;
            }
            if (empty($res['ok'])) {
                log_line('fcm push fail userId=' . $userId . ' ' . (string)($res['error'] ?? ''));
            }
        }
    } catch (Throwable $e) {
        log_line('push_send_to_user error: ' . $e->getMessage());
    }
}

/** 站内通知 notify() 的统一推送钩子：私信按发送者跳转，其余为普通通知 */
function push_handle_notify(int $userId, string $type, string $title, string $content, int $actorId = 0): void
{
    try {
        if (!push_enabled()) {
            return;
        }
        if ($type === 'message' && $actorId > 0) {
            $actorName = '';
            try {
                $st = db()->prepare('SELECT nickname, username FROM users WHERE id = ? LIMIT 1');
                $st->execute([$actorId]);
                $row = $st->fetch();
                if ($row) {
                    $actorName = trim((string)($row['nickname'] ?? '')) ?: (string)($row['username'] ?? '');
                }
            } catch (Throwable $e) {
                // 忽略
            }
            $body = trim($content) !== '' ? $content : '给你发来一条消息';
            push_send_to_user($userId, $actorName !== '' ? $actorName : $title, $body, [
                'scene' => 'dm',
                'targetId' => (string)$actorId,
                'title' => $actorName,
                'type' => $type,
            ]);
            return;
        }
        push_send_to_user($userId, $title, $content !== '' ? $content : $title, ['type' => $type]);
    } catch (Throwable $e) {
        log_line('push_handle_notify error: ' . $e->getMessage());
    }
}

/** 群消息推送给其他成员（跳过发送者、退群成员以及开启免打扰的会话） */
function push_group_message(int $groupId, int $senderId, string $senderName, string $preview): void
{
    try {
        if ($groupId <= 0 || !push_enabled()) {
            return;
        }
        $gst = db()->prepare('SELECT id, name FROM chat_groups WHERE id = ? LIMIT 1');
        $gst->execute([$groupId]);
        $group = $gst->fetch();
        if (!$group) {
            return;
        }
        $groupName = trim((string)($group['name'] ?? '')) ?: '群聊';
        $mst = db()->prepare('SELECT user_id FROM chat_group_members WHERE group_id = ? AND status = 1 AND user_id <> ?');
        $mst->execute([$groupId, $senderId]);
        $members = array_map('intval', array_column($mst->fetchAll(), 'user_id'));
        if (!$members) {
            return;
        }
        $pst = db()->prepare("SELECT muted FROM conversation_prefs WHERE user_id = ? AND scene = 'group' AND target_id = ? LIMIT 1");
        $sender = trim($senderName) !== '' ? $senderName : '群成员';
        $body = $preview !== '' ? ($sender . ': ' . $preview) : ($sender . ' 发来一条消息');
        foreach ($members as $memberId) {
            try {
                $pst->execute([$memberId, $groupId]);
                $pref = $pst->fetch();
                if ($pref && (int)($pref['muted'] ?? 0) === 1) {
                    continue;
                }
            } catch (Throwable $e) {
                // 忽略免打扰查询失败
            }
            push_send_to_user($memberId, $groupName, $body, [
                'scene' => 'group',
                'targetId' => (string)$groupId,
                'title' => $groupName,
                'type' => 'group',
            ]);
        }
    } catch (Throwable $e) {
        log_line('push_group_message error: ' . $e->getMessage());
    }
}

/** POST /push/register —— 注册/更新当前设备的 FCM 推送 token */
function api_push_register(): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $token = trim((string)input('token', ''));
    if ($token === '' || strlen($token) < 20 || strlen($token) > 500) {
        json_fail('推送 token 无效');
    }
    $platform = trim((string)input('platform', 'android'));
    if (!in_array($platform, ['android', 'ios', 'web'], true)) {
        $platform = 'android';
    }
    $device = mb_substr(trim((string)input('device', '')), 0, 120);
    if (!push_tokens_table_ok()) {
        json_fail('推送数据表未初始化，请先执行升级脚本');
    }
    db()->prepare(
        'INSERT INTO push_tokens (user_id, token, platform, device, created_at, updated_at)
         VALUES (?, ?, ?, ?, NOW(), NOW())
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), platform = VALUES(platform), device = VALUES(device), updated_at = NOW()'
    )->execute([$uid, $token, $platform, $device]);
    json_ok(['registered' => true, 'push_enabled' => push_enabled()], '推送已注册');
}

/** POST /push/unregister —— 退出登录 / 关闭通知时移除当前设备 token */
function api_push_unregister(): void
{
    $user = require_user();
    $token = trim((string)input('token', ''));
    if ($token !== '' && push_tokens_table_ok()) {
        db()->prepare('DELETE FROM push_tokens WHERE user_id = ? AND token = ?')->execute([(int)$user['id'], $token]);
    }
    json_ok(['removed' => true], '已取消推送');
}

/** GET /push/status —— 查看服务端推送是否已启用（后台配置 FCM 服务账号后为 true） */
function api_push_status(): void
{
    require_user();
    $count = 0;
    if (push_tokens_table_ok()) {
        try {
            $st = db()->prepare('SELECT COUNT(*) AS c FROM push_tokens WHERE user_id = ?');
            $st->execute([(int)current_user()['id']]);
            $count = (int)($st->fetch()['c'] ?? 0);
        } catch (Throwable $e) {
            $count = 0;
        }
    }
    json_ok(['push_enabled' => push_enabled(), 'tokens' => $count]);
}
