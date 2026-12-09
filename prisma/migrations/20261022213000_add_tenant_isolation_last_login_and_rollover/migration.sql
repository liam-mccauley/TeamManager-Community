-- DropIndex
DROP INDEX `User_email_key` ON `User`;

-- AlterTable
ALTER TABLE `User` ADD COLUMN `canMarkConfidential` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `canReallocateTasks` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `lastLoginAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `Task` ADD COLUMN `isRollover` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `originalDueDate` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `Notification` ADD COLUMN `companyId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `User_email_idx` ON `User`(`email`);

-- CreateIndex
CREATE INDEX `User_companyId_idx` ON `User`(`companyId`);

-- CreateIndex
CREATE UNIQUE INDEX `User_email_companyId_key` ON `User`(`email`, `companyId`);

-- CreateIndex
CREATE INDEX `Notification_userId_companyId_idx` ON `Notification`(`userId`, `companyId`);

-- AddForeignKey
ALTER TABLE `Notification` ADD CONSTRAINT `Notification_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `Company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
