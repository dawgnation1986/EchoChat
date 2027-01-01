<?php
/**
 * 我的二维码名片：把客户端生成的二维码 PNG 合成微信同款名片图
 * （白底卡片 + 头像 + 昵称 + 签名 + 居中二维码 + 底部提示文字），
 * 返回可访问 URL，用于保存图片 / 作为图片消息发给好友 / 文件传输助手。
 */

function qr_card_font(): string
{
    $base = dirname(__DIR__, 2);
    $candidates = [
        $base . '/storage/fonts/NotoSansSC-Regular.otf',
        $base . '/storage/fonts/NotoSansSC-Regular.ttf',
        $base . '/server/assets/fonts/NotoSansSC-Regular.otf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    ];
    foreach ($candidates as $f) {
        if (is_file($f)) {
            return $f;
        }
    }
    return '';
}

function qr_card_text_width(string $font, int $size, string $text): int
{
    $box = @imagettfbbox($size, 0, $font, $text);
    if (!$box) {
        return 0;
    }
    return (int)(max($box[2], $box[4]) - min($box[0], $box[6]));
}

/** 按最大宽度截断文本（超出加省略号） */
function qr_card_fit_text(string $font, int $size, string $text, int $maxWidth): string
{
    $text = trim($text);
    if ($text === '' || $font === '') {
        return $text;
    }
    if (qr_card_text_width($font, $size, $text) <= $maxWidth) {
        return $text;
    }
    $len = mb_strlen($text);
    while ($len > 1) {
        $len -= 1;
        $try = mb_substr($text, 0, $len) . '…';
        if (qr_card_text_width($font, $size, $try) <= $maxWidth) {
            return $try;
        }
    }
    return mb_substr($text, 0, 1);
}

function qr_card_draw_text_center($im, string $font, int $size, int $baselineY, int $color, string $text, int $canvasW): void
{
    if ($font === '' || $text === '') {
        return;
    }
    $w = qr_card_text_width($font, $size, $text);
    imagettftext($im, $size, 0, (int)(($canvasW - $w) / 2), $baselineY, $color, $font, $text);
}

/** 把用户头像解析成服务器本地文件路径 */
function qr_card_avatar_path(array $user): string
{
    $avatar = trim((string)($user['avatar'] ?? ''));
    if ($avatar === '') {
        return '';
    }
    $path = preg_match('#^https?://#i', $avatar) ? (string)(parse_url($avatar, PHP_URL_PATH) ?: '') : $avatar;
    $path = explode('?', $path)[0];
    $path = ltrim($path, '/');
    if (stripos($path, 'uploads/') === 0) {
        $path = substr($path, 8);
    }
    if ($path === '' || strpos($path, '..') !== false) {
        return '';
    }
    $file = dirname(__DIR__, 2) . '/storage/uploads/' . $path;
    return is_file($file) ? $file : '';
}

/** 圆形头像（失败时画灰底 + 昵称首字），背景为白色 */
function qr_card_draw_avatar($im, string $file, string $name, int $x, int $y, int $size): void
{
    $white = imagecolorallocate($im, 255, 255, 255);
    $grayBg = imagecolorallocate($im, 226, 228, 232);
    $ok = false;
    if ($file !== '') {
        $data = @file_get_contents($file);
        $src = $data !== false ? @imagecreatefromstring($data) : false;
        if ($src) {
            $sw = imagesx($src);
            $sh = imagesy($src);
            $side = min($sw, $sh);
            $sx = (int)(($sw - $side) / 2);
            $sy = (int)(($sh - $side) / 2);
            imagecopyresampled($im, $src, $x, $y, $sx, $sy, $size, $size, $side, $side);
            imagedestroy($src);
            $ok = true;
        }
    }
    $r = $size / 2.0;
    for ($py = 0; $py < $size; $py += 1) {
        for ($px = 0; $px < $size; $px += 1) {
            $dx = $px + 0.5 - $r;
            $dy = $py + 0.5 - $r;
            $d = sqrt($dx * $dx + $dy * $dy);
            if ($d > $r) {
                imagesetpixel($im, $x + $px, $y + $py, $white);
            } elseif (!$ok) {
                imagesetpixel($im, $x + $px, $y + $py, $grayBg);
            }
        }
    }
    if (!$ok) {
        $font = qr_card_font();
        $ch = mb_substr(trim($name), 0, 1);
        if ($font !== '' && $ch !== '') {
            $fs = (int)($size * 0.46);
            $w = qr_card_text_width($font, $fs, $ch);
            $box = imagettfbbox($fs, 0, $font, $ch);
            $h = $box ? abs((int)$box[1] - (int)$box[7]) : $fs;
            imagettftext($im, $fs, 0, (int)($x + ($size - $w) / 2), (int)($y + ($size + $h) / 2), $white, $font, $ch);
        }
    }
}

/** POST /user/qr-card —— 生成微信同款二维码名片图 */
function api_user_qr_card(): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $raw = (string)input('qr_png', '');
    $raw = preg_replace('#^data:image/[a-z0-9.+-]+;base64,#i', '', trim($raw));
    if ($raw === '' || strlen($raw) > 4 * 1024 * 1024) {
        json_fail('二维码图片无效');
    }
    $bin = base64_decode($raw, true);
    if ($bin === false || $bin === '') {
        json_fail('二维码图片无效');
    }
    $qr = @imagecreatefromstring($bin);
    if (!$qr) {
        json_fail('二维码图片解析失败');
    }
    $note = trim((string)input('note', ''));
    if ($note === '') {
        $note = '扫二维码，添加我为朋友。';
    }
    if (mb_strlen($note) > 30) {
        $note = mb_substr($note, 0, 30);
    }
    $name = trim((string)($user['nickname'] ?? '')) ?: (string)($user['username'] ?? '');
    $bio = trim((string)($user['bio'] ?? ''));
    $avatarFile = qr_card_avatar_path($user);
    $hash = md5($raw . '|' . $note . '|' . $name . '|' . $bio . '|' . ($avatarFile !== '' ? (string)@filemtime($avatarFile) : ''));
    $dir = dirname(__DIR__, 2) . '/storage/uploads/qr';
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    $short = substr($hash, 0, 12);
    $rel = 'qr/card_' . $uid . '_' . $short . '.png';
    $file = $dir . '/card_' . $uid . '_' . $short . '.png';

    if (!is_file($file)) {
        $W = 750;
        $H = 934;
        $im = imagecreatetruecolor($W, $H);
        $white = imagecolorallocate($im, 255, 255, 255);
        imagefilledrectangle($im, 0, 0, $W, $H, $white);
        $ink = imagecolorallocate($im, 26, 26, 26);
        $sub = imagecolorallocate($im, 153, 153, 153);
        $lightGray = imagecolorallocate($im, 170, 170, 170);
        $font = qr_card_font();

        // 顶部：头像 + 昵称 + 签名
        qr_card_draw_avatar($im, $avatarFile, $name, 96, 44, 84);
        if ($font !== '') {
            $nameFit = qr_card_fit_text($font, 36, $name, $W - 200 - 64);
            imagettftext($im, 36, 0, 200, 84, $ink, $font, $nameFit);
            if ($bio !== '') {
                $bioFit = qr_card_fit_text($font, 24, $bio, $W - 200 - 64);
                imagettftext($im, 24, 0, 200, 126, $sub, $font, $bioFit);
            }
        }

        // 居中二维码（372×372）
        $qrw = imagesx($qr);
        $qrh = imagesy($qr);
        imagecopyresampled($im, $qr, 189, 300, 0, 0, 372, 372, $qrw, $qrh);
        imagedestroy($qr);

        // 底部提示
        if ($font !== '') {
            $noteFit = qr_card_fit_text($font, 26, $note, $W - 120);
            qr_card_draw_text_center($im, $font, 26, 850, $lightGray, $noteFit, $W);
        }

        imagepng($im, $file, 6);
        imagedestroy($im);
        @chmod($file, 0644);
    } else {
        imagedestroy($qr);
    }

    // 只保留该用户最新一张名片图，避免占用空间
    foreach ((array)glob($dir . '/card_' . $uid . '_*.png') as $old) {
        if ($old !== $file) {
            @unlink($old);
        }
    }

    json_ok(['path' => $rel, 'url' => upload_url($rel)], '已生成');
}
