-- AlterTable
ALTER TABLE `Task` ADD COLUMN `notifyUserId` VARCHAR(191) NULL;

-- AddForeignKey
ALTER TABLE `Task` ADD CONSTRAINT `Task_notifyUserId_fkey` FOREIGN KEY (`notifyUserId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
