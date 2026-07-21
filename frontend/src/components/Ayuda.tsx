// frontend/src/components/Ayuda.tsx

export default function Ayuda() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 700 }}>

      {/* Header */}
      <div className="card" style={{ background: 'var(--tierra)', border: 'none' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--blanco)', marginBottom: 6 }}>
          🎙️ Cómo registrar por voz
        </div>
        <div style={{ fontSize: 14, color: 'rgba(255,255,255,.75)', lineHeight: 1.6 }}>
          Tocá el micrófono verde, hablá claro y el sistema registra automáticamente el movimiento, actualiza el stock y calcula el costo.
        </div>
      </div>

      {/* Estructura del mensaje */}
      <div className="card">
        <div className="card-titulo">La fórmula básica</div>
        <div style={{
          background: 'var(--cielo)', borderRadius: 8, padding: '14px 18px',
          fontFamily: 'var(--font-data)', fontSize: 14, lineHeight: 2,
          color: 'var(--surco)', marginBottom: 12,
        }}>
          <span style={{ color: 'var(--alerta)', fontWeight: 700 }}>[QUÉ HICISTE]</span>
          {' + '}
          <span style={{ color: 'var(--pasto)', fontWeight: 700 }}>[CANTIDAD + INSUMO]</span>
          {' + '}
          <span style={{ color: '#B8860B', fontWeight: 700 }}>[EN QUÉ LOTE]</span>
        </div>
        <div style={{ fontSize: 14, color: 'var(--polvo)', fontStyle: 'italic' }}>
          Ejemplo: <strong style={{ color: 'var(--surco)' }}>"Tiramos 500 litros de gasoil en El Tala"</strong>
        </div>
      </div>

      {/* Ejemplos por categoría */}
      <div className="card">
        <div className="card-titulo">Ejemplos por tipo de insumo</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

          {[
            {
              icono: '⛽', titulo: 'Combustible',
              ejemplos: [
                '"Cargamos 800 litros de gasoil en el tanque"',
                '"El mosquito gastó 300 litros de gasoil en El Tala"',
                '"Tiramos 150 litros de gasoil en La Paloma"',
              ],
            },
            {
              icono: '🌿', titulo: 'Herbicidas y agroquímicos',
              ejemplos: [
                '"Aplicamos 2 litros por hectárea de glifosato en las 80 has de El Tala"',
                '"Tiramos 2,4-D en Lote Norte, un litro por hectárea en 150 has"',
                '"Pasamos atrazina en La Paloma, 1 kilo por hectárea en 120 has"',
              ],
            },
            {
              icono: '🌱', titulo: 'Fertilizantes',
              ejemplos: [
                '"Le pusimos 150 kilos de urea por hectárea en El Tala"',
                '"Fertilizamos con urea en La Paloma, 120 kilos por hectárea"',
              ],
            },
            {
              icono: '📦', titulo: 'Ingresos de insumos (compras)',
              ejemplos: [
                '"Entraron 500 litros de glifosato al galpón"',
                '"Recibimos 2000 litros de gasoil en el tanque"',
                '"Llegaron 10 bolsas de semilla de soja al depósito"',
              ],
            },
          ].map((cat, i) => (
            <div key={i} style={{ borderLeft: '3px solid var(--pasto)', paddingLeft: 14 }}>
              <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>
                {cat.icono} {cat.titulo}
              </div>
              {cat.ejemplos.map((ej, j) => (
                <div key={j} style={{
                  fontSize: 13, color: 'var(--polvo)', fontStyle: 'italic',
                  padding: '4px 0', borderBottom: j < cat.ejemplos.length - 1 ? '1px solid var(--cielo)' : 'none',
                }}>
                  {ej}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Qué decir vs qué no decir */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="card" style={{ background: '#E8F5E9', border: '1px solid #A5D6A7' }}>
          <div className="card-titulo" style={{ color: 'var(--pasto)' }}>✅ Qué decir</div>
          <ul style={{ paddingLeft: 16, fontSize: 13, color: '#1B5E20', lineHeight: 2 }}>
            <li>El nombre del lote claramente</li>
            <li>La cantidad con la unidad</li>
            <li>El nombre del insumo</li>
            <li>Hablá despacio y cerca del teléfono</li>
            <li>Si es en dosis, decí cuántas hectáreas</li>
          </ul>
        </div>
        <div className="card" style={{ background: '#FFF8E1', border: '1px solid #FFE082' }}>
          <div className="card-titulo" style={{ color: '#B8860B' }}>⚠️ Qué evitar</div>
          <ul style={{ paddingLeft: 16, fontSize: 13, color: '#5D4E00', lineHeight: 2 }}>
            <li>Mensajes muy cortos</li>
            <li>Sin mencionar el lote</li>
            <li>Mucho ruido de fondo</li>
            <li>Hablar muy rápido</li>
            <li>Nombres ambiguos del lote</li>
          </ul>
        </div>
      </div>

      {/* Nombres de lotes */}
      <div className="card">
        <div className="card-titulo">Nombres de lotes disponibles</div>
        <div style={{ fontSize: 13, color: 'var(--polvo)', marginBottom: 10 }}>
          Usá exactamente estos nombres (o algo parecido) cuando grabes:
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {['El Tala', 'La Paloma', 'Lote Norte', 'Potrero Viejo'].map(l => (
            <span key={l} style={{
              background: 'var(--cielo)', border: '1px solid var(--borde)',
              borderRadius: 6, padding: '4px 12px', fontSize: 13,
              fontFamily: 'var(--font-data)', color: 'var(--tierra)',
            }}>
              {l}
            </span>
          ))}
        </div>
        <div style={{ fontSize: 12, color: 'var(--polvo)', marginTop: 10 }}>
          El sistema también reconoce variantes como "el tala", "la paloma", "norte", "potrero".
        </div>
      </div>

      {/* Tip final */}
      <div className="card" style={{ borderLeft: '4px solid var(--trigo)' }}>
        <div style={{ fontSize: 14, color: 'var(--tierra)', fontWeight: 600, marginBottom: 4 }}>
          💡 Tip para el campo
        </div>
        <div style={{ fontSize: 13, color: 'var(--polvo)', lineHeight: 1.6 }}>
          Si el ruido es mucho, alejate de la maquinaria antes de grabar. Con 5 segundos de audio claro alcanza para registrar cualquier movimiento.
        </div>
      </div>

    </div>
  )
}
