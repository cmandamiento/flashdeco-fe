// Generado a partir de contract.md. Las {{llaves}} se reemplazan al crear el PDF.
// Los datos del prestador no van aquí: los entrega el backend (ContractController).

export const CONTRACT_TEMPLATE = `# CONTRATO DE SERVICIOS DE EVENTOS

**Contrato N.º:** {{numero}}

**Fecha de emisión:** {{fecha_emision}}

El presente contrato se celebra entre:

**EL PRESTADOR:** {{prestador}}, identificado(a) con DNI N.º {{prestador_dni}}.

**EL CLIENTE:** {{cliente}}, identificado(a) con DNI N.º {{dni}}.

Ambas partes acuerdan las siguientes condiciones:

## 1. DATOS DEL EVENTO

- **Tipo de evento:** {{tipo_evento}}
- **Fecha:** {{fecha_evento}}
- **Lugar:** {{lugar}}
- **Horario:** {{horario}}
- **Temática:** {{tematica}}
- **Cantidad de invitados:** {{invitados}}

## 2. SERVICIOS CONTRATADOS

{{servicios}}

Los servicios adicionales serán cotizados por separado y deberán ser aprobados por EL CLIENTE.

## 3. CONDICIONES DE PAGO

- **Adelanto del 50%:** Para confirmar la contratación y reservar la fecha.
- **Saldo del 50%:** Hasta tres (3) días calendario antes del evento.

La reserva será efectiva una vez firmado el contrato y recibido el adelanto.

Los pagos se realizarán a los siguientes medios, todos a nombre de {{prestador}}:

- **Cuenta BCP en soles:** {{cuenta_bcp}}
- **Cuenta interbancaria (CCI):** {{cci}}
- **Yape:** {{yape}}

El incumplimiento de los pagos podrá ocasionar la suspensión o cancelación del servicio, previa comunicación y otorgamiento de un plazo razonable para regularizar el pago.

## 4. CAMBIOS, CANCELACIONES Y REPROGRAMACIONES

Los cambios podrán solicitarse hasta siete (7) días antes del evento. Las reprogramaciones deberán solicitarse preferentemente con quince (15) días de anticipación. Ambos estarán sujetos a disponibilidad, aprobación y posibles costos adicionales.

Si EL CLIENTE cancela el servicio por motivos de su responsabilidad, se aplicarán las siguientes penalidades:

{{tabla_penalidades}}

La penalidad se calcula sobre el monto total del contrato, no únicamente sobre el adelanto.

Si el dinero abonado supera la penalidad, se devolverá la diferencia. Si es inferior, EL CLIENTE deberá pagar el saldo correspondiente dentro de los cinco (5) días hábiles siguientes a la recepción del detalle de la penalidad.

Las penalidades buscan compensar la reserva de fecha, los trabajos realizados, los materiales adquiridos y los compromisos asumidos con proveedores. Su aplicación será proporcional y conforme a ley.

Las cancelaciones deberán comunicarse por escrito. Las devoluciones correspondientes se realizarán dentro de quince (15) días hábiles, salvo que la ley establezca un plazo menor.

## 5. CONDICIONES GENERALES

- EL PRESTADOR se compromete a cumplir con los servicios, calidad y horarios acordados.
- EL CLIENTE deberá facilitar el acceso y las condiciones necesarias para realizar el servicio.
- Los elementos decorativos y mobiliario son de uso temporal, salvo indicación contraria.
- EL CLIENTE asumirá los costos de reparación o reposición debidamente sustentados por daños o pérdidas atribuibles a él o a sus invitados.
- Las imágenes referenciales podrán presentar pequeñas variaciones que no afecten la calidad ni las características principales del servicio.
- Ante situaciones de fuerza mayor, ambas partes buscarán una reprogramación o una devolución conforme a los trabajos realizados, gastos no recuperables y legislación vigente.
- Si EL PRESTADOR cancela por motivos de su responsabilidad, devolverá los pagos correspondientes a los servicios no realizados, sin limitar los derechos del cliente.
- Cualquier cambio o acuerdo adicional deberá quedar registrado por escrito.

## 6. CONFORMIDAD Y ACEPTACIÓN

Ambas partes declaran haber leído y aceptado las condiciones del presente contrato, conforme a la legislación peruana.

{{firmas}}
`;
