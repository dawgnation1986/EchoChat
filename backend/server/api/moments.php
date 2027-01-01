<?php
/**
 * 朋友圈：动态列表 / 发布 / 点赞 / 评论 / 删除
 * 表：moments、moment_likes、moment_comments（见 database/upgrade_20270101_moments.sql）
 */

function moment_comment_public(array $r): array
{
    return [
        'id' => (int)$r['id'],
        'moment_id' => (int)$r['moment_id'],
        'user_id' => (int)$r['user_id'],
        'content' => (string)$r['content'],
        'created_at' => (string)$r['created_at'],
        'user' => [
            'id' => (int)$r['user_id'],
            'nickname' => (string)($r['nickname'] ?? ''),
            'username' => (string)($r['username'] ?? ''),
            'avatar' => upload_url((string)($r['avatar'] ?? '')),
        ],
    ];
}

function moment_feed_row(array $r, int $viewerId, int $likes, bool $liked, array $comments): array
{
    return [
        'id' => (int)$r['id'],
        'user_id' => (int)$r['user_id'],
        'content' => (string)($r['content'] ?? ''),
        'images' => content_images_public($r['images'] ?? null),
        'video' => !empty($r['video']) ? upload_url((string)$r['video']) : '',
        'location' => (string)($r['location'] ?? ''),
        'created_at' => (string)($r['created_at'] ?? ''),
        'is_mine' => $viewerId > 0 && (int)$r['user_id'] === $viewerId,
        'likes_count' => $likes,
        'liked' => $liked,
        'comments' => $comments,
        'user' => [
            'id' => (int)$r['user_id'],
            'nickname' => (string)($r['nickname'] ?? ''),
            'username' => (string)($r['username'] ?? ''),
            'avatar' => upload_url((string)($r['avatar'] ?? '')),
        ],
    ];
}

/** GET /moments —— 朋友圈动态流（最新 100 条） */
function api_moments_feed(): void
{
    $viewer = current_user();
    $viewerId = $viewer ? (int)$viewer['id'] : 0;
    $filterUid = int_input('user_id', 0);
    if ($filterUid > 0) {
        $stmt = db()->prepare(
            'SELECT m.*, u.nickname, u.username, u.avatar
             FROM moments m LEFT JOIN users u ON u.id = m.user_id
             WHERE m.user_id = ? ORDER BY m.id DESC LIMIT 100'
        );
        $stmt->execute([$filterUid]);
        $rows = $stmt->fetchAll();
    } else {
        $rows = db()->query(
            'SELECT m.*, u.nickname, u.username, u.avatar
             FROM moments m LEFT JOIN users u ON u.id = m.user_id
             ORDER BY m.id DESC LIMIT 100'
        )->fetchAll();
    }
    $ids = array_map(static fn($r) => (int)$r['id'], $rows);
    $likeMap = [];
    $likedSet = [];
    $commentMap = [];
    if ($ids) {
        $in = implode(',', array_fill(0, count($ids), '?'));
        $stmt = db()->prepare('SELECT moment_id, COUNT(*) AS c FROM moment_likes WHERE moment_id IN (' . $in . ') GROUP BY moment_id');
        $stmt->execute($ids);
        foreach ($stmt->fetchAll() as $row) {
            $likeMap[(int)$row['moment_id']] = (int)$row['c'];
        }
        if ($viewerId > 0) {
            $stmt = db()->prepare('SELECT moment_id FROM moment_likes WHERE user_id = ? AND moment_id IN (' . $in . ')');
            $stmt->execute(array_merge([$viewerId], $ids));
            foreach ($stmt->fetchAll() as $row) {
                $likedSet[(int)$row['moment_id']] = true;
            }
        }
        $stmt = db()->prepare(
            'SELECT c.*, u.nickname, u.username, u.avatar
             FROM moment_comments c LEFT JOIN users u ON u.id = c.user_id
             WHERE c.moment_id IN (' . $in . ') ORDER BY c.id ASC'
        );
        $stmt->execute($ids);
        foreach ($stmt->fetchAll() as $row) {
            $commentMap[(int)$row['moment_id']][] = moment_comment_public($row);
        }
    }
    $list = [];
    foreach ($rows as $r) {
        $mid = (int)$r['id'];
        $list[] = moment_feed_row($r, $viewerId, $likeMap[$mid] ?? 0, isset($likedSet[$mid]), $commentMap[$mid] ?? []);
    }
    json_ok(['list' => $list]);
}

/** POST /moments —— 发布朋友圈 */
function api_moment_create(): void
{
    $user = require_user();
    $content = trim((string)input('content', ''));
    $images = content_images_normalize(input('images', []), 9);
    $video = trim((string)input('video', ''));
    if ($video !== '' && !preg_match('#^(forum/[A-Za-z0-9_\-./]+|https?://\S+)$#i', $video)) {
        $video = '';
    }
    $location = mb_substr(trim((string)input('location', '')), 0, 60);
    if ($content === '' && !$images && $video === '') {
        json_fail('写点什么或者选一张图片/视频吧');
    }
    if (mb_strlen($content) > 1000) {
        $content = mb_substr($content, 0, 1000);
    }
    $stmt = db()->prepare('INSERT INTO moments (user_id, content, images, video, location, created_at) VALUES (?, ?, ?, ?, ?, NOW())');
    $stmt->execute([(int)$user['id'], $content, content_images_store($images), $video, $location]);
    json_ok(['id' => (int)db()->lastInsertId()], '已发布');
}

