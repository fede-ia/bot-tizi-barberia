require('dotenv').config();
const express = require('express');
const { handleMessage } = require('./bot');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

// Health check
app.get('/', (req, res) => res.json({ status: 'Bot Tizi activo 💈' }));

// Webhook de Evolution API
app.post('/webhook', async (req, res) => {
  try {
    const body = req.body;

    // Solo procesar mensajes recibidos
    if (body.event !== 'messages.upsert') return res.sendStatus(200);

    const msg = body.data;
    if (!msg || msg.key?.fromMe) return res.sendStatus(200);

    const from = msg.key?.remoteJid?.replace('@s.whatsapp.net', '');

    // Solo responder a Tizi
    if (from !== process.env.TIZI_PHONE) {
      console.log(`Mensaje ignorado de número no autorizado: ${from}`);
      return res.sendStatus(200);
    }

    await handleMessage(msg, from);
    res.sendStatus(200);

  } catch (err) {
    console.error('Error en webhook:', err.message);
    res.sendStatus(500);
  }
});

app.listen(PORT, () => {
  console.log(`✅ Bot Tizi corriendo en puerto ${PORT}`);
});
