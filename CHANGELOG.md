# Changelog

## [1.4.0] - 2026-12-30

### Descargas

- En las descargas HLS compatibles, el MP4 se prepara mientras llegan las partes. Si la descarga se interrumpe, puede continuar desde el último punto guardado.
- El progreso y la velocidad de las descargas HLS se actualizan mientras llegan los datos. El 100 % solo aparece cuando el archivo está disponible en su carpeta de destino.
- Si una descarga HLS se detiene por falta de espacio, aparece un aviso que indica el motivo.

### Interfaz

- Al hacer clic derecho sobre texto seleccionado en un campo editable, la selección se conserva para poder copiarla desde el menú contextual.

## [1.3.9] - 2026-12-12

### Catálogo

- **Horarios** muestra las horas en una columna junto a la agenda y destaca la próxima emisión. Los estados aparecen debajo de cada título y las portadas se ajustan al ancho disponible.
- La agenda muestra la fecha y el total de emisiones del día seleccionado. El botón **Actualizar programación** queda junto al título de la vista.
- Al redimensionar la ventana en catálogos con muchos resultados, la cuadrícula conserva la posición de lectura aunque cambie el número de columnas.
- En **Inicio** y Catálogo, las portadas aparecen completas cuando terminan de cargar, sin mostrarse por franjas.
- En AnimeAV1, la ficha recupera el título desde el enlace al anime aunque el identificador contenga caracteres especiales.

## [1.3.8] - 2026-12-08

### Catálogo

- En **Detalles**, la lista y las miniaturas marcan los episodios que ya están guardados en la librería. El contador corresponde al idioma elegido.
- **Inicio**, **Horarios**, Catálogo y Detalles indican el motivo cuando falla una consulta al proveedor y conservan el contenido que ya estaba visible. Si AnimeAV1 o JkAnime pide esperar, el aviso muestra cuánto falta para poder reintentar.
- Si falla la carga de más resultados, Catálogo permite reintentar sin mostrar el aviso de fin del catálogo.
- En JkAnime, la vista **Lista** de Detalles deja de solicitar miniaturas mientras se recorren los episodios.

### Búsqueda

- El buscador de **Inicio** muestra sugerencias desde el primer carácter en AnimeAV1 y JkAnime.
- Al pulsar **Enter** sin elegir una sugerencia, la búsqueda continúa en Catálogo con el texto escrito. Si se selecciona una sugerencia con las flechas, Enter abre su ficha.

### Descargas

- Si el proveedor falla al buscar los enlaces de un episodio, la cola muestra el motivo en lugar de indicar que no hay servidores disponibles.

### Librería

- El **Escáner** y la revisión de metadatos indican el motivo si falla la consulta al proveedor y muestran el tiempo restante si hay que esperar antes de reintentar.

### Interfaz

- **Tab** y **Mayús+Tab** omiten el selector de proveedor de la barra lateral. El selector sigue disponible con un clic.

## [1.3.7] - 2026-11-29

### Descargas

- Cuando se libera un cupo en un servidor, el siguiente episodio que esperaba ese cupo puede empezar de inmediato.
- Las descargas HLS pueden empezar a recibir partes del vídeo sin esperar a que termine de llegar el archivo de inicio. Al reanudar, la aplicación comprueba varias partes guardadas a la vez para recuperar el progreso.
- En **Detalles**, el botón de descarga muestra «Añadiendo…» mientras se incorporan los episodios a la cola y evita que se repita la solicitud.

### Catálogo

- En **Seleccionar rango**, el cursor de texto ya no aparece sobre los rótulos «Desde» y «Hasta».

## [1.3.6] - 2026-11-25

### Catálogo

- La barra de episodios de **Detalles** reúne los botones para cambiar al instante entre miniaturas y lista, sin pasar por Ajustes ni usar el menú contextual.
- Al filtrar los episodios, la ficha indica cuántos de los seleccionados quedan fuera del filtro.
- El botón del proveedor mantiene su posición mientras se consulta AniList, y el banner aparece de forma gradual cuando termina de cargar.
- En **Horarios**, los episodios de un mismo bloque comparten la hora del encabezado, sin repetirla en cada fila.

### Librería

- Cada episodio descargado tiene un botón para consultar los detalles del archivo sin abrir el menú contextual.
- Al ver todas las ubicaciones de la librería, **Abrir carpeta principal** aclara qué carpeta se abrirá.
- El **Escáner** destaca la acción de vincular en las carpetas pendientes y separa los filtros de ubicación y estado del vínculo.

### Historial

- El **Historial** usa tarjetas en ventanas más estrechas y reserva la tabla para las más anchas.
- Las acciones para expandir o contraer todos los grupos aparecen solo cuando hay grupos a los que se pueden aplicar.

### Búsqueda

- Los filtros del **Catálogo** separan los criterios de búsqueda de las opciones para ordenar los resultados.
- Los resultados de **Inicio** muestran hasta dos líneas del título y solo indican la categoría si el proveedor la publica.

