-- CreateTable
CREATE TABLE "AppConfiguration" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shop" TEXT NOT NULL,
    "prepaidDiscountType" TEXT NOT NULL DEFAULT 'PERCENTAGE',
    "prepaidDiscountValue" REAL NOT NULL DEFAULT 10.0,
    "partialPaymentType" TEXT NOT NULL DEFAULT 'PERCENTAGE',
    "partialPaymentValue" REAL NOT NULL DEFAULT 10.0,
    "codFee" REAL NOT NULL DEFAULT 99.0
);

-- CreateIndex
CREATE UNIQUE INDEX "AppConfiguration_shop_key" ON "AppConfiguration"("shop");
