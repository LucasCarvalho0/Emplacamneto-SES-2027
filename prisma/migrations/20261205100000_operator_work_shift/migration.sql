CREATE TYPE "WorkShift" AS ENUM ('FIRST', 'SECOND');

ALTER TABLE "User" ADD COLUMN "shift" "WorkShift";

UPDATE "User"
SET "shift" = 'FIRST'
WHERE "role" = 'OPERATOR';

ALTER TABLE "User"
ADD CONSTRAINT "User_shift_role_check"
CHECK (("role" = 'OPERATOR' AND "shift" IS NOT NULL) OR ("role" = 'ADMIN' AND "shift" IS NULL));
