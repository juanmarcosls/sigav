interface DatosEdicion {
    cantidad?: number;
    observaciones?: string | null;
    fechaLabor?: Date | null;
}
export declare function obtenerMovimientoConDetalle(id: string, organizacionId: string): Promise<({
    usuario: {
        nombre: string;
    };
    lote: {
        nombre: string;
    } | null;
    deposito: {
        nombre: string;
    };
    insumo: {
        nombre: string;
        unidad: import(".prisma/client").$Enums.UnidadMedida;
    };
    costos: {
        id: string;
        campanaId: string;
        movimientoId: string | null;
        categoriaGasto: import(".prisma/client").$Enums.CategoriaGasto;
        descripcion: string;
        montoUsd: number;
        montoArs: number;
        fechaRegistro: Date;
    }[];
} & {
    id: string;
    tipo: import(".prisma/client").$Enums.TipoMovimiento;
    cantidad: number;
    insumoId: string;
    depositoId: string;
    loteId: string | null;
    campanaId: string | null;
    usuarioId: string;
    audioId: string | null;
    fechaRegistro: Date;
    fechaLabor: Date | null;
    observaciones: string | null;
    precioUnitarioUsd: number | null;
    precioUnitarioArs: number | null;
    cotizacionUsd: number | null;
}) | null>;
export declare function editarMovimiento(id: string, organizacionId: string, cambios: DatosEdicion): Promise<({
    usuario: {
        nombre: string;
    };
    lote: {
        nombre: string;
    } | null;
    deposito: {
        nombre: string;
    };
    insumo: {
        nombre: string;
        unidad: import(".prisma/client").$Enums.UnidadMedida;
    };
    costos: {
        id: string;
        campanaId: string;
        movimientoId: string | null;
        categoriaGasto: import(".prisma/client").$Enums.CategoriaGasto;
        descripcion: string;
        montoUsd: number;
        montoArs: number;
        fechaRegistro: Date;
    }[];
} & {
    id: string;
    tipo: import(".prisma/client").$Enums.TipoMovimiento;
    cantidad: number;
    insumoId: string;
    depositoId: string;
    loteId: string | null;
    campanaId: string | null;
    usuarioId: string;
    audioId: string | null;
    fechaRegistro: Date;
    fechaLabor: Date | null;
    observaciones: string | null;
    precioUnitarioUsd: number | null;
    precioUnitarioArs: number | null;
    cotizacionUsd: number | null;
}) | null>;
export declare function eliminarMovimiento(id: string, organizacionId: string): Promise<void>;
export {};
//# sourceMappingURL=movimiento.service.d.ts.map