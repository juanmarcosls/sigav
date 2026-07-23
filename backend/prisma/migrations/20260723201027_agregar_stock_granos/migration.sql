-- CreateEnum
CREATE TYPE "TipoMovimientoGrano" AS ENUM ('INGRESO_COSECHA', 'SALIDA_VENTA', 'SALIDA_CONSUMO');

-- AlterEnum
ALTER TYPE "TipoCultivo" ADD VALUE 'AVENA';

-- CreateTable
CREATE TABLE "MovimientoGrano" (
    "id" TEXT NOT NULL,
    "cultivo" "TipoCultivo" NOT NULL,
    "depositoId" TEXT NOT NULL,
    "tipo" "TipoMovimientoGrano" NOT NULL,
    "toneladas" DOUBLE PRECISION NOT NULL,
    "humedad" DOUBLE PRECISION,
    "documento" TEXT,
    "observaciones" TEXT,
    "usuarioId" TEXT NOT NULL,
    "audioId" TEXT,
    "fechaRegistro" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaLabor" TIMESTAMP(3),

    CONSTRAINT "MovimientoGrano_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockGrano" (
    "id" TEXT NOT NULL,
    "cultivo" "TipoCultivo" NOT NULL,
    "depositoId" TEXT NOT NULL,
    "toneladas" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "precioReferUsd" DOUBLE PRECISION,
    "precioReferArs" DOUBLE PRECISION,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockGrano_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StockGrano_cultivo_depositoId_key" ON "StockGrano"("cultivo", "depositoId");

-- AddForeignKey
ALTER TABLE "MovimientoGrano" ADD CONSTRAINT "MovimientoGrano_depositoId_fkey" FOREIGN KEY ("depositoId") REFERENCES "Deposito"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoGrano" ADD CONSTRAINT "MovimientoGrano_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoGrano" ADD CONSTRAINT "MovimientoGrano_audioId_fkey" FOREIGN KEY ("audioId") REFERENCES "AudioRegistro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockGrano" ADD CONSTRAINT "StockGrano_depositoId_fkey" FOREIGN KEY ("depositoId") REFERENCES "Deposito"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
