-- Reminders to start or finish the detailed assessment: when the last one went out, and how many
-- since she last touched it.
ALTER TABLE "User" ADD COLUMN "detailedReminderSentAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "detailedReminderCount" INTEGER NOT NULL DEFAULT 0;
