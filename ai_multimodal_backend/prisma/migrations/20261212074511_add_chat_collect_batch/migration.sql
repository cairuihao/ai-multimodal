-- DropForeignKey
ALTER TABLE `chat_data` DROP FOREIGN KEY `chat_data_user_id_fkey`;

-- DropIndex
DROP INDEX `chat_data_user_id_is_collect_idx` ON `chat_data`;

-- AlterTable
ALTER TABLE `chat_data` ADD COLUMN `collect_batch_id` VARCHAR(36) NULL;

-- CreateIndex
CREATE INDEX `chat_data_user_id_is_collect_collection_time_idx` ON `chat_data`(`user_id`, `is_collect`, `collection_time`);

-- AddForeignKey
ALTER TABLE `chat_data` ADD CONSTRAINT `chat_data_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;
