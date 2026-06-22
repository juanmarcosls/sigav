export declare function resolverLote(nombreRaw: string, organizacionId: string): Promise<({
    campo: {
        id: string;
        nombre: string;
        hectareas: number;
        provincia: string | null;
        partido: string | null;
        organizacionId: string;
        creadoEn: Date;
    };
} & {
    id: string;
    nombre: string;
    hectareas: number;
    campoId: string;
    creadoEn: Date;
    aliases: string[];
}) | null>;
export declare function resolverInsumo(nombreRaw: string, organizacionId: string): Promise<{
    id: string;
    nombre: string;
    categoria: import(".prisma/client").$Enums.CategoriaInsumo;
    unidad: import(".prisma/client").$Enums.UnidadMedida;
    organizacionId: string;
    creadoEn: Date;
    aliases: string[];
} | null>;
export declare function resolverDepositoPrincipal(organizacionId: string): Promise<{
    id: string;
    nombre: string;
    tipo: import(".prisma/client").$Enums.TipoDeposito;
    campoId: string | null;
    organizacionId: string;
    creadoEn: Date;
} | null>;
export declare function resolverCampanaActiva(loteId: string): Promise<{
    id: string;
    nombre: string;
    cultivo: import(".prisma/client").$Enums.TipoCultivo;
    fechaInicio: Date;
    fechaFin: Date | null;
    presupuesto: number | null;
    loteId: string;
    creadoEn: Date;
} | null>;
export declare function validarStock(insumoId: string, depositoId: string, cantidad: number): Promise<{
    ok: boolean;
    disponible: number;
}>;
export declare function normalizarUnidad(unidadRaw: string): string;
//# sourceMappingURL=resolver.service.d.ts.map