### Ajustes

- **Guardar cambios** y **Descartar cambios** quedan juntos al pie de la vista. El aviso indica si hay cambios pendientes, si se están guardando o si es necesario corregir el color de acento.
- La navegación de Ajustes se adapta al ancho disponible y mantiene visible la sección seleccionada.
- En **Apariencia y UI**, la vista previa muestra el tema y el acento en un ejemplo de descarga. El acento sugerido sigue el tema seleccionado y solo se aplica al elegirlo.
- En **Notificaciones**, la maqueta muestra la alerta en la zona seleccionada antes de guardar.
- Al elegir una tecla reservada para el atajo de búsqueda, el aviso aparece junto al campo.
- En **Registros**, la acción para eliminar sesiones indica qué se va a borrar y el filtro de respaldos avisa si no encuentra ninguno.

### Interfaz

- La barra lateral compacta muestra el nombre de cada sección al pasar el puntero sobre su icono.
- Los acentos muy oscuros se aclaran en la interfaz para distinguir mejor los controles, sin modificar el color guardado.

## [1.3.5] - 2026-11-24

### General

- La ventana principal puede abrirse aunque el catálogo y la librería sigan cargando.

### Catálogo

- En AnimeAV1, al elegir **DUB**, la ficha comprueba el doblaje de todos los episodios sin tener que recorrer la lista. El contador indica cuántos se han comprobado.
- En modo DUB, la ficha avisa si aún hay episodios por comprobar al intentar seleccionar todos los visibles o un rango.
- La ficha muestra los datos del anime y sus episodios aunque la información de AniList todavía no haya llegado.
- Si falla una actualización manual de **Inicio** u **Horarios**, aparece un aviso y el contenido anterior sigue a la vista.
- Inicio, Horarios y Catálogo dan prioridad a las portadas visibles. Las demás se van cargando al desplazarse.
- La lista de episodios muestra el número en lugar de la miniatura. En las tarjetas estrechas, la marca de selección queda en una esquina.

### Ajustes

- En **Archivos y carpetas**, el texto de las vistas previas de nombres ya no se puede seleccionar por accidente.

## [1.3.4] - 2026-11-22

### Descargas

- La nueva opción **Eliminar carpeta vacía al cancelar** permite elegir si se conserva la carpeta, sin afectar la limpieza de archivos temporales.
- El indicador de velocidad mantiene las cifras alineadas para reducir los saltos al cambiar el valor mostrado.

### Ajustes

- Las secciones se distinguen con un fondo más discreto, y el consejo de búsqueda deja de ocupar espacio en la barra lateral.

### Interfaz

- El texto seleccionado usa un resaltado neutro en toda la aplicación y respeta los colores del sistema en modo de alto contraste.

## [1.3.3] - 2026-11-21

### Catálogo

- **Horarios** distingue la falta de conexión de un error del proveedor y permite volver a intentar la consulta.
- La programación ya cargada sigue visible si falla la actualización de los horarios.

### Ajustes

- **Apariencia** permite previsualizar el tema y el color de acento juntos sin cambiar la interfaz hasta guardar.
- El modo adaptativo se configura junto a las conexiones manuales, con un apartado desplegable para elegir los servidores.
- Las opciones de reintento y recuperación de descargas quedan a la vista, y las ayudas de Descargas se pueden consultar con el teclado.
- **Notificaciones** separa los eventos, la posición de los avisos internos y las opciones de sonido.
- Al desactivar los sonidos, sus controles dejan de responder también al teclado, y los avisos desactivados no permiten ajustar su volumen.
- **Almacenamiento** distingue el uso de cada disco del espacio ocupado por OmniAnime, y Registros reúne el filtro y las acciones en una misma barra.

### Librería

- Las herramientas de renombrado masivo se agrupan en un apartado desplegable dentro de los ajustes de Descargas.

## [1.3.2] - 2026-11-18

### Librería

- El **Escáner** permite actualizar los datos y las imágenes de una carpeta vinculada sin renombrarla ni modificar los vídeos.
- Al vincular una carpeta, se puede buscar por título o enlace del proveedor y revisar la ficha elegida antes de guardarla.
- El renombrado individual muestra el nombre final y comprueba que el destino esté libre antes de habilitar la confirmación.
- El renombrado masivo permite omitir carpetas o usar un título de respaldo cuando el título elegido no está disponible.
- Los diálogos de renombrado permiten revisar el vínculo de AniList y consultar los títulos largos sin que se corten en la lista.

### Búsqueda

- El buscador de **Inicio** acepta enlaces directos a fichas de anime del proveedor seleccionado.
- Los errores del proveedor se distinguen de las búsquedas sin resultados y ofrecen la opción **Reintentar**.

### Catálogo

- El diálogo de AniList muestra el vínculo actual y permite buscar otra ficha por título, enlace o identificador.
- Al guardar un vínculo de AniList desde una ficha, se puede revisar la actualización de las carpetas locales asociadas.

### Descargas

- Al añadir episodios a una carpeta existente, se conservan su vínculo y su imagen de AniList si el servicio no responde.

### Actualizaciones

- Las negritas del texto de las notas de versión se muestran con un tamaño más discreto en el aviso de actualización.

## [1.3.1] - 2026-11-17

### Descargas

- La cancelación limpia únicamente los temporales propios y retira las carpetas vacías, conservando los vídeos terminados, los archivos ajenos y las carpetas en uso.
- El aviso de cancelación indica si la carpeta se eliminó, se conservó o si no pudo completarse la limpieza.
- **Abrir carpeta** utiliza únicamente el destino guardado de la descarga y avisa si no está disponible, sin abrir otra carpeta por error.

### Librería

- El menú de cada carpeta incorpora **Eliminar carpeta**, con confirmación antes de borrar todo su contenido, incluidos los episodios descargados.
- El escaneo deja de eliminar carpetas sin episodios y archivos temporales que podrían seguir siendo necesarios.
- Al borrar el último episodio, se conserva la carpeta si todavía contiene otros archivos.

### Interfaz

- Inicio, Catálogo, Horarios y Librería dejan de repetir la animación de entrada de los elementos al volver a la misma sección.

## [1.3.0] - 2026-11-14

### Catálogo

- Las colecciones grandes se presentan por tramos al desplazarse, conservando la navegación con teclado y la adaptación al tamaño de la ventana.
- La disponibilidad DUB se comprueba automáticamente para los episodios mostrados, con un indicador continuo y la opción de reintentar las comprobaciones fallidas.
- Los episodios sin DUB, sin servidor compatible o con errores se distinguen mediante iconos, con explicaciones para los problemas de compatibilidad y comprobación.

### Librería

- El escaneo conserva los resultados de las demás carpetas y ubicaciones cuando alguna no se puede leer.
- El **Escáner** mantiene su distribución durante toda la carga y muestra las carpetas sin saltos entre los indicadores y el contenido.
- El renombrado masivo de archivos y carpetas incorpora una revisión con búsqueda, filtros y selección de las carpetas que se incluirán.
- Los resultados muestran los cambios aplicados y las incidencias por carpeta, y distinguen las operaciones no iniciadas de aquellas cuyo resultado no pudo confirmarse.

### Interfaz

- El selector de proveedor ajusta sus márgenes y el indicador de selección para integrarse mejor en la barra lateral.
- El cursor de escritura adopta el color del texto y el rótulo de número inicial deja de mostrar un cursor de selección.

## [1.2.9] - 2026-11-05

### Interfaz

- Los pósters renuevan su presentación con títulos y datos alineados, un degradado integrado y colores adaptados al tema seleccionado.
- Las acciones de los pósters aparecen sin desplazar el título y permanecen visibles en pantallas táctiles.
- La barra lateral separa las secciones de exploración y gestión para facilitar la navegación.
- Los campos de búsqueda y los diálogos de renombrado y renumeración utilizan un resaltado neutro al escribir.

### Catálogo

- La cabecera de **Inicio** sitúa el buscador junto al título cuando hay espacio y debajo en ventanas más estrechas.

## [1.2.8] - 2026-10-30

### Librería

- El **Escáner** incorpora búsqueda de carpetas y filtros por estado del vínculo, con un recuento de carpetas vinculadas y pendientes.
- La nueva distribución reúne la lista de carpetas y un panel con sus datos, proveedor y acciones de vinculación.

### Descargas

- Las descargas con varias conexiones rechazan las partes incompletas o incorrectas para evitar que se den por terminados archivos dañados.
- La cancelación espera al cierre de los archivos antes de limpiarlos o iniciar otro intento sobre el mismo episodio.
- Los detalles por episodio se cargan al abrir su panel, en lugar de hacerlo para todas las tarjetas desde el inicio.

### Historial

- Los resultados se actualizan al volver a la vista, incluidas las descargas que terminaron mientras se consultaba otra sección.
- Los detalles de episodios e intentos anteriores se cargan al desplegar cada grupo, tanto en la tabla como en las tarjetas.

### Interfaz

- Las vistas muestran un indicador mientras se abren, en lugar de dejar el panel vacío durante la carga.
- Los pósters dejan de arrastrarse accidentalmente al mantener pulsado el ratón sobre ellos.

## [1.2.7] - 2026-10-25

### Descargas

- Las tarjetas permiten consultar el motivo de todos los episodios fallidos, incluso mientras continúa la descarga del resto.
- Los paneles de episodios y errores incorporan un botón de cierre y permiten desplazarse con el teclado.
- Los avisos aparecen dentro de la aplicación cuando está activa y como notificaciones del sistema en segundo plano, sin duplicar sonidos.
- El encolado evita solicitudes repetidas mientras se procesa y avisa cuando el resultado todavía no se ha confirmado.
- Cancelar una descarga que ya ha terminado o se ha cancelado deja de mostrar un error innecesario.

### Catálogo

