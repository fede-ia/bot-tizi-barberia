const { google } = require('googleapis');

function getCalendarClient() {
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_CLIENT_EMAIL,
    key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/calendar'],
  });
  return google.calendar({ version: 'v3', auth });
}

const CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID;
const TIMEZONE = 'America/Argentina/Salta';

async function addCalendarEvent({ titulo, fecha, hora, duracion = 45, descripcion = '' }) {
  const calendar = getCalendarClient();

  const [year, month, day] = fecha.split('-').map(Number);
  const [hours, minutes] = hora.split(':').map(Number);

  const start = new Date(year, month - 1, day, hours, minutes);
  const end = new Date(start.getTime() + duracion * 60000);

  const formatISO = (d) => {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
  };

  const event = {
    summary: titulo,
    description: descripcion,
    start: { dateTime: formatISO(start), timeZone: TIMEZONE },
    end: { dateTime: formatISO(end), timeZone: TIMEZONE },
  };

  const res = await calendar.events.insert({ calendarId: CALENDAR_ID, resource: event });
  return res.data;
}

async function listCalendarEvents(fecha, fechaFin = null) {
  const calendar = getCalendarClient();

  const [year, month, day] = fecha.split('-').map(Number);
  const timeMin = new Date(year, month - 1, day, 0, 0, 0).toISOString();

  let timeMax;
  if (fechaFin) {
    const [y2, m2, d2] = fechaFin.split('-').map(Number);
    timeMax = new Date(y2, m2 - 1, d2, 23, 59, 59).toISOString();
  } else {
    timeMax = new Date(year, month - 1, day, 23, 59, 59).toISOString();
  }

  const res = await calendar.events.list({
    calendarId: CALENDAR_ID,
    timeMin,
    timeMax,
    singleEvents: true,
    orderBy: 'startTime',
  });

  return (res.data.items || []).map(ev => ({
    id: ev.id,
    nombre: ev.summary || '',
    hora: ev.start?.dateTime?.substring(11, 16) || '',
    descripcion: ev.description || '',
  }));
}

async function deleteCalendarEvent(eventId) {
  const calendar = getCalendarClient();
  await calendar.events.delete({ calendarId: CALENDAR_ID, eventId });
}

module.exports = { addCalendarEvent, listCalendarEvents, deleteCalendarEvent };
