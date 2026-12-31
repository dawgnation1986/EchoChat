SET NAMES utf8mb4;
ALTER TABLE `moments` ADD COLUMN IF NOT EXISTS `video` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' AFTER `images`;
ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `moment_cover` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '';
