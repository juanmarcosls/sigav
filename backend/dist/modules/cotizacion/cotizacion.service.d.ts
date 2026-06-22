interface CotizacionDolar {
    compra: number;
    venta: number;
    promedio: number;
    fecha: string;
}
export declare function obtenerCotizacionDolar(): Promise<CotizacionDolar>;
export declare function arsToUsd(montoArs: number): Promise<{
    usd: number;
    cotizacion: number;
}>;
export {};
//# sourceMappingURL=cotizacion.service.d.ts.map