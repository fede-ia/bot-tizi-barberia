const axios = require('axios');

const BASE_URL = process.env.EVOLUTION_API_URL;
const INSTANCE = process.env.EVOLUTION_INSTANCE;
const API_KEY = process.env.EVOLUTION_API_KEY;

async function sendMessage(to, text) {
  try {
    await axios.post(
      `${BASE_URL}/message/sendText/${INSTANCE}`,
      {
        number: to,
        text,
        options: { delay: 500 }
      },
      {
        headers: { apikey: API_KEY, 'Content-Type': 'application/json' }
      }
    );
  } catch (err) {
    console.error('Error enviando mensaje WhatsApp:', err.message);
    throw err;
  }
}

module.exports = { sendMessage };
