<?php
/**
 * 邮箱验证码与绑定邮箱
 * 后台配置：email_verify_enabled / register_mode(normal|email) / email_smtp_* / email_code_ttl / email_code_interval
 * 支持用途：register（邮箱注册）、bind（绑定/更换邮箱）、login（邮箱验证码登录）
 */

function email_setting(string $key, string $default = ''): string
{
    return trim((string)app_config('email_' . $key, $default));
}

function email_verify_enabled(): bool
{
    return app_config('email_verify_enabled', '1') === '1';
}

/** 当前生效的注册模式：normal 常规（无需邮箱验证）/ email 邮箱验证注册 */
function email_register_mode(): string
{
    if (!email_verify_enabled()) {
        return 'normal';
    }
    return app_config('register_mode', 'normal') === 'email' ? 'email' : 'normal';
}

/** 公共配置：App 登录/注册页据此切换结构 */
function api_auth_config(): void
{
    json_ok([
        'register_mode' => email_register_mode(),
        'email_verify_enabled' => email_verify_enabled(),
        'email_code_ttl' => max(1, (int)app_config('email_code_ttl', '10')),
        'email_code_interval' => max(30, (int)app_config('email_code_interval', '60')),
    ]);
}

/** 纯 PHP SMTP 发信（支持 ssl / tls / none；返回 [ok, error]） */
function email_smtp_send(string $to, string $subject, string $html): array
{
    $host = email_setting('smtp_host');
    $port = (int)email_setting('smtp_port', '465');
    $secure = strtolower(email_setting('smtp_secure', 'ssl'));
    $user = email_setting('smtp_user');
    $pass = email_setting('smtp_pass');
    $from = email_setting('smtp_from') ?: $user;
    $fromName = email_setting('smtp_from_name', 'EchoChat');
    if ($host === '' || $port <= 0 || $from === '') {
        return [false, '邮件服务未配置，请管理员在后台「IM 配置中心 → 邮箱与注册」填写 SMTP'];
    }
    $remote = ($secure === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port;
    $ctx = stream_context_create([
        'ssl' => ['verify_peer' => false, 'verify_peer_name' => false, 'allow_self_signed' => true],
    ]);
    $errno = 0;
    $errstr = '';
    $fp = @stream_socket_client($remote, $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) {
        return [false, '连接邮件服务器失败：' . ($errstr ?: ('errno ' . $errno))];
    }
    stream_set_timeout($fp, 15);
    $read = static function () use ($fp): string {
        $data = '';
        while (($line = fgets($fp, 600)) !== false) {
            $data .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') {
                break;
            }
        }
        return $data;
    };
    $say = static function (string $line) use ($fp, $read): string {
        fwrite($fp, $line . "\r\n");
        return $read();
    };
    $greet = $read();
    if (strpos($greet, '220') !== 0) {
        fclose($fp);
        return [false, 'SMTP 握手失败：' . trim($greet)];
    }
    $ehlo = 'EHLO echochat.local';
    $resp = $say($ehlo);
    if ($secure === 'tls') {
        $resp = $say('STARTTLS');
        if (strpos($resp, '220') !== 0) {
            fclose($fp);
            return [false, 'SMTP STARTTLS 失败'];
        }
        if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
            fclose($fp);
            return [false, 'SMTP TLS 加密失败'];
        }
        $resp = $say($ehlo);
    }
    if ($user !== '') {
        $resp = $say('AUTH LOGIN');
        if (strpos($resp, '334') !== 0) {
            fclose($fp);
            return [false, 'SMTP 不支持账号密码登录'];
        }
        $resp = $say(base64_encode($user));
        if (strpos($resp, '334') !== 0) {
            fclose($fp);
            return [false, 'SMTP 用户名被拒绝'];
        }
        $resp = $say(base64_encode($pass));
        if (strpos($resp, '235') !== 0) {
            fclose($fp);
            return [false, 'SMTP 邮箱密码/授权码错误'];
        }
    }
    $resp = $say('MAIL FROM:<' . $from . '>');
    if (strpos($resp, '250') !== 0) {
        fclose($fp);
        return [false, 'SMTP 发件人被拒绝：' . trim($resp)];
    }
    $resp = $say('RCPT TO:<' . $to . '>');
    if (!preg_match('/^25[01]/', trim($resp))) {
        fclose($fp);
        return [false, 'SMTP 收件人被拒绝：' . trim($resp)];
    }
    $resp = $say('DATA');
    if (strpos($resp, '354') !== 0) {
        fclose($fp);
        return [false, 'SMTP 无法开始发送邮件'];
    }
    $headers = 'From: =?UTF-8?B?' . base64_encode($fromName) . '?= <' . $from . ">\r\n"
        . 'To: <' . $to . ">\r\n"
        . 'Subject: =?UTF-8?B?' . base64_encode($subject) . "?=\r\n"
        . "MIME-Version: 1.0\r\n"
        . "Content-Type: text/html; charset=UTF-8\r\n"
        . "Content-Transfer-Encoding: base64\r\n"
        . 'Date: ' . date('r') . "\r\n"
        . 'Message-ID: <' . bin2hex(random_bytes(8)) . "@echochat.local>\r\n";
    fwrite($fp, $headers . "\r\n" . chunk_split(base64_encode($html)) . "\r\n.\r\n");
    $resp = $read();
    @fwrite($fp, "QUIT\r\n");
    fclose($fp);
    if (strpos($resp, '250') !== 0) {
        return [false, 'SMTP 发送失败：' . trim($resp)];
    }
    return [true, ''];
}

