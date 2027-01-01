<?php
/**
 * 文件传输助手：给当前登录用户自己的消息中转（文字 / 图片 / 语音），仅本人可见
 */

function file_helper_public(array $r): array
{
    return [
        'id' => (int)$r['id'],
        'user_id' => (int)$r['user_id'],
        'content' => (string)($r['content'] ?? ''),
        'images' => content_images_public($r['images'] ?? null),
        'voice' => content_voice_public($r['voice'] ?? null),
        'type' => (string)($r['type'] ?? 'text'),
        'file' => !empty($r['file_path']) ? [
            'name' => (string)($r['file_name'] ?? '文件'),
            'size' => (int)($r['file_size'] ?? 0),
            'path' => (string)$r['file_path'],
            'url' => upload_url((string)$r['file_path']),
        ] : null,
        'created_at' => (string)($r['created_at'] ?? ''),
    ];
}

/** GET /file-helper —— 最近 100 条，按时间正序 */
function api_file_helper_list(): void
{
    $user = require_user();
    $stmt = db()->prepare('SELECT * FROM file_helper_messages WHERE user_id = ? ORDER BY id DESC LIMIT 100');
    $stmt->execute([(int)$user['id']]);
    $rows = array_reverse($stmt->fetchAll());
    json_ok(['list' => array_map('file_helper_public', $rows)]);
}

/** POST /file-helper —— 发送一条到文件传输助手 */
function api_file_helper_send(): void
{
    $user = require_user();
    $content = trim((string)input('content', ''));
    $images = content_images_normalize(input('images', []), 9);
    $voice = content_voice_normalize(input('voice'));
    $filePath = trim((string)input('file_path', ''));
    $fileName = mb_substr(trim((string)input('file_name', '')), 0, 160);
    $fileSize = max(0, (int)input('file_size', 0));
    if ($filePath !== '' && !preg_match('#^(forum/[A-Za-z0-9_\-./]+|https?://\S+)$#i', $filePath)) {
        $filePath = '';
    }
    if ($filePath === '') $fileSize = 0;
    if (mb_strlen($content) > 2000) {
        $content = mb_substr($content, 0, 2000);
    }
    if ($content === '' && !$images && !$voice && $filePath === '') {
        json_fail('内容不能为空');
    }
    $type = $filePath !== '' ? 'file' : ($voice ? 'voice' : ($images ? 'image' : 'text'));
    if ($content !== '' && $images) $type = 'mixed';
    $stmt = db()->prepare('INSERT INTO file_helper_messages (user_id, content, images, voice, type, file_name, file_size, file_path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())');
    $stmt->execute([(int)$user['id'], $content, content_images_store($images), content_voice_store($voice), $type, $filePath !== '' ? $fileName : '', $fileSize, $filePath]);
    $id = (int)db()->lastInsertId();
    $row = db()->prepare('SELECT * FROM file_helper_messages WHERE id = ?');
    $row->execute([$id]);
    json_ok(['message' => file_helper_public($row->fetch())], '已发送');
}

/** DELETE /file-helper —— 清空我的文件传输助手记录 */
function api_file_helper_clear(): void
{
    $user = require_user();
    db()->prepare('DELETE FROM file_helper_messages WHERE user_id = ?')->execute([(int)$user['id']]);
    json_ok(null, '已清空');
}


/** POST /upload/file —— 文件传输助手 / 聊天文件上传（pdf/doc/zip/压缩包等，最大 30MB） */
function api_upload_chat_file(): void
{
    require_user();
    $file = $_FILES['file'] ?? $_FILES['image'] ?? null;
    if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        json_fail('请选择要上传的文件');
    }
    if ((int)($file['size'] ?? 0) > 30 * 1024 * 1024) {
        json_fail('文件不能超过 30MB');
    }
    $allow = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'zip', 'rar', '7z', 'txt', 'md', 'csv', 'apk', 'mp3', 'mp4', 'm4a'];
    $path = save_upload($file, 'forum', $allow, 30 * 1024 * 1024);
    $name = mb_substr(trim((string)($file['name'] ?? 'file')), 0, 160);
    json_ok(['path' => $path, 'url' => upload_url($path), 'name' => $name, 'size' => (int)($file['size'] ?? 0)], '上传成功');
}

/** DELETE /file-helper/messages/{id} —— 删除/撤回文件传输助手里的一条消息 */
function api_file_helper_delete(int $id): void
{
    $user = require_user();
    $uid = (int)$user['id'];
    $stmt = db()->prepare('SELECT id FROM file_helper_messages WHERE id = ? AND user_id = ? LIMIT 1');
    $stmt->execute([$id, $uid]);
    if (!$stmt->fetch()) {
        json_fail('消息不存在', 404, 404);
    }
    db()->prepare('DELETE FROM file_helper_messages WHERE id = ? AND user_id = ?')->execute([$id, $uid]);
    json_ok(['id' => $id], '已删除');
}
