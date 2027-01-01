<?php
/**
 * 我的收藏：消息 / 图片 / 文件 / 二维码等
 * 容量上限由后台配置：favorite_max_count（条数）、favorite_max_mb（总占用 MB）
 */

function favorite_public(array $r): array
{
    return [
        'id' => (int)$r['id'],
        'type' => (string)($r['type'] ?? 'text'),
        'title' => (string)($r['title'] ?? ''),
        'content' => (string)($r['content'] ?? ''),
        'size_bytes' => (int)($r['size_bytes'] ?? 0),
        'created_at' => (string)($r['created_at'] ?? ''),
    ];
}

function favorite_limits(): array
{
    $maxCount = max(1, min(5000, (int)app_config('favorite_max_count', '200')));
    $maxMb = max(1, min(2048, (int)app_config('favorite_max_mb', '20')));
    return [$maxCount, $maxMb];
}

/** GET /favorites —— 我的收藏列表 + 容量使用情况 */
function api_favorites_list(): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    [$maxCount, $maxMb] = favorite_limits();
    $stmt = db()->prepare('SELECT * FROM user_favorites WHERE user_id = ? ORDER BY id DESC LIMIT 500');
    $stmt->execute([$uid]);
    $list = array_map('favorite_public', $stmt->fetchAll());
    $agg = db()->prepare('SELECT COUNT(*) AS c, COALESCE(SUM(size_bytes), 0) AS s FROM user_favorites WHERE user_id = ?');
    $agg->execute([$uid]);
    $row = $agg->fetch();
    json_ok([
        'list' => $list,
        'count' => (int)($row['c'] ?? 0),
        'used_bytes' => (int)($row['s'] ?? 0),
        'max_count' => $maxCount,
        'max_mb' => $maxMb,
        'max_bytes' => $maxMb * 1024 * 1024,
    ]);
}

/** POST /favorites —— 添加收藏（超出后台配置的数量或容量上限会拒绝） */
function api_favorite_add(): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $type = (string)input('type', 'text');
    if (!in_array($type, ['text', 'image', 'file', 'qr', 'voice', 'link'], true)) {
        $type = 'text';
    }
    $title = mb_substr(trim((string)input('title', '')), 0, 120);
    $content = (string)input('content', '');
    if (strlen($content) > 20000) {
        json_fail('收藏内容过长');
    }
    $size = abs(int_input('size_bytes', 0));
    if ($size <= 0) {
        $size = strlen($content);
    }
    if (trim($content) === '') {
        json_fail('收藏内容不能为空');
    }
    [$maxCount, $maxMb] = favorite_limits();
    $maxBytes = $maxMb * 1024 * 1024;
    $agg = db()->prepare('SELECT COUNT(*) AS c, COALESCE(SUM(size_bytes), 0) AS s FROM user_favorites WHERE user_id = ?');
    $agg->execute([$uid]);
    $row = $agg->fetch();
    $count = (int)($row['c'] ?? 0);
    $used = (int)($row['s'] ?? 0);
    if ($count >= $maxCount) {
        json_fail('收藏数量已达上限（' . $maxCount . ' 条），请先清理不需要的收藏');
    }
    if ($used + $size > $maxBytes) {
        json_fail('收藏空间已满（上限 ' . $maxMb . ' MB），请先清理不需要的收藏');
    }
    if ($title === '') {
        $title = $type === 'file' ? '文件' : ($type === 'image' ? '图片' : ($type === 'qr' ? '二维码' : '收藏'));
    }
    db()->prepare('INSERT INTO user_favorites (user_id, type, title, content, size_bytes, created_at) VALUES (?,?,?,?,?,NOW())')
        ->execute([$uid, $type, $title, $content, $size]);
    json_ok([
        'id' => (int)db()->lastInsertId(),
        'count' => $count + 1,
        'used_bytes' => $used + $size,
        'max_count' => $maxCount,
        'max_mb' => $maxMb,
    ], '已收藏');
}

/** DELETE /favorites/{id} —— 删除一条收藏 */
function api_favorite_delete(int $id): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $stmt = db()->prepare('SELECT id FROM user_favorites WHERE id = ? AND user_id = ? LIMIT 1');
    $stmt->execute([$id, $uid]);
    if (!$stmt->fetch()) {
        json_fail('收藏不存在', 404, 404);
    }
    db()->prepare('DELETE FROM user_favorites WHERE id = ?')->execute([$id]);
    json_ok(null, '已删除收藏');
}