/** POST /email/send-code —— 一键获取邮箱验证码（注册 / 绑定 / 登录） */
function api_email_send_code(): void
{
    if (!email_verify_enabled()) {
        json_fail('管理员暂未开启邮箱验证功能');
    }
    $email = strtolower(trim((string)input('email', '')));
    $purpose = (string)input('purpose', 'register');
    if (!in_array($purpose, ['register', 'bind', 'login', 'reset'], true)) {
        json_fail('验证码用途不正确');
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_fail('邮箱格式不正确');
    }
    $existsStmt = db()->prepare('SELECT id, status FROM users WHERE email = ? LIMIT 1');
    $existsStmt->execute([$email]);
    $exists = $existsStmt->fetch();
    if ($purpose === 'register' && $exists) {
        json_fail('该邮箱已被注册，请直接登录或更换邮箱');
    }
    if ($purpose === 'login' || $purpose === 'reset') {
        if (!$exists || (int)$exists['status'] !== 1) {
            json_fail($purpose === 'reset' ? '该邮箱尚未注册或账号已被封禁' : '该邮箱尚未注册或账号已被封禁');
        }
    }
    if ($purpose === 'bind') {
        $user = require_user();
        if ($exists && (int)$exists['id'] !== (int)$user['id']) {
            json_fail('该邮箱已被其他账号绑定');
        }
        if (strtolower((string)($user['email'] ?? '')) === $email) {
            json_fail('该邮箱已经是你的绑定邮箱');
        }
    }
    $interval = max(30, (int)app_config('email_code_interval', '60'));
    $ttl = max(1, min(60, (int)app_config('email_code_ttl', '10')));
    try {
        $recent = db()->prepare('SELECT created_at FROM email_codes WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1');
        $recent->execute([$email, $purpose]);
        $last = $recent->fetch();
        if ($last) {
            $diff = time() - (strtotime((string)$last['created_at']) ?: 0);
            if ($diff >= 0 && $diff < $interval) {
                json_fail('发送太频繁，请 ' . ($interval - $diff) . ' 秒后再试');
            }
        }
        $code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        db()->prepare('DELETE FROM email_codes WHERE email = ? AND purpose = ? AND used = 0')->execute([$email, $purpose]);
        db()->prepare('INSERT INTO email_codes (email, purpose, code, expires_at, used, attempts, ip, created_at) VALUES (?,?,?,?,0,0,?,NOW())')
            ->execute([$email, $purpose, $code, date('Y-m-d H:i:s', time() + $ttl * 60), (string)($user['id'] ?? 0) . ':' . (string)($_SERVER['REMOTE_ADDR'] ?? '')]);
    } catch (Throwable $e) {
        log_line('email_code save fail: ' . $e->getMessage());
        json_fail('验证码生成失败，请稍后重试');
    }
    $titleMap = ['register' => '注册 EchoChat', 'bind' => '绑定邮箱', 'login' => '登录 EchoChat', 'reset' => '重置登录密码'];
    $title = $titleMap[$purpose] ?? '邮箱验证';
    $subject = 'EchoChat 邮箱验证码';
    $name = trim((string)($user['nickname'] ?? '')) ?: '用户';
    $html = '<div style="font-family:Arial,Microsoft YaHei,sans-serif;background:#f7f7f7;padding:24px">'
        . '<div style="max-width:460px;margin:0 auto;background:#fff;border-radius:10px;padding:26px">'
        . '<h2 style="margin:0 0 14px;color:#111;font-size:19px">EchoChat 邮箱验证码</h2>'
        . '<p style="color:#555;font-size:14px;line-height:22px;margin:0 0 14px">' . htmlspecialchars($name) . '，你正在进行「' . $title . '」，验证码为：</p>'
        . '<div style="font-size:34px;font-weight:700;letter-spacing:8px;color:#07C160;background:#f2fbf5;border-radius:8px;padding:14px 0;text-align:center">' . $code . '</div>'
        . '<p style="color:#999;font-size:12.5px;line-height:20px;margin:16px 0 0">验证码 ' . $ttl . ' 分钟内有效，请勿泄露给他人。如非本人操作请忽略本邮件。</p>'
        . '</div></div>';
    [$ok, $err] = email_smtp_send($email, $subject, $html);
    if (!$ok) {
        try {
            db()->prepare('DELETE FROM email_codes WHERE email = ? AND purpose = ? AND code = ?')->execute([$email, $purpose, $code]);
        } catch (Throwable $e) {
            // 忽略
        }
        json_fail($err);
    }
    json_ok(['email' => $email, 'expires_in' => $ttl * 60, 'interval' => $interval], '验证码已发送，请查收邮箱');
}

