-- CreateEnum
CREATE TYPE "Permission" AS ENUM ('CONTROLE', 'COMMANDES', 'SEANCES', 'FILMS', 'PRODUITS', 'TARIFS', 'SALLES');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "permissions" "Permission"[] DEFAULT ARRAY[]::"Permission"[];

-- Reprise des acces existants : chacun garde exactement ce qu'il pouvait
-- faire avant l'introduction des permissions.
UPDATE "users" SET "permissions" = ARRAY['CONTROLE']::"Permission"[]
WHERE "role" = 'STAFF';

UPDATE "users" SET "permissions" = ARRAY[
  'CONTROLE', 'COMMANDES', 'SEANCES', 'FILMS', 'PRODUITS', 'TARIFS', 'SALLES'
]::"Permission"[]
WHERE "role" = 'MANAGER';
