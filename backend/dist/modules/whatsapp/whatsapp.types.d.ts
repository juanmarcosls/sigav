export interface WhatsAppWebhookPayload {
    object: string;
    entry: WhatsAppEntry[];
}
export interface WhatsAppEntry {
    id: string;
    changes: WhatsAppChange[];
}
export interface WhatsAppChange {
    value: WhatsAppValue;
    field: string;
}
export interface WhatsAppValue {
    messaging_product: string;
    metadata: WhatsAppMetadata;
    contacts?: WhatsAppContact[];
    messages?: WhatsAppMessage[];
    statuses?: WhatsAppStatus[];
}
export interface WhatsAppMetadata {
    display_phone_number: string;
    phone_number_id: string;
}
export interface WhatsAppContact {
    profile: {
        name: string;
    };
    wa_id: string;
}
export interface WhatsAppMessage {
    id: string;
    from: string;
    timestamp: string;
    type: 'text' | 'audio' | 'image' | 'document' | 'interactive';
    text?: {
        body: string;
    };
    audio?: {
        id: string;
        mime_type: string;
    };
}
export interface WhatsAppStatus {
    id: string;
    status: 'sent' | 'delivered' | 'read' | 'failed';
    timestamp: string;
    recipient_id: string;
}
export interface AudioJob {
    audioId: string;
    mediaId: string;
    telefono: string;
    usuarioId: string;
    organizacionId: string;
    timestamp: number;
}
//# sourceMappingURL=whatsapp.types.d.ts.map