/** 校验验证码（默认消费）；返回 [bool, message] */
function email_code_verify(string $email, string $purpose, string $code, bool $consume = true): array
{
    $email = strtolower(trim($email));
    $code = trim($code);
    if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        return [false, '邮箱格式不正确'];
    }
    if ($code === '') {
        return [false, '请输入邮箱验证码'];
    }
    $stmt = db()->prepare('SELECT * FROM email_codes WHERE email = ? AND purpose = ? AND used = 0 ORDER BY id DESC LIMIT 1');
    $stmt->execute([$email, $purpose]);
    $row = $stmt->fetch();
    if (!$row) {
        return [false, '请先获取邮箱验证码'];
    }
    if ((strtotime((string)$row['expires_at']) ?: 0) < time()) {
        return [false, '邮箱验证码已过期，请重新获取'];
    }
    if ((int)$row['attempts'] >= 5) {
        return [false, '验证码错误次数过多，请重新获取'];
    }
    if (!hash_equals((string)$row['code'], $code)) {
        db()->prepare('UPDATE email_codes SET attempts = attempts + 1 WHERE id = ?')->execute([(int)$row['id']]);
        return [false, '邮箱验证码错误'];
    }
    if ($consume) {
        db()->prepare('UPDATE email_codes SET used = 1 WHERE id = ?')->execute([(int)$row['id']]);
    }
    return [true, ''];
}

