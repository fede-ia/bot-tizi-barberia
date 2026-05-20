const { addCalendarEvent, listCalendarEvents, deleteCalendarEvent } = require('./calendar');
const { appendSheetRow, getSheetSummary } = require('./sheets');

async function executeToolCall(toolName, args) {
  try {
    switch (toolName) {

      case 'agendar_turno': {
        const { nombre_cliente, fecha, hora, servicio = 'Corte', duracion_minutos = 45 } = args;

        // Verificar disponibilidad primero
        const existing = await listCalendarEvents(fecha);
        const horaNum = parseInt(hora.replace(':', ''));
        const conflict = existing.find(ev => {
          const evHora = parseInt(ev.hora.replace(':', ''));
          return Math.abs(evHora - horaNum) < duracion_minutos;
        });

        if (conflict) {
          return {
            success: false,
            message: `Ya tenés turno con ${conflict.nombre} a las ${conflict.hora}. Esa hora no está disponible.`
          };
        }

        const result = await addCalendarEvent({
          titulo: `${nombre_cliente} - ${servicio}`,
          fecha,
          hora,
          duracion: duracion_minutos,
          descripcion: `Servicio: ${servicio}\nCliente: ${nombre_cliente}`
        });

        return { success: true, eventId: result.id, message: `Turno agendado correctamente` };
      }

      case 'consultar_agenda': {
        const { fecha, fecha_fin } = args;
        const events = await listCalendarEvents(fecha, fecha_fin);

        if (events.length === 0) {
          return { success: true, turnos: [], message: 'No hay turnos para esa fecha.' };
        }

        return { success: true, turnos: events, total: events.length };
      }

      case 'cancelar_turno': {
        const { nombre_cliente, fecha } = args;
        const events = await listCalendarEvents(fecha);

        const event = events.find(ev =>
          ev.nombre.toLowerCase().includes(nombre_cliente.toLowerCase())
        );

        if (!event) {
          return { success: false, message: `No encontré turno de ${nombre_cliente} para esa fecha.` };
        }

        await deleteCalendarEvent(event.id);
        return { success: true, message: `Turno de ${nombre_cliente} cancelado.` };
      }

      case 'registrar_cobro': {
        const { nombre_cliente = 'Sin nombre', servicio, monto, metodo_pago } = args;
        const fecha = new Date().toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Salta' });
        const hora = new Date().toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Salta', hour: '2-digit', minute: '2-digit' });

        await appendSheetRow([fecha, hora, nombre_cliente, servicio, monto, metodo_pago]);
        return { success: true, message: 'Cobro registrado en el spreadsheet.' };
      }

      case 'consultar_ingresos': {
        const { periodo } = args;
        const summary = await getSheetSummary(periodo);
        return { success: true, ...summary };
      }

      default:
        return { success: false, message: `Herramienta desconocida: ${toolName}` };
    }
  } catch (err) {
    console.error(`Error en herramienta ${toolName}:`, err.message);
    return { success: false, message: `Error ejecutando ${toolName}: ${err.message}` };
  }
}

module.exports = { executeToolCall };
