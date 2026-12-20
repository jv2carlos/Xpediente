# Formularios de Xped-X

Al actualizar un registro existente desde cualquier formulario, conserva exactamente `datos.etapa_seleccion` y `datos.fecha_estado`, incluso si están vacíos o el expediente ya pasó a otra etapa.

Solo la creación efectiva de un registro nuevo en un formulario que inicia una etapa puede asignar el estado correspondiente y la fecha del día en America/Lima. Implementa esta decisión en la base de datos, en la misma transacción que crea el registro. Un reintento del alta sobre el mismo registro debe conservar el estado vigente. Los formularios de mantenimiento de catálogos conservan el estado del expediente.

Al implementar o modificar un formulario, prueba el alta y la edición por separado. Para la edición, usa un estado posterior y una fecha anterior al día de prueba y comprueba que ambos se conservan al guardar los cambios.

Para fechas de negocio nuevas usa el tipo PostgreSQL `date`. Muestra las fechas de negocio como `dd-mm-aaaa` mediante `fechaCorta` en formularios, grillas, impresiones y reportes. Conserva el valor ISO en consultas y guardados, y conserva la hora en marcas técnicas de auditoría y sesión.