/** POST /email/bind —— 登录用户绑定/更换邮箱 */
function api_email_bind(): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    if (!email_verify_enabled()) {
        json_fail('管理员暂未开启邮箱验证功能');
    }
    $email = strtolower(trim((string)input('email', '')));
    $code = (string)input('code', '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_fail('邮箱格式不正确');
    }
    $dup = db()->prepare('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1');
    $dup->execute([$email, $uid]);
    if ($dup->fetch()) {
        json_fail('该邮箱已被其他账号绑定');
    }
    [$ok, $msg] = email_code_verify($email, 'bind', $code);
    if (!$ok) {
        json_fail($msg);
    }
    db()->prepare('UPDATE users SET email = ? WHERE id = ?')->execute([$email, $uid]);
    $fresh = db()->prepare('SELECT * FROM users WHERE id = ?');
    $fresh->execute([$uid]);
    json_ok(['user' => user_self($fresh->fetch())], $user['email'] ? '邮箱已更换' : '邮箱绑定成功');
}

/** POST /auth/email-login —— 邮箱验证码登录（仅邮箱验证模式可用） */
function api_email_login(): void
{
    if (!email_verify_enabled()) {
        json_fail('管理员暂未开启邮箱验证功能');
    }
    $email = strtolower(trim((string)input('email', '')));
    $code = (string)input('code', '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_fail('邮箱格式不正确');
    }
    [$ok, $msg] = email_code_verify($email, 'login', $code);
    if (!$ok) {
        json_fail($msg);
    }
    $stmt = db()->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();
    if (!$user) {
        json_fail('该邮箱尚未注册');
    }
    if ((int)$user['status'] !== 1) {
        json_fail('该账号已被封禁', 403, 403);
    }
    $uid = (int)$user['id'];
    if (function_exists('vip_mark_login')) vip_mark_login($uid);
    if (function_exists('vip_sync_level')) vip_sync_level($uid);
    try {
        if (function_exists('level_trigger_daily')) level_trigger_daily($uid, 'login', 5, '每日登录');
    } catch (Throwable $e) {
        // 忽略等级异常
    }
    $fresh = db()->prepare('SELECT * FROM users WHERE id = ?');
    $fresh->execute([$uid]);
    json_ok([
        'token' => issue_token($uid),
        'user' => user_self($fresh->fetch()),
    ], '欢迎回来');
}


/** POST /auth/reset-password —— 忘记密码：邮箱验证码重置登录密码 */
function api_password_reset(): void
{
    if (!email_verify_enabled()) {
        json_fail('管理员暂未开启邮箱验证功能');
    }
    $email = strtolower(trim((string)input('email', '')));
    $code = (string)input('code', '');
    $password = (string)input('new_password', '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_fail('请输入正确的邮箱地址');
    }
    if (strlen($password) < 6) {
        json_fail('新密码至少 6 位');
    }
    if (strlen($password) > 64) {
        json_fail('新密码太长');
    }
    [$ok, $msg] = email_code_verify($email, 'reset', $code);
    if (!$ok) {
        json_fail($msg);
    }
    $stmt = db()->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();
    if (!$user) {
        json_fail('该邮箱尚未注册或账号已被封禁');
    }
    if ((int)$user['status'] !== 1) {
        json_fail('该账号已被封禁，无法重置密码', 403, 403);
    }
    $uid = (int)$user['id'];
    db()->prepare('UPDATE users SET password = ? WHERE id = ?')->execute([password_hash($password, PASSWORD_DEFAULT), $uid]);
    // 重置密码后让该账号所有旧登录态失效，需要用新密码重新登录
    try {
        db()->prepare('DELETE FROM tokens WHERE user_id = ?')->execute([$uid]);
    } catch (Throwable $e) {
        // 忽略 token 清理失败
    }
    json_ok(null, '密码已重置，请使用新密码登录');
}
