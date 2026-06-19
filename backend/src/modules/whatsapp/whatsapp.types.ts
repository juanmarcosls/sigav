// Tipos del payload que manda Meta cuando llega un mensaje de WhatsApp

export interface WhatsAppWebhookPayload {
  object: string
  entry:  WhatsAppEntry[]
}

export interface WhatsAppEntry {
  id:      string
  changes: WhatsAppChange[]
}

export interface WhatsAppChange {
  value: WhatsAppValue
  field: string
}

export interface WhatsAppValue {
  messaging_product: string
  metadata:          WhatsAppMetadata
  contacts?:         WhatsAppContact[]
  messages?:         WhatsAppMessage[]
  statuses?:         WhatsAppStatus[]
}

export interface WhatsAppMetadata {
  display_phone_number: string
  phone_number_id:      string
}

export interface WhatsAppContact {
  profile: { name: string }
  wa_id:   string           // Número del usuario sin "+"
}

export interface WhatsAppMessage {
  id:        string
  from:      string          // Número del remitente
  timestamp: string
  type:      'text' | 'audio' | 'image' | 'document' | 'interactive'
  text?:     { body: string }
  audio?:    { id: string; mime_type: string }
}

export interface WhatsAppStatus {
  id:          string
  status:      'sent' | 'delivered' | 'read' | 'failed'
  timestamp:   string
  recipient_id: string
}

// Payload que guardamos en la cola de Redis (BullMQ)
export interface AudioJob {
  audioId:       string   // ID en AudioRegistro
  mediaId:       string   // ID del audio en Meta (para descargarlo)
  telefono:      string   // Número del remitente
  usuarioId:     string   // ID del usuario en nuestra DB
  organizacionId: string
  timestamp:     number
}
