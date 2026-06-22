interface DatosReporte {
    organizacion: string;
    fechaGeneracion: string;
    totalHectareas: number;
    totalCostoUsd: number;
    costoPromedioHa: number;
    cotizacionDolar: number;
    estructuraCostos: {
        categoria: string;
        montoUsd: number;
        porcentaje: number;
    }[];
    lotes: {
        lote: string;
        hectareas: number;
        campana: string;
        costoUsdHa: number;
        presupuestoHa: number | null;
        desvioUsdHa: number | null;
        alerta: boolean;
    }[];
    alertasStock: {
        insumo: string;
        cantidad: number;
        unidad: string;
        severidad: string;
    }[];
}
export declare function generarHtmlReporte(d: DatosReporte): string;
export {};
//# sourceMappingURL=reporte.template.d.ts.map