- La selección por rango mantiene abierto el diálogo cuando los números no son válidos y muestra el problema junto a los campos.

### Búsqueda

- Las búsquedas sin resultados al vincular carpetas o consultar AniList dejan de mostrar avisos de error adicionales.

### Interfaz

- Las notificaciones mejoran su legibilidad, amplían el botón de cierre y permiten utilizar el teclado sin activar los atajos de navegación.
- Los avisos de carga y error se conservan cuando llegan nuevas notificaciones, con más tiempo para leer los errores.

### Ajustes

- Los cambios de sonido y preferencias de avisos descartan las reproducciones pendientes para evitar sonidos que ya no corresponden.
- La limpieza de archivos y la exportación del diagnóstico avisan si el resultado tarda en confirmarse, sin mantener indefinidamente el mensaje de carga.
- Los registros vacíos y las limpiezas sin archivos que eliminar se comunican como información, no como errores.

### Actualizaciones

- Los avisos de una misma actualización dejan de repetir sonidos y respetan la preferencia de mensajes automáticos del sistema.

## [1.2.6] - 2026-10-24

### Catálogo

- Inicio y Horarios conservan el contenido durante la actualización manual y muestran un aviso si no se puede completar.
- Los controles de actualización se sitúan junto al resumen de episodios y al selector de días, con una indicación de actividad más clara.
- Las fichas permiten reintentar las consultas fallidas de AniList sin confundir los problemas de conexión con la ausencia de coincidencias.
- Los vínculos de AniList se conservan ante fallos temporales y se reconocen aunque la entrada no tenga imagen de cabecera ni estudio.

### Búsqueda

- La búsqueda para vincular con AniList distingue los fallos de consulta de los resultados vacíos y permite repetir la misma búsqueda.

### Interfaz

- Las cabeceras, textos y controles presentan un diseño más uniforme, con mayor legibilidad y menos adornos.
- Los diálogos muestran títulos largos sin recortarlos y distinguen mejor las acciones informativas, las advertencias y las operaciones de borrado.

### Ajustes

- La aplicación recuerda la última pestaña abierta durante la sesión y la recupera al volver a Ajustes, siempre desde el inicio de su contenido.
- El selector de sonidos indica cuándo se está abriendo y permite reintentar si no se puede cargar.
- Las secciones reorganizan sus controles y se adaptan mejor al espacio disponible, con menos recuadros y una lectura más clara.
- Las carpetas de descarga muestran su nombre y permiten consultar la ruta completa al pasar el cursor.
- Los controles gestionados por conexiones adaptativas comparten un aviso que aclara que se conservan los valores manuales.

### Librería

- Las vistas previas de renombrado y renumeración muestran los nombres largos en varias líneas y permiten seleccionar su texto.
- Las herramientas de renombrado de archivos y carpetas indican cuándo se están abriendo y permiten reintentar si no se pueden cargar.

### Actualizaciones

- El aviso de actualización mejora la distribución de sus botones y mantiene estable el tamaño del botón durante la descarga.
- El acceso **Actualizar** de la barra lateral amplía su zona de pulsación y se resalta al pasar el cursor.

### Historial

- Las tarjetas compactan su espaciado y alinean el resumen de episodios y las acciones con el título para facilitar la lectura.

## [1.2.5] - 2026-10-20

### Catálogo

- Los episodios con numeración decimal conservan su número en las fichas, miniaturas y horarios, sin confundirse con episodios enteros.
- El filtro y la selección por rango de episodios admiten números decimales.
- La aplicación recuerda durante la sesión la última ficha abierta de cada proveedor y la recupera al volver a esa fuente.

### Descargas

- Los episodios con numeración decimal se pueden descargar, pausar, reanudar y cancelar sin perder su número ni su progreso guardado.
- Los avisos de inicio, finalización y error de descarga dejan de repetir notificaciones y sonidos para un mismo aviso.

### Librería

- El reconocimiento y el renombrado de archivos conservan la numeración decimal de los episodios.

## [1.2.4] - 2026-10-18

### Descargas

- Las tarjetas reúnen el estado, el servidor y el acceso al progreso por episodio en un resumen más compacto.

### Búsqueda

- El catálogo mantiene los resultados visibles mientras actualiza los filtros e indica cuándo está consultando los nuevos resultados.

### Interfaz

- Las vistas recuperan la posición de desplazamiento al regresar, incluso cuando el contenido tarda en cargar.
- La navegación entre vistas con las flechas del teclado incluye ahora **Horarios**.
- Las transiciones de controles, filtros y estados de carga presentan tiempos más uniformes.

### Ajustes

- La importación de la configuración recupera los atajos de teclado guardados.
- Las preferencias de registros se conservan al reiniciar y se recuperan desde configuraciones anteriores.
- Las listas de carpetas y servidores muestran movimientos más suaves al cambiar su orden.
- Los avisos sonoros incorporan inicios y finales más suaves para reducir los cortes bruscos entre sonidos.
- Las pruebas de sonido respetan el paquete seleccionado, sin reproducir sonidos personalizados de otro paquete.

