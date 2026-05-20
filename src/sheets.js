const { google } = require('googleapis');

function getSheetsClient() {
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_CLIENT_EMAIL,
    key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

const SHEET_ID = process.env.GOOGLE_SHEET_ID;
const SHEET_NAME = 'Cobros'; // Nombre de la pestaña

// Columnas: Fecha | Hora | Cliente | Servicio | Monto | Método de Pago
async function appendSheetRow(row) {
  const sheets = getSheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `${SHEET_NAME}!A:F`,
    valueInputOption: 'USER_ENTERED',
    resource: { values: [row] },
  });
}

async function getSheetSummary(periodo) {
  const sheets = getSheetsClient();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: `${SHEET_NAME}!A:F`,
  });

  const rows = res.data.values || [];
  if (rows.length <= 1) return { total: 0, cantidad: 0, desglose: [] };

  // Filtrar por período
  const now = new Date();
  const today = now.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Salta' });

  const filtered = rows.slice(1).filter(row => {
    const fechaRow = row[0];
    if (!fechaRow) return false;

    if (periodo === 'hoy') {
      return fechaRow === today;
    } else if (periodo === 'semana') {
      const rowDate = parseArgDate(fechaRow);
      const diff = (now - rowDate) / (1000 * 60 * 60 * 24);
      return diff <= 7;
    } else if (periodo === 'mes') {
      const rowDate = parseArgDate(fechaRow);
      return rowDate.getMonth() === now.getMonth() && rowDate.getFullYear() === now.getFullYear();
    }
    return false;
  });

  const total = filtered.reduce((sum, row) => sum + (parseFloat(row[4]) || 0), 0);
  const efectivo = filtered.filter(r => r[5] === 'efectivo').reduce((s, r) => s + (parseFloat(r[4]) || 0), 0);
  const transferencia = filtered.filter(r => r[5] === 'transferencia').reduce((s, r) => s + (parseFloat(r[4]) || 0), 0);

  return {
    total,
    cantidad: filtered.length,
    efectivo,
    transferencia,
    periodo
  };
}

function parseArgDate(str) {
  // Formato dd/mm/yyyy
  const [d, m, y] = str.split('/').map(Number);
  return new Date(y, m - 1, d);
}

module.exports = { appendSheetRow, getSheetSummary };
