export declare function enviarMensaje(telefono: string, texto: string): Promise<void>;
export declare function descargarAudio(mediaId: string): Promise<Buffer>;
export declare const Mensajes: {
    recibido: string;
    error: string;
    noRegistrado: string;
    bienvenida: (nombre: string) => string;
};
//# sourceMappingURL=whatsapp.service.d.ts.map