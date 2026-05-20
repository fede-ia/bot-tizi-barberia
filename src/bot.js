const { sendMessage } = require('./whatsapp');
const { askLLM } = require('./llm');
const { transcribeAudio } = require('./transcribe');

// Memoria de conversación por sesión (en memoria, liviano)
const conversationHistory = new Map();
const MAX_HISTORY = 20;

async function handleMessage(msg, from) {
  let userText = '';

  try {
    // ── Tipo de mensaje ──
    if (msg.message?.conversation) {
      userText = msg.message.conversation;

    } else if (msg.message?.extendedTextMessage?.text) {
      userText = msg.message.extendedTextMessage.text;

    } else if (msg.message?.audioMessage || msg.message?.pttMessage) {
      // Audio / nota de voz → transcribir
      await sendMessage(from, '🎧 Escuchando...');
      userText = await transcribeAudio(msg);
      if (!userText) {
        await sendMessage(from, '❌ No pude entender el audio. Probá escribiendo.');
        return;
      }
      console.log(`Audio transcripto: "${userText}"`);

    } else {
      // Tipo no soportado (imagen, sticker, etc.)
      await sendMessage(from, '⚠️ Solo entiendo mensajes de texto y audios por ahora.');
      return;
    }

    if (!userText.trim()) return;
    console.log(`Tizi dice: "${userText}"`);

    // ── Historial ──
    if (!conversationHistory.has(from)) {
      conversationHistory.set(from, []);
    }
    const history = conversationHistory.get(from);
    history.push({ role: 'user', content: userText });

    // Mantener historial liviano
    if (history.length > MAX_HISTORY) history.splice(0, 2);

    // ── LLM con herramientas ──
    const { reply, toolsUsed } = await askLLM(history);

    // Agregar respuesta al historial
    history.push({ role: 'assistant', content: reply });

    // Enviar respuesta
    await sendMessage(from, reply);

    if (toolsUsed.length > 0) {
      console.log(`Herramientas usadas: ${toolsUsed.join(', ')}`);
    }

  } catch (err) {
    console.error('Error procesando mensaje:', err.message);
    await sendMessage(from, '❌ Algo salió mal. Intentá de nuevo.');
  }
}

module.exports = { handleMessage };
