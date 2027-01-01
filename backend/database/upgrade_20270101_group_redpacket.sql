SET NAMES utf8mb4;
-- 群聊红包：群消息关联红包 + 红包 scene 支持 chat_group
ALTER TABLE `chat_group_messages` ADD COLUMN `red_packet_id` int(10) unsigned NOT NULL DEFAULT '0' AFTER `file_id`;
ALTER TABLE `red_packets` MODIFY COLUMN `scene` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'dm';
