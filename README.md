# Xped-X

Aplicativo privado para registrar y consultar procedimientos de contratación. Esta entrega incluye el formulario de inicio de sesión y la selección de entidad.

## Abrir el formulario

Sirva esta carpeta por HTTP local, por ejemplo con `py -m http.server 8000 --bind 127.0.0.1`, y abra `http://127.0.0.1:8000/`. El navegador necesita conexión a Supabase y a jsDelivr para cargar la versión fijada de Supabase JS. La URL y la clave publicable del proyecto se configuran en `conexion.js`.

## Habilitar una cuenta

1. Registre la entidad en `public.entidad`, con su RUC de 11 dígitos, nombre y siglas.
2. Cree o invite la cuenta por correo mediante Supabase Authentication.
3. Desde un entorno administrativo, utilice Supabase Auth Admin `updateUserById` para guardar los RUC asignados en el atributo `app_metadata.entidades_ruc` como una lista de cadenas. Conserve los demás atributos de la cuenta y solicite que el usuario vuelva a iniciar sesión después de un cambio de asignación.

La política por fila de `entidad` permite consultar solo las entidades asignadas. El directorio muestra los perfiles vinculados a la entidad seleccionada mediante `public.usuario_entidad`. Los expedientes y demás tablas conservan su acceso restringido hasta definir sus permisos. Los perfiles históricos importados y las cuentas de Supabase Auth se administran por separado.

## Base de datos

Las migraciones de esquema están en `supabase/migrations`. El archivo de Access, los registros importados y las credenciales se mantienen fuera de GitHub. La importación de registros se realizó en XpedienteDB como una operación de datos independiente.


## Gestionar entidades

Las cuentas con el atributo administrativo `app_metadata.admin_entidades` en `true` pueden abrir Entidades desde Xped-X. Use Nuevo y Agregar para registrar una entidad. Seleccione una fila para editar el nombre y las siglas o eliminarla si no tiene usuarios vinculados. El RUC es el identificador estable de una entidad.

## Gestionar usuarios

Las cuentas con `app_metadata.admin_usuarios` en `true` pueden abrir Gestionar usuarios. El formulario permite guardar, actualizar y eliminar perfiles del directorio. Seleccione una entidad por su nombre para guardar el RUC y actualizar el vínculo que usa el directorio. Las cuentas y contraseñas se administran en Supabase Auth.