## [1.2.3] - 2026-10-17

### Librería

- La ficha renueva su cabecera y presenta los episodios en una cuadrícula que se adapta al espacio disponible.
- El menú de cada episodio permite consultar el nombre del archivo y su tamaño.
- Las carpetas con descargas en curso quedan protegidas frente a cambios que puedan interferir con ellas.
- El renombrado y la renumeración comprueban que los archivos no hayan cambiado desde la vista previa antes de aplicar los cambios.
- Los diálogos de gestión permanecen abiertos si una operación falla y muestran el problema para facilitar su revisión.

### Actualizaciones

- El aviso **Actualizar** de la barra lateral renueva su diseño y muestra la versión disponible con mayor claridad.

## [1.2.2] - 2026-10-15

### Descargas

- AnimeAV1 permite elegir entre episodios subtitulados y doblados, con comprobación de disponibilidad del doblaje por episodio.
- Las descargas dobladas se guardan en carpetas separadas y conservan su idioma en la librería y el historial.
- La cola reorganiza sus controles y permite ajustar la altura de la lista de episodios.
- El estado **Preparando archivo** distingue la preparación final de la descarga y evita mostrar el 100 % antes de completarse.

### Historial

- El resumen distingue los episodios completados, fallidos, cancelados y sin iniciar, con una distribución que se adapta mejor al espacio disponible.
- El detalle identifica los intentos anteriores sin alterar el resultado más reciente de cada episodio.
- La carga se indica sin sustituir de inmediato el contenido por una pantalla de espera.

### Interfaz

- Las vistas sin contenido presentan mensajes y acciones más uniformes, con una animación discreta en sus iconos.
- La barra de selección de episodios mantiene estables el contador y el botón de descarga al cambiar la selección.
- La información secundaria utiliza separadores más claros en descargas, historial, librería, escáner y vistas previas de renombrado.
- La ficha de Jkanime muestra los idiomas publicados por el proveedor cuando están disponibles.

## [1.2.1] - 2026-10-13

### Ajustes

- El color de acento incorpora un selector con cuentagotas.
- Las vistas previas de renombrado de la librería muestran pósters y comparaciones de los nombres.

### Librería

- El escáner protege los vínculos de las carpetas según el proveedor activo.

### Interfaz

- Los resultados de vinculación con AniList presentan una lectura más clara y mejoras de foco y color.
- El botón de actualización del menú lateral presenta ajustes visuales.

## [1.2.0] - 2026-10-08

### Interfaz

- Las vistas, fichas y estados de carga presentan transiciones más uniformes y suaves.
- Los elementos de las listas aparecen de forma escalonada, con movimientos más discretos.

### Búsqueda

- Los filtros del catálogo se conservan al cambiar de proveedor.

### Librería

- Los detalles de cada carpeta muestran información ampliada y controles más claros.

### Historial

- La información secundaria de las descargas se oculta inicialmente para facilitar la lectura.

### Ajustes

- La dirección **/settings** abre directamente la pestaña predeterminada.

### General

- La ficha permite vincular manualmente un anime con AniList y mejorar la asociación de títulos.

## [1.1.7] - 2026-10-06

### Catálogo

- Los pósters de la programación semanal de **Horarios** se muestran más grandes en la vista de lista.

### Interfaz

- El botón para mostrar la sinopsis completa en la ficha aparece únicamente cuando el texto queda cortado.
- El contenido ya no se mueve de lado al aparecer o desaparecer la barra de desplazamiento.

### Actualizaciones

- El texto de las novedades se lee mejor en el aviso de actualización.

## [1.1.6] - 2026-10-06

### Descargas

- El servidor **HLS** vuelve a estar disponible en AnimeAV1 y se intenta primero por defecto.

### Catálogo

- Las emisiones concluidas ya no aparecen en la programación semanal de **Horarios**.
- La vista de Horarios se simplifica y se muestra siempre en lista, sin alternar con tarjetas.

## [1.1.5] - 2026-10-06

### Historial

- La lista de descargas vuelve a mostrarse al abrir la vista.

### Interfaz

- Las miniaturas de los episodios de Jkanime vuelven a mostrarse en la ficha de anime.
- Los menús y ventanas emergentes se cierran al cambiar de una vista a otra.

## [1.1.4] - 2026-10-06

### Descargas

- El nombre de la carpeta de descarga utiliza por defecto el título del proveedor.
- Las **Conexiones adaptativas** ajustan mejor su elección con el uso y revisan periódicamente la conexión preferida.

### Librería

- El escaneo y los renombrados de la librería conservan el proveedor, el póster y la imagen de cada carpeta.

### Catálogo

- La programación semanal de **Horarios** se agrupa por franjas horarias.

### Ajustes

- Los textos de las pestañas se aclaran para que se entiendan mejor.
- La pestaña **Descargas** se muestra por bloques y con una entrada suave, sin saltos.
- Las opciones de las **Conexiones adaptativas** se reorganizan dentro de esa pestaña.

