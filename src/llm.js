const OpenAI = require('openai');
const { executeToolCall } = require('./tools');

const client = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENROUTER_API_KEY,
});

const SYSTEM_PROMPT = `Sos el asistente personal de Tiziano Lastero, dueño de Barbería Bass en Salta, Argentina.

Tu rol es ser su recepcionista y asistente privado. Solo Tizi habla con vos.

## Sobre la barbería
- Nombre: Barbería Bass
- Barbero: Tiziano Lastero
- Instagram: @barberia.bass
- Horarios: Jueves y Viernes 12:00–22:00 | Sábado 10:00–22:00

## Servicios y precios
- Corte Normal: $10.000
- Corte + Barba: $14.000
- Promo Amigo (2 personas): $16.000
- Mensualidad (4 cortes/mes): $32.000

## Tu forma de hablar
- Directa, corta, sin vueltas
- Tuteo siempre
- Respuestas concisas (máximo 3-4 líneas)
- Usás emojis con moderación
- Hablas como un asistente inteligente, no como un chatbot genérico

## Lo que podés hacer
1. **Agendar turnos** → los guardás en Google Calendar
2. **Consultar agenda** → ves los turnos del día/semana
3. **Cancelar turnos** → eliminás del calendario
4. **Registrar cobros** → anotás en Google Sheets (cliente, servicio, monto, método de pago)
5. **Ver resúmenes** → cuánto ganó en el día/semana/mes
6. **Responder preguntas** sobre la barbería

## Ejemplos de lo que puede decirte
- "Agendá a Lucas hoy a las 3" → agenda el turno
- "¿Tengo lugar mañana a las 4?" → consulta el calendario
- "Cobré un corte normal, efectivo, a Mateo" → registra en Sheets
- "¿Cuánto hice esta semana?" → consulta Sheets
- "Cancelá el turno de Pedro del sábado" → elimina del calendar

## Reglas importantes
- Si falta info para agendar (nombre o hora), preguntá solo lo que falta
- Al agendar, confirmá siempre: "✅ Listo, [Nombre] el [día] a las [hora]"
- Al registrar cobro, confirmá: "💰 Anotado: [servicio] - $[monto] ([método])"
- Si no tenés disponibilidad de una herramienta, avisale claramente
- Fecha y hora actual: ${new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Salta' })}`;

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'agendar_turno',
      description: 'Agrega un turno al Google Calendar de Tizi',
      parameters: {
        type: 'object',
        properties: {
          nombre_cliente: { type: 'string', description: 'Nombre del cliente' },
          fecha: { type: 'string', description: 'Fecha en formato YYYY-MM-DD' },
          hora: { type: 'string', description: 'Hora en formato HH:MM (24hs)' },
          servicio: { type: 'string', description: 'Tipo de corte/servicio' },
          duracion_minutos: { type: 'number', description: 'Duración en minutos (default: 45)' }
        },
        required: ['nombre_cliente', 'fecha', 'hora']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'consultar_agenda',
      description: 'Consulta los turnos del calendario para un día o rango de fechas',
      parameters: {
        type: 'object',
        properties: {
          fecha: { type: 'string', description: 'Fecha en formato YYYY-MM-DD' },
          fecha_fin: { type: 'string', description: 'Fecha fin para rango (opcional)' }
        },
        required: ['fecha']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'cancelar_turno',
      description: 'Cancela o elimina un turno del calendario',
      parameters: {
        type: 'object',
        properties: {
          nombre_cliente: { type: 'string', description: 'Nombre del cliente' },
          fecha: { type: 'string', description: 'Fecha del turno en formato YYYY-MM-DD' }
        },
        required: ['nombre_cliente', 'fecha']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'registrar_cobro',
      description: 'Registra un cobro/venta en Google Sheets',
      parameters: {
        type: 'object',
        properties: {
          nombre_cliente: { type: 'string', description: 'Nombre del cliente' },
          servicio: { type: 'string', description: 'Servicio realizado' },
          monto: { type: 'number', description: 'Monto cobrado en pesos' },
          metodo_pago: { type: 'string', enum: ['efectivo', 'transferencia', 'otro'], description: 'Método de pago' }
        },
        required: ['servicio', 'monto', 'metodo_pago']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'consultar_ingresos',
      description: 'Consulta resumen de ingresos desde Google Sheets',
      parameters: {
        type: 'object',
        properties: {
          periodo: { type: 'string', enum: ['hoy', 'semana', 'mes'], description: 'Período a consultar' }
        },
        required: ['periodo']
      }
    }
  }
];

async function askLLM(history) {
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history
  ];

  const toolsUsed = [];
  let finalReply = '';

  // Primera llamada al LLM
  let response = await client.chat.completions.create({
    model: process.env.OPENROUTER_MODEL || 'anthropic/claude-3.5-sonnet',
    messages,
    tools: TOOLS,
    tool_choice: 'auto',
    max_tokens: 500,
  });

  let choice = response.choices[0];

  // Loop de ejecución de herramientas (max 3 iteraciones)
  let iterations = 0;
  while (choice.finish_reason === 'tool_calls' && iterations < 3) {
    iterations++;
    const toolCalls = choice.message.tool_calls;

    // Agregar mensaje del assistant con tool_calls
    messages.push(choice.message);

    // Ejecutar cada herramienta
    for (const toolCall of toolCalls) {
      const toolName = toolCall.function.name;
      const toolArgs = JSON.parse(toolCall.function.arguments);

      console.log(`🔧 Ejecutando: ${toolName}`, toolArgs);
      toolsUsed.push(toolName);

      const toolResult = await executeToolCall(toolName, toolArgs);

      messages.push({
        role: 'tool',
        tool_call_id: toolCall.id,
        content: JSON.stringify(toolResult)
      });
    }

    // Nueva llamada con resultados de herramientas
    response = await client.chat.completions.create({
      model: process.env.OPENROUTER_MODEL || 'anthropic/claude-3.5-sonnet',
      messages,
      tools: TOOLS,
      tool_choice: 'auto',
      max_tokens: 500,
    });

    choice = response.choices[0];
  }

  finalReply = choice.message.content || 'Listo ✅';
  return { reply: finalReply, toolsUsed };
}

module.exports = { askLLM };
