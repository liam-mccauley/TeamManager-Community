-- AlterTable
ALTER TABLE `Company` ADD COLUMN `defaultLunchMinutes` INTEGER NOT NULL DEFAULT 60,
    ADD COLUMN `isLunchPaid` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `User` ADD COLUMN `lunchMinutes` INTEGER NOT NULL DEFAULT 60;

-- AlterTable
ALTER TABLE `CompanyMember` ADD COLUMN `lunchMinutes` INTEGER NOT NULL DEFAULT 60;