### Interfaz

- La barra de título recupera el logo de la aplicación.
- El selector de fuentes muestra el icono de cada proveedor y responde sin espera.
- Las cargas anticipan la forma del contenido real, con menos saltos al aparecer el resultado.
- Los cambios de una zona ya no refrescan las demás, y la aplicación responde con más fluidez.
- La vinculación con **AniList** reconoce más variaciones del título del anime.
- La imagen superior de la ficha se muestra con más frecuencia y se recupera sola ante fallos pasajeros.

### General

- Los avisos suenan aunque la aplicación esté minimizada o en segundo plano.
- La aplicación comprueba sus datos al arrancar y guarda una copia de respaldo si detecta daños.

## [1.1.3] - 2026-10-03

### Descargas

- El nombre de la carpeta de descarga se elige entre los títulos de AniList o del proveedor en Ajustes → Descargas, con vista previa.
- Si dos animes comparten nombre, la carpeta se distingue con el año o un número.
- Las **Conexiones adaptativas** se activan por servidor (MediaFire, MP4Upload y Voe); el resto utiliza sus conexiones manuales.
- Las descargas de **Mega** se realizan en una sola conexión continua, sin dividir el archivo en partes.
- Los **Registros** detallan cómo se ajustan las conexiones adaptativas durante cada descarga.

### Librería

- Desde Ajustes → Descargas, **Renombrar carpetas de la librería** y **Renombrar archivos de la librería** renombran en bloque lo ya descargado, con selección y vista previa.
- El renombrado retroactivo automático ya no se aplica: lo existente solo cambia de nombre cuando se pide.
- En la ficha de la librería, el menú incorpora **Cambiar nombre de la carpeta**, con los nombres conocidos del anime o uno propio.

### Interfaz

- Los campos de texto y controles de formulario se muestran uniformes, con el foco resaltado dentro del propio campo.

### Actualizaciones

- Las novedades de la actualización admiten enlaces que se abren en el navegador del sistema y texto en código.
- Cuando la versión nueva no incluye novedades, el aviso ofrece un enlace a la release en GitHub.

## [1.1.2] - 2026-10-01

### Catálogo

- La nueva sección **Horarios** reúne la programación semanal de emisión del proveedor activo, agrupada por días.
- La programación se puede ver en lista o en cuadrícula.
- Cada emisión indica su hora y si está emitida, retrasada o concluida.

### Descargas

- Los episodios encolados desde una ficha descargan con el proveedor de esa ficha, aunque el proveedor activo cambie después.
- El orden por defecto de servidores de Jkanime sitúa **Voe** en segundo lugar.
- En la cola, el título de cada elemento se ajusta al ancho de su nombre.

### Ajustes

- Los mensajes de error que se muestran en **Registros** ya no incluyen rutas de archivos ni direcciones web.

### Interfaz

- El banner de la ficha y de la librería se funde con el contenido en un degradado más suave.

### Actualizaciones

- El aviso de actualización compara la versión instalada con la nueva que se va a instalar.
- Las novedades muestran solo las de la versión nueva, con un fundido inferior cuando quedan por leer.

## [1.1.1] - 2026-09-29

### Descargas

- El servidor **Voe** se suma a los servidores disponibles para descargar.
- Las descargas incorporan las **Conexiones adaptativas** (Ajustes → Descargas) para ajustar las conexiones de cada episodio según su rendimiento.
- El orden de prioridad de los servidores se elige por proveedor arrastrándolos en Ajustes → Descargas y solo se aplica a los intentos siguientes.

### Librería

- La librería permite ordenar el listado por recientes, orden alfabético o número de episodios junto a la búsqueda.
- El clic derecho sobre una carpeta abre un menú con acceso directo a sus **Detalles**.

### Catálogo

- El inicio de Jkanime se organiza en secciones **Anime**, **Donghua** y **OVAs**, con sus filtros y una barra fija.

### Ajustes

- El arrastre de carpetas y servidores comparte un único gesto en toda la configuración.
- Las tarjetas de las pestañas de ajustes se muestran sin brillo superior y con etiquetas más compactas.

### Interfaz

- La fila **Fuente** de la ficha enlaza con **AniList** mediante un icono dedicado que abre la página en el navegador.
- La bandeja del sistema utiliza un icono propio e incluye un menú para mostrar u ocultar la ventana, con la versión de la aplicación.

## [1.1.0] - 2026-09-22

### Ajustes

- Los avisos incorporan los paquetes de sonido **Sala**, **Digital**, **Suave** y **Personalizado**.
- La opción Personalizado permite asignar un sonido distinto a cada tipo de aviso, del catálogo o propio con recorte.

### Interfaz

- Las búsquedas muestran el resaltado ceñido al campo y conservan el cursor al limpiar.
- El teclado ya no deja resaltados residuales: **Escape** solo cierra diálogos o suelta el campo de texto.
- Los controles de ventana y el selector de fuente funcionan solo con ratón.

