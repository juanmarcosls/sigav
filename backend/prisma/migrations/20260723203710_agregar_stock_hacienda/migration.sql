-- CreateEnum
CREATE TYPE "CategoriaHacienda" AS ENUM ('TORO', 'VACA', 'VAQUILLONA', 'NOVILLO', 'NOVILLITO', 'TERNERO', 'TERNERA', 'OTRO');

-- CreateEnum
CREATE TYPE "TipoMovimientoHacienda" AS ENUM ('NACIMIENTO', 'COMPRA', 'VENTA', 'CONSUMO', 'MUERTE');

-- CreateTable
CREATE TABLE "MovimientoHacienda" (
    "id" TEXT NOT NULL,
    "organizacionId" TEXT NOT NULL,
    "categoria" "CategoriaHacienda" NOT NULL,
    "tipo" "TipoMovimientoHacienda" NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "pesoPromedioKg" DOUBLE PRECISION,
    "documento" TEXT,
    "observaciones" TEXT,
    "usuarioId" TEXT NOT NULL,
    "audioId" TEXT,
    "fechaRegistro" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaLabor" TIMESTAMP(3),

    CONSTRAINT "MovimientoHacienda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockHacienda" (
    "id" TEXT NOT NULL,
    "organizacionId" TEXT NOT NULL,
    "categoria" "CategoriaHacienda" NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 0,
    "pesoPromedioKg" DOUBLE PRECISION,
    "precioReferUsdKg" DOUBLE PRECISION,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockHacienda_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StockHacienda_organizacionId_categoria_key" ON "StockHacienda"("organizacionId", "categoria");

-- AddForeignKey
ALTER TABLE "MovimientoHacienda" ADD CONSTRAINT "MovimientoHacienda_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoHacienda" ADD CONSTRAINT "MovimientoHacienda_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoHacienda" ADD CONSTRAINT "MovimientoHacienda_audioId_fkey" FOREIGN KEY ("audioId") REFERENCES "AudioRegistro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockHacienda" ADD CONSTRAINT "StockHacienda_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