/** POST /moments/{id}/like —— 点赞 / 取消点赞 */
function api_moment_like(int $id): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $stmt = db()->prepare('SELECT id FROM moments WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    if (!$stmt->fetch()) {
        json_fail('动态不存在或已删除', 404, 404);
    }
    $exists = db()->prepare('SELECT id FROM moment_likes WHERE moment_id = ? AND user_id = ? LIMIT 1');
    $exists->execute([$id, $uid]);
    $row = $exists->fetch();
    if ($row) {
        db()->prepare('DELETE FROM moment_likes WHERE id = ?')->execute([(int)$row['id']]);
        $liked = false;
    } else {
        db()->prepare('INSERT INTO moment_likes (moment_id, user_id, created_at) VALUES (?, ?, NOW())')->execute([$id, $uid]);
        $liked = true;
    }
    $count = db()->prepare('SELECT COUNT(*) AS c FROM moment_likes WHERE moment_id = ?');
    $count->execute([$id]);
    json_ok(['liked' => $liked, 'likes_count' => (int)($count->fetch()['c'] ?? 0)]);
}

/** POST /moments/{id}/comment —— 评论 */
function api_moment_comment(int $id): void
{
    $user = require_user();
    $content = mb_substr(trim((string)input('content', '')), 0, 300);
    if ($content === '') {
        json_fail('评论内容不能为空');
    }
    $stmt = db()->prepare('SELECT id FROM moments WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    if (!$stmt->fetch()) {
        json_fail('动态不存在或已删除', 404, 404);
    }
    db()->prepare('INSERT INTO moment_comments (moment_id, user_id, content, created_at) VALUES (?, ?, ?, NOW())')
        ->execute([$id, (int)$user['id'], $content]);
    $cid = (int)db()->lastInsertId();
    $row = db()->prepare(
        'SELECT c.*, u.nickname, u.username, u.avatar FROM moment_comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.id = ?'
    );
    $row->execute([$cid]);
    json_ok(['comment' => moment_comment_public($row->fetch())], '评论成功');
}

/** DELETE /moments/{id} —— 删除动态（本人或管理员） */
function api_moment_delete(int $id): void
{
    $user = require_user();
    $stmt = db()->prepare('SELECT * FROM moments WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) {
        json_fail('动态不存在或已删除', 404, 404);
    }
    $role = user_effective_role($user);
    if ((int)$row['user_id'] !== (int)$user['id'] && !in_array($role, ['admin', 'super'], true)) {
        json_fail('只能删除自己的动态', 403, 403);
    }
    db()->prepare('DELETE FROM moment_likes WHERE moment_id = ?')->execute([$id]);
    db()->prepare('DELETE FROM moment_comments WHERE moment_id = ?')->execute([$id]);
    db()->prepare('DELETE FROM moments WHERE id = ?')->execute([$id]);
    json_ok(null, '已删除');
}


/** GET /moments/cover —— 我的朋友圈封面 */
function api_moment_cover_get(): void
{
    $target = int_input('user_id', 0);
    if ($target <= 0) {
        $user = current_user();
        if (!$user) {
            json_ok(['cover' => '']);
        }
        $target = (int)$user['id'];
    }
    $stmt = db()->prepare('SELECT moment_cover FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$target]);
    $cover = (string)($stmt->fetch()['moment_cover'] ?? '');
    json_ok(['cover' => $cover !== '' ? upload_url($cover) : '']);
}

/** POST /moments/cover —— 设置我的朋友圈封面 */
function api_moment_cover_set(): void
{
    $user = require_user();
    $cover = trim((string)input('cover', ''));
    if ($cover !== '' && !preg_match('#^(forum/[A-Za-z0-9_\-./]+|https?://\S+)$#i', $cover)) {
        $cover = '';
    }
    if ($cover === '') {
        json_fail('请先选择封面图片');
    }
    db()->prepare('UPDATE users SET moment_cover = ? WHERE id = ?')->execute([$cover, (int)$user['id']]);
    json_ok(['cover' => upload_url($cover)], '封面已更新');
}

/** POST /upload/video —— 朋友圈视频上传（mp4/mov/webm，最大 60MB） */
function api_moment_upload_video(): void
{
    require_user();
    $file = $_FILES['video'] ?? $_FILES['file'] ?? $_FILES['image'] ?? null;
    if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        json_fail('请选择要上传的视频');
    }
    if ((int)($file['size'] ?? 0) > 60 * 1024 * 1024) {
        json_fail('视频不能超过 60MB');
    }
    $path = save_upload($file, 'forum', ['mp4', 'mov', 'webm', 'm4v'], 60 * 1024 * 1024);
    json_ok(['path' => $path, 'url' => upload_url($path)], '上传成功');
}