### General

- El icono de la aplicación presenta un redondeo más suave en Windows.

## [1.0.10] - 2026-09-21

### Interfaz

- Los temas renuevan su paleta con tonos cálidos y tipografías integradas que funcionan sin conexión, e incorporan el nuevo tema **Tinta** de tonos fríos con acento rojo; los titulares utilizan la tipografía de cada tema con un espaciado más compacto, y los estados activo y de paso utilizan tonos neutros del tema.
- La imagen superior de la ficha y de la carpeta crece hasta cubrir el póster en ventanas bajas y se atenúa de forma continua al desplazarse, con separadores verticales en los resúmenes y sombras de texto simplificadas para una lectura más clara.
- La pantalla inicial presenta un acabado mate en tonos cálidos, con el nombre en un solo tono marfil y la barra de progreso en ámbar, sin brillos ni animaciones de destello.

### Ajustes

- La pestaña **Apariencia** renueva sus opciones: cuatro temas con descripciones actualizadas, paleta rápida de cinco tonos cálidos y botón **Sugerido** que aplica el acento recomendado del tema guardado; cambiar de tema ya no modifica el color de acento elegido.
- Los avisos de almacenamiento y de gestión de archivos utilizan los colores del tema activo, con separadores verticales en los resúmenes de espacio.

### General

- El icono de la aplicación renueva su imagen, visible en el acceso directo, la barra de tareas y el instalador.

## [1.0.9] - 2026-09-20

### Descargas

- La cola muestra la velocidad actual de cada descarga en curso.
- Al pulsar **Saltar servidor**, la tarjeta y el episodio muestran **Cambiando servidor…** hasta completar el cambio.
- **Saltar servidor** solo afecta al elemento en curso, sin alterar el resto de la cola.
- **Mega: conexiones por archivo** permite ajustar el paralelismo de cada archivo entre **1 y 8**.

### Ajustes

- Los textos de todos los apartados utilizan explicaciones más claras y directas.
- En **Registros**, la vista muestra una tabla de sesiones de más reciente a más antigua con las opciones **Todas y Respaldos**.
- En **Registros**, cada fichero se abre en un diálogo con lo más reciente primero y aviso cuando se alcanza el límite.
- En **Registros**, los ficheros se seleccionan y se eliminan por fichero, manteniendo protegida la sesión en curso.
- En **Registros**, el tamaño de página se elige entre **5 y 20** y la sesión actual se puede copiar con aviso cuando se recorta.
- En **Registros**, la exportación incluye siempre todas las sesiones.

### Interfaz

- Los botones de minimizar, maximizar y cerrar utilizan esquinas suaves de estilo nativo con aire al borde.

## [1.0.8] - 2026-09-15

### Interfaz

- la ficha muestra el estudio solo cuando se identifica bien; si no, la fila se oculta en vez de poner desconocido.
- la ficha ya no se queda cargando si la imagen tarda: espera como mucho **2** segundos y luego muestra el contenido.
- los botones de minimizar, maximizar y cerrar tienen acabado en pastilla y dejan aire al borde para no pisar la barra de scroll.
- avisos con textos más claros en el inicio, el catálogo y la ficha cuando no hay conexión o no hay resultados.

### Ajustes

- en **Registros**, la vista abre por defecto en **Sesión actual** y puedes cambiar a **Todas las sesiones** cuando quieras ver más.
- en **Registros**, lo más reciente sale primero y las entradas se agrupan por sesión con su fecha.
- en **Registros**, ya se puede borrar cualquier entrada antigua sin esperar un día; la sesión actual sigue protegida.
- en **Registros**, se conservan hasta **50** sesiones (unos 200 MB como máximo).
- en **Descargas**, **Conexiones por archivo** ahora va por separado para **MediaFire** y **MP4Upload**.

## [1.0.7] - 2026-09-13

### Interfaz

- la ficha muestra una imagen panorámica superior cuando está disponible, que llega hasta el borde de la ventana con un acabado suave; si no hay imagen, queda en plano como antes.
- los textos de la ficha (título alternativo, datos y géneros) llevan sombra para seguir leyéndose sobre la imagen.
- las fichas abren más rápido al pulsar un póster desde el inicio, el catálogo, la franquicia u otras vistas.
- la barra de scroll de la ficha ya no deja ver la imagen por detrás al bajar.
- en la ficha, las listas de episodios que caben en pantalla ya no dejan un hueco vacío por el que se pueda seguir bajando.
- la barra lateral, las cabeceras de las vistas y los ajustes usan separadores más tenues, sin líneas marcadas.

### Descargas

- los títulos largos de la cola se recortan con un fundido solo cuando no caben; si caben, se ven completos.
- HLS ahora ensambla en una pasada: menos espera al llegar al 100%, con progreso real hasta el final y aviso **Ensamblando** mientras termina.

### Librería

