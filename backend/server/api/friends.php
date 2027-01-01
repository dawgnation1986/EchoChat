<?php
/**
 * 好友申请：搜索添加朋友 → 发送验证消息 → 对方接受/拒绝
 * 接受后双方互相关注（写入 follows 双向），通讯录里互现
 */

function friend_request_public(array $r, int $viewerId): array
{
    $otherId = (int)$r['from_id'] === $viewerId ? (int)$r['to_id'] : (int)$r['from_id'];
    $stmt = db()->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$otherId]);
    $other = $stmt->fetch() ?: null;
    return [
        'id' => (int)$r['id'],
        'from_id' => (int)$r['from_id'],
        'to_id' => (int)$r['to_id'],
        'message' => (string)($r['message'] ?? ''),
        'status' => (int)$r['status'],
        'direction' => (int)$r['from_id'] === $viewerId ? 'out' : 'in',
        'created_at' => (string)($r['created_at'] ?? ''),
        'user' => $other ? [
            'id' => (int)$other['id'],
            'nickname' => (string)($other['nickname'] ?? ''),
            'username' => (string)($other['username'] ?? ''),
            'avatar' => upload_url((string)($other['avatar'] ?? '')),
            'bio' => (string)($other['bio'] ?? ''),
        ] : null,
    ];
}

/** GET /friends/requests —— 我收到/发出的好友申请（最新 100 条） */
function api_friend_requests(): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $stmt = db()->prepare('SELECT * FROM friend_requests WHERE from_id = ? OR to_id = ? ORDER BY id DESC LIMIT 100');
    $stmt->execute([$uid, $uid]);
    $list = [];
    foreach ($stmt->fetchAll() as $row) {
        $list[] = friend_request_public($row, $uid);
    }
    json_ok(['list' => $list]);
}

/** 确保互相关注（写入 follows 双向，已存在则跳过） */
function friend_ensure_follow(int $a, int $b): void
{
    foreach ([[$a, $b], [$b, $a]] as [$from, $to]) {
        $stmt = db()->prepare('SELECT id FROM follows WHERE user_id = ? AND target_id = ? LIMIT 1');
        $stmt->execute([$from, $to]);
        if (!$stmt->fetch()) {
            db()->prepare('INSERT INTO follows (user_id, target_id, created_at) VALUES (?, ?, NOW())')->execute([$from, $to]);
        }
    }
}

/** POST /friends/requests —— 发送好友申请 */
function api_friend_request_send(): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $to = int_input('to_id');
    $message = mb_substr(trim((string)input('message', '')), 0, 120);
    if ($to <= 0) {
        json_fail('请选择要添加的用户');
    }
    if ($to === $uid) {
        json_fail('不能添加自己为好友');
    }
    $stmt = db()->prepare('SELECT id, status FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$to]);
    if (!$stmt->fetch()) {
        json_fail('用户不存在', 404, 404);
    }
    if ($message === '') {
        $message = '我是' . ((string)($user['nickname'] ?? '') ?: (string)$user['username']);
    }
    // 对方已经向我发过待处理申请 → 直接通过，互为好友
    $rev = db()->prepare('SELECT * FROM friend_requests WHERE from_id = ? AND to_id = ? AND status = 0 ORDER BY id DESC LIMIT 1');
    $rev->execute([$to, $uid]);
    if ($row = $rev->fetch()) {
        db()->prepare('UPDATE friend_requests SET status = 1, updated_at = NOW() WHERE id = ?')->execute([(int)$row['id']]);
        friend_ensure_follow($uid, $to);
        json_ok(['id' => (int)$row['id'], 'status' => 1], '已通过对方的好友申请，你们已是好友');
    }
    // 我已发过待处理申请 → 更新验证消息
    $mine = db()->prepare('SELECT id FROM friend_requests WHERE from_id = ? AND to_id = ? AND status = 0 ORDER BY id DESC LIMIT 1');
    $mine->execute([$uid, $to]);
    if ($row = $mine->fetch()) {
        db()->prepare('UPDATE friend_requests SET message = ?, updated_at = NOW() WHERE id = ?')->execute([$message, (int)$row['id']]);
        json_ok(['id' => (int)$row['id'], 'status' => 0], '好友申请已重新发送');
    }
    // 之前被拒绝过允许重新申请：直接插新记录
    db()->prepare('INSERT INTO friend_requests (from_id, to_id, message, status, created_at, updated_at) VALUES (?, ?, ?, 0, NOW(), NOW())')
        ->execute([$uid, $to, $message]);
    json_ok(['id' => (int)db()->lastInsertId(), 'status' => 0], '好友申请已发送，等待对方确认');
}

/** POST /friends/requests/{id}/accept —— 接受好友申请 */
function api_friend_request_accept(int $id): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $stmt = db()->prepare('SELECT * FROM friend_requests WHERE id = ? AND to_id = ? LIMIT 1');
    $stmt->execute([$id, $uid]);
    $row = $stmt->fetch();
    if (!$row) {
        json_fail('好友申请不存在', 404, 404);
    }
    if ((int)$row['status'] === 1) {
        friend_ensure_follow((int)$row['from_id'], (int)$row['to_id']);
        json_ok(['id' => $id, 'status' => 1], '你们已经是好友了');
    }
    if ((int)$row['status'] === 2) {
        json_fail('该申请已被拒绝，无法接受');
    }
    db()->prepare('UPDATE friend_requests SET status = 1, updated_at = NOW() WHERE id = ?')->execute([$id]);
    friend_ensure_follow((int)$row['from_id'], (int)$row['to_id']);
    json_ok(['id' => $id, 'status' => 1], '已添加为好友');
}

/** POST /friends/requests/{id}/decline —— 拒绝好友申请 */
function api_friend_request_decline(int $id): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $stmt = db()->prepare('SELECT * FROM friend_requests WHERE id = ? AND to_id = ? LIMIT 1');
    $stmt->execute([$id, $uid]);
    $row = $stmt->fetch();
    if (!$row) {
        json_fail('好友申请不存在', 404, 404);
    }
    db()->prepare('UPDATE friend_requests SET status = 2, updated_at = NOW() WHERE id = ?')->execute([$id]);
    json_ok(['id' => $id, 'status' => 2], '已拒绝');
}


/** GET /friends/list —— 我的联系人（仅已接受的好友申请，单向关注不算好友） */
function api_friend_list(): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $ids = [];
    $stmt = db()->prepare('SELECT from_id, to_id FROM friend_requests WHERE status = 1 AND (from_id = ? OR to_id = ?) ORDER BY id DESC');
    $stmt->execute([$uid, $uid]);
    foreach ($stmt->fetchAll() as $row) {
        $other = (int)$row['from_id'] === $uid ? (int)$row['to_id'] : (int)$row['from_id'];
        if ($other > 0 && $other !== $uid) $ids[$other] = true;
    }
    $list = [];
    if ($ids) {
        $idArr = array_keys($ids);
        $in = implode(',', array_fill(0, count($idArr), '?'));
        $u = db()->prepare('SELECT * FROM users WHERE id IN (' . $in . ') AND status = 1');
        $u->execute($idArr);
        foreach ($u->fetchAll() as $row) $list[] = user_brief($row);
        usort($list, static fn($a, $b) => strcmp((string)($a['nickname'] ?? ''), (string)($b['nickname'] ?? '')));
    }
    json_ok(['list' => $list]);
}
