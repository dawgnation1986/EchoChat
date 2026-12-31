#!/usr/bin/env bash
# EchoChat 服务端一键部署脚本
# 用法（在仓库根目录或服务器任意位置执行）：
#   bash tools/scripts/deploy-server.sh [部署目录，默认 /www/wwwroot/echochat]
# 作用：把仓库里的 backend/server、backend/admin、backend/ws、backend/index.php 同步到部署目录，
#       保留服务器上的 config.php / admin/.env，然后安装 PHP 依赖、发布 Filament 资源、修复权限、重载服务。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TARGET="${1:-/www/wwwroot/echochat}"
PHP_BIN="${PHP_BIN:-/opt/remi/php82/root/usr/bin/php}"
COMPOSER_BIN="${COMPOSER_BIN:-/usr/local/bin/composer82}"
WEB_USER="${WEB_USER:-www}"

echo "==> 部署目录: $TARGET (源码: $ROOT)"
mkdir -p "$TARGET/server" "$TARGET/admin" "$TARGET/ws" "$TARGET/storage/uploads"

# 1) 同步 API（保留服务器 config.php）
rsync -a --delete --exclude 'config.php' --exclude '*.log' "$ROOT/backend/server/" "$TARGET/server/"
# 2) 同步 WebSocket 网关
rsync -a "$ROOT/backend/ws/" "$TARGET/ws/"
# 3) 同步统一入口 index.php（保留 web.html / uploads / admin / server 目录）
cp "$ROOT/backend/index.php" "$TARGET/index.php"

# 4) 同步管理后台（保留服务器 .env / vendor / storage / public 下已发布静态资源）
rsync -a --delete \
  --exclude '.env' --exclude 'vendor' --exclude 'storage' --exclude 'bootstrap/cache' \
  --exclude 'public/css' --exclude 'public/js' --exclude 'public/fonts' --exclude 'public/install.php' \
  "$ROOT/backend/admin/" "$TARGET/admin/"

# 5) 数据库升级脚本（幂等，表不存在才创建；失败不中断）
for sql in "$ROOT"/backend/database/upgrade_*.sql; do
  [ -f "$sql" ] || continue
  # 只自动执行不会因为“列已存在”中断的建表语句；其余忽略错误
  mysql --default-character-set=utf8mb4 -uroot ${DB_PASS:+-p"$DB_PASS"} echochat < "$sql" >/dev/null 2>&1 || true
done

# 6) 后台依赖与缓存
cd "$TARGET/admin"
if [ -x "$PHP_BIN" ] && [ -x "$COMPOSER_BIN" ]; then
  COMPOSER_ALLOW_SUPERUSER=1 "$PHP_BIN" "$COMPOSER_BIN" install --no-interaction --no-progress --no-dev 2>/dev/null || \
  COMPOSER_ALLOW_SUPERUSER=1 "$PHP_BIN" "$COMPOSER_BIN" install --no-interaction --no-progress || true
  "$PHP_BIN" artisan optimize:clear || true
  "$PHP_BIN" artisan filament:assets || true
elif command -v php >/dev/null 2>&1; then
  php artisan optimize:clear || true
  php artisan filament:assets || true
fi

# 7) 权限与服务
chown -R "$WEB_USER:$WEB_USER" "$TARGET/server" "$TARGET/ws" "$TARGET/index.php" "$TARGET/admin" 2>/dev/null || true
chmod -R 777 "$TARGET/admin/storage" "$TARGET/admin/bootstrap/cache" 2>/dev/null || true
chmod -R 777 "$TARGET/storage/uploads" 2>/dev/null || true

if systemctl list-unit-files 2>/dev/null | grep -q '^livekit.service'; then
  systemctl restart livekit || true
fi
if systemctl list-unit-files 2>/dev/null | grep -q '^echox-ws.service'; then
  systemctl restart echox-ws || true
fi
if systemctl list-unit-files 2>/dev/null | grep -q '^php82-php-fpm.service'; then
  systemctl reload php82-php-fpm || true
fi
echo "==> 部署完成：$TARGET"
echo "    API:   http://<server>/api/health"
echo "    后台:  http://<server>/admin"
echo "    Web:   http://<server>/web.html"
