export interface EntidadExtraida {
    transcripcion: string;
    tipo: 'egreso_insumo' | 'ingreso_compra' | 'venta' | 'consulta' | 'desconocido';
    confianza: 'alta' | 'media' | 'baja';
    requiereConfirmacion: boolean;
    datos: DatosEgreso | DatosIngreso | DatosVenta | DatosConsulta | null;
    mensajeConfirmacion: string;
    advertencias: string[];
}
export interface DatosEgreso {
    insumo: string;
    cantidad: number;
    unidad: string;
    lote: string;
    laborRealizada: string;
    maquinaria?: string;
    dosis?: number;
    hectareas?: number;
    fecha?: string;
}
export interface DatosIngreso {
    insumo: string;
    cantidad: number;
    unidad: string;
    proveedor?: string;
    precio?: number;
    moneda?: 'ARS' | 'USD';
    deposito?: string;
    remito?: string;
}
export interface DatosVenta {
    cultivo: string;
    toneladas: number;
    precioTon: number;
    moneda: 'ARS' | 'USD';
    comprador?: string;
}
export interface DatosConsulta {
    tipoConsulta: 'stock' | 'costo' | 'reporte' | 'otro';
    parametro?: string;
}
export declare const SYSTEM_PROMPT_EXTRACCION: string;
export declare function buildPromptConsulta(pregunta: string, contexto: {
    stockActual: Array<{
        insumo: string;
        cantidad: number;
        unidad: string;
        deposito: string;
    }>;
    costosLote?: Array<{
        lote: string;
        costoUsdHa: number;
        presupuestoUsdHa: number;
    }>;
}): string;
export declare function buildUserPromptExtraccion(transcripcion: string): string;
//# sourceMappingURL=prompts.d.ts.map