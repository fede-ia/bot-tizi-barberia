const axios = require('axios');
const FormData = require('form-data');
const OpenAI = require('openai');

// Usa OpenAI Whisper vía OpenRouter o directamente
const openai = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENROUTER_API_KEY,
});

async function transcribeAudio(msg) {
  try {
    // Obtener URL del audio desde Evolution API
    const mediaKey = msg.message?.audioMessage?.url ||
                     msg.message?.pttMessage?.url;

    if (!mediaKey) return null;

    // Descargar audio desde Evolution API
    const mediaRes = await axios.get(
      `${process.env.EVOLUTION_API_URL}/chat/getBase64FromMediaMessage/${process.env.EVOLUTION_INSTANCE}`,
      {
        headers: { apikey: process.env.EVOLUTION_API_KEY },
        data: { message: msg.message, convertToMp4: false },
        method: 'POST',
        responseType: 'json'
      }
    );

    if (!mediaRes.data?.base64) return null;

    // Convertir base64 a buffer
    const audioBuffer = Buffer.from(mediaRes.data.base64, 'base64');

    // Transcribir con Whisper via OpenAI SDK
    const formData = new FormData();
    formData.append('file', audioBuffer, { filename: 'audio.ogg', contentType: 'audio/ogg' });
    formData.append('model', 'whisper-1');
    formData.append('language', 'es');

    const transcribeRes = await axios.post(
      'https://api.openai.com/v1/audio/transcriptions',
      formData,
      {
        headers: {
          ...formData.getHeaders(),
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        },
      }
    );

    return transcribeRes.data?.text || null;

  } catch (err) {
    console.error('Error transcribiendo audio:', err.message);
    return null;
  }
}

module.exports = { transcribeAudio };