- las carpetas guardan la imagen panorámica de AniList cuando vincula bien; si no, quedan sin banner en vez de reutilizar el póster.
- el banner de una carpeta también llega hasta el borde superior de la ventana, con el mismo acabado que la ficha.
- al abrir una carpeta, los marcadores de carga muestran tantos huecos como episodios hay, en vez de seis fijos.

### Ajustes

- en **Registros**, el contador muestra cuántas entradas hay seleccionadas para borrar en vez de cuántas hay cargadas.

### General

- la app ya solo incluye **ffmpeg** (sin ffprobe): menos piezas instaladas y menos avisos de antivirus; las miniaturas se siguen generando con normalidad.

## [1.0.6] - 2026-09-12

### Descargas

- el Detalle por episodio ya no despliega toda la lista: abre con **3** episodios a la vista y su barra inferior permite ver más o menos de uno en uno, hasta **7** a la vez.

### Ajustes

- en **Registros**, al seleccionar entradas para borrar, las duplicadas idénticas se marcan y se borran juntas, y el diálogo indica las filas afectadas.

### Librería

- las miniaturas de los episodios se generan de forma más fiable.

### Búsqueda

- sin conexión, el buscador avisa de que no pudo buscar en vez de decir que no hay resultados.

### Interfaz

- sin conexión, el inicio, el catálogo y la ficha muestran el aviso **Sin conexión** con **Reintentar** en vez de aparecer vacíos o como si no hubiera resultados.

## [1.0.5] - 2026-09-11

### Descargas

- HLS ahora usa motor propio: descargas más rápidas y retoma los fragmentos donde quedaron al pausar y seguir.
- MediaFire y MP4Upload también reanudan donde quedaron en vez de empezar de cero.
- al reanudar, la barra muestra el progreso real desde el inicio en vez de quedarse quieta.

### Ajustes

- nueva pestaña **Registros**: visor del registro con filtros por nivel, módulo y texto, entradas largas plegables, borrado de entradas de hace más de 1 día y botones para **mostrar el archivo** o exportar el diagnóstico.
- nuevos ajustes **Registro detallado** (guarda trazas de proveedores y reintentos al diagnosticar un fallo) y **Nivel mínimo** (elige cuánto detalle se guarda).
- nuevo ajuste **Segmentos HLS en paralelo** (de **4** a **16**, recomendado: **10**) en Concurrencia.
- desaparecen el botón **Actualizar yt-dlp** y el ajuste **Timeout de red** (sin efecto): ya no hacen falta.

## [1.0.4] - 2026-09-10

### Descargas

- el servidor PDrain ya no aparece en la lista porque AnimeAV1 dejó de ofrecerlo.
- MP4Upload ahora descarga en directo y en partes en paralelo, igual que MediaFire: más velocidad y progreso real por episodio.
- Mega ahora reintenta los cortes y reanuda las pausas donde quedaron, sin empezar de cero.

### Interfaz

- el botón de pausa y la insignia **Parcial** del historial usan el tono neutro, sin naranja.

### Ajustes

- **Conexiones por archivo** llega hasta **8** (recomendado: **4**) y vale para MediaFire y MP4Upload; el desplegable ya no se corta con el texto largo.

## [1.0.3] - 2026-09-09

### Interfaz

- el aviso de actualización es más grande y presenta las novedades agrupadas por tema, con negritas y viñetas.
- la pausa y la cola usan tonos neutros en insignias, barras y textos; el naranja queda solo para los avisos.

### Descargas

- el Detalle por episodio se ajusta a su contenido y ya no deja hueco vacío con pocas descargas.

## [1.0.2] - 2026-09-09

### Actualizaciones

- las novedades ahora se muestran en texto limpio, sin código.
- el progreso de descarga muestra el porcentaje en números enteros.
- la actualización solo se instala al pulsar **Reiniciar para instalar**; cerrar la app ya no la instala sola.
- el aviso de la barra lateral ahora se distingue como botón azul.

### Librería

- al reordenar o renombrar episodios, las miniaturas siguen a su episodio al momento, sin salir y volver a entrar.
- en JkAnime, los animes largos (p. ej. One Piece) ya muestran miniatura en los episodios de la cola al bajar hasta ellos.

### Ajustes

- las carpetas ahora se pueden reordenar también con los botones **Subir** y **Bajar**, manejables por teclado.

### Interfaz

- la lista de episodios de Detalles ya no salta al hacer scroll en listas largas.

## [1.0.1] - 2026-09-08

### Interfaz

- el botón **Volver** de Detalles ahora anima su flecha al pasar el cursor, igual que en Librería.

## [1.0.0] - 2026-09-08

### General

- Primera versión pública con búsqueda, catálogo con filtros y fichas con episodios para AnimeAV1 y JkAnime (solo **SUB**).

### Descargas

- reintentos por servidor, pausa/cancelación total y por episodio, historial y reintento de fallidos.

### Librería

- hasta **3 carpetas** con renombrado, reordenado, miniaturas y escáner de carpetas huérfanas.

### Interfaz

- temas Oscuro, OLED y Quantum, notificaciones y atajos de teclado.
