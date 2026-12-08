-- CreateEnum
CREATE TYPE "ProductCategory" AS ENUM ('SNACK', 'DRINK', 'MENU', 'ACCESSORY', 'OTHER');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "productsTotal" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" "ProductCategory" NOT NULL DEFAULT 'SNACK',
    "price" INTEGER NOT NULL,
    "imageUrl" TEXT,
    "cinemaId" TEXT,
    "stock" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_product_lines" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "productId" TEXT,
    "name" TEXT NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "deliveredAt" TIMESTAMP(3),
    "deliveredById" TEXT,

    CONSTRAINT "booking_product_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "products_active_sortOrder_idx" ON "products"("active", "sortOrder");

-- CreateIndex
CREATE INDEX "booking_product_lines_bookingId_idx" ON "booking_product_lines"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "booking_product_lines_bookingId_productId_key" ON "booking_product_lines"("bookingId", "productId");

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_cinemaId_fkey" FOREIGN KEY ("cinemaId") REFERENCES "cinemas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_product_lines" ADD CONSTRAINT "booking_product_lines_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_product_lines" ADD CONSTRAINT "booking_product_lines_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_product_lines" ADD CONSTRAINT "booking_product_lines_deliveredById_fkey" FOREIGN KEY ("deliveredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
