"use strict";
const BUILD = document.querySelector('meta[name="client-build"]').content;
const $ = (id) => document.getElementById(id);
const LEVEL_LABELS = {basic:"Edición básica",advanced:"Edición avanzada",professional:"Edición profesional",aio:"Editor AIO (todo en uno)"};
const TIER_CARDS = [
  {
    id: "basic",
    eyebrow: "ESENCIAL · USO DIARIO",
    title: "Edición básica",
    icon: "tier_basic",
    desc: "Unir, dividir, rotar, extraer o eliminar páginas, comprimir y convertir imágenes al instante.",
  },
  {
    id: "advanced",
    eyebrow: "PRODUCTIVIDAD · OFFICE Y OCR",
    title: "Edición avanzada",
    icon: "tier_advanced",
    desc: "Convertir Word/Excel/PPT ⇄ PDF, digitalizar escaneos con OCR, editar texto, formularios y comparar.",
  },
  {
    id: "professional",
    eyebrow: "SEGURIDAD · FORENSE · TRAZADO",
    title: "Edición profesional",
    icon: "tier_professional",
    desc: "Firma criptográfica, censura irreversible, traducción neuronal offline, auditoría forense y PII.",
  },
  {
    id: "aio",
    eyebrow: "FLUJO ENCADENADO · TODO EN UNO",
    title: "Editor AIO (todo en uno)",
    icon: "tier_aio",
    desc: "Reúne herramientas compatibles para editar un mismo PDF paso a paso en una sola sesión continua.",
  },
];
const tools = [
  {id:"merge",name:"Unir PDF",icon:"⊕",category:"organize",level:"basic",desc:"Varios documentos, un solo PDF. En el orden que tú elijas.",detail:"Combina dos o más PDF en el orden exacto que definas en la lista antes de descargar un único PDF unificado.",io:"Entrada: varios .pdf · Salida: PDF unido",multiple:true},
  {id:"split",name:"Dividir PDF",icon:"⊟",category:"organize",level:"basic",desc:"Separa páginas o crea grupos para descargar en un ZIP.",detail:"Divide un PDF por cada página individual o según rangos personalizados (ej. 1-3;4-6) dentro de un paquete ZIP.",io:"Entrada: .pdf · Salida: archivo .zip"},
  {id:"organize",name:"Organizar páginas",icon:"▤",category:"organize",level:"basic",desc:"Reordena, extrae y elimina páginas con una sola selección.",detail:"Indica el orden o rango exacto (p. ej. 3,1,5-2); las páginas omitidas quedan fuera del documento final.",io:"Entrada: .pdf · Salida: PDF reorganizado"},
  {id:"rotate",name:"Rotar PDF",icon:"↻",category:"organize",level:"basic",desc:"Pon cada página en su posición. Gira 90°, 180° o 270°.",detail:"Endereza páginas escaneadas de lado o boca abajo seleccionando páginas concretas y el ángulo de giro exacto.",io:"Entrada: .pdf · Salida: PDF rotado"},
  {id:"compress",name:"Comprimir PDF",icon:"↙",category:"optimize",level:"basic",desc:"Menos peso, más facilidad para compartir. Elige el nivel.",detail:"Reduce el tamaño en modo estructural sin pérdida (conserva texto/vectores) o en modo visual más ligero.",io:"Entrada: .pdf · Salida: PDF optimizado"},
  {id:"extract_pages",name:"Extraer páginas",icon:"▤",category:"organize",level:"basic",desc:"Descarga únicamente las páginas que necesitas.",detail:"Crea un nuevo PDF conservando únicamente los números y rangos de página que especifiques.",io:"Entrada: .pdf · Salida: PDF extraído"},
  {id:"delete_pages",name:"Eliminar páginas",icon:"−",category:"organize",level:"basic",desc:"Elimina una selección explícita; conserva las demás.",detail:"Quita de forma permanente las páginas indicadas conservando intacto el resto del documento.",io:"Entrada: .pdf · Salida: PDF depurado"},
  {id:"number_pages",name:"Numerar páginas",icon:"123",category:"edit",level:"basic",desc:"Añade números arriba o abajo, con inicio configurable.",detail:"Inserta numeración limpia en encabezado o pie de página eligiendo tamaño tipográfico y número inicial.",io:"Entrada: .pdf · Salida: PDF numerado"},
  {id:"watermark",name:"Marca de agua",icon:"◈",category:"edit",level:"basic",desc:"Añade una marca de texto sobre las páginas que elijas.",detail:"Estampa un rótulo semitransparente (p. ej. CONFIDENCIAL o COPIA) centrado sobre las páginas seleccionadas.",io:"Entrada: .pdf · Salida: PDF marcado"},
  {id:"protect",name:"Proteger PDF",icon:"⌑",category:"edit",level:"basic",desc:"Controla su apertura con una contraseña y cifrado AES-256.",detail:"Cifra el documento completo con clave de apertura AES-256 sin guardar la contraseña en el servidor.",io:"Entrada: .pdf · Salida: PDF cifrado AES-256"},
  {id:"unlock",name:"Desbloquear PDF",icon:"⌕",category:"edit",level:"basic",desc:"Retira la contraseña de un PDF que te pertenece.",detail:"Genera una copia sin clave a partir de un PDF protegido cuya contraseña actual conoces e introduces.",io:"Entrada: .pdf protegido · Salida: PDF sin clave",warning:"Necesitas conocer la contraseña actual. Esta herramienta no recupera ni adivina contraseñas."},
  {id:"images_to_pdf",name:"Imágenes a PDF",icon:"▧",category:"convert",level:"basic",desc:"Reúne fotos e imágenes, incluidas HEIC/HEIF, en un PDF.",detail:"Convierte lotes de fotografías o capturas PNG, JPEG, TIFF, WebP o HEIC en un PDF multipágina manteniendo el orden.",io:"Entrada: imágenes · Salida: PDF multipágina",multiple:true,accept:".png,.jpg,.jpeg,.tif,.tiff,.webp,.bmp,.heic,.heif"},
  {id:"pdf_to_images",name:"PDF a imágenes",icon:"▣",category:"convert",level:"basic",desc:"Exporta tus páginas como imágenes PNG en un ZIP.",detail:"Renderiza las páginas seleccionadas a PNG, JPEG o TIFF con DPI elegible (72-300) dentro de un ZIP.",io:"Entrada: .pdf · Salida: ZIP con imágenes"},
  {id:"extract_text",name:"Extraer texto",icon:"T",category:"convert",level:"basic",desc:"Llévate el contenido de tu PDF a un archivo de texto.",detail:"Extrae el texto nativo u OCR existente manteniendo orden de lectura en un archivo .txt UTF-8.",io:"Entrada: .pdf · Salida: archivo .txt"},
  {id:"extract_images",name:"Extraer imágenes",icon:"▧",category:"convert",level:"basic",desc:"Recupera imágenes incrustadas, no capturas de páginas.",detail:"Extrae directamente las fotos o gráficos raster embebidos dentro del PDF tal como están almacenados.",io:"Entrada: .pdf · Salida: ZIP con imágenes"},
  {id:"heic_to_jpg",name:"HEIC a JPEG",icon:"▧",category:"convert",level:"basic",desc:"Convierte una foto HEIC o HEIF de un fotograma a JPEG.",detail:"Transforma fotos Apple/móviles HEIC/HEIF en archivos JPEG compatibles listos para compartir.",io:"Entrada: .heic/.heif · Salida: imagen .jpg",accept:".heic,.heif",warning:"JPEG con pérdida. No conserva HDR ni metadatos originales; máximo de píxeles igual que las demás imágenes."},
  {id:"remove_metadata",name:"Eliminar metadatos",icon:"ⓘ",category:"edit",level:"basic",desc:"Limpia autor, título y metadatos Info/XMP del documento.",detail:"Borra campos de autoría, software creador, fechas y paquetes XMP antes de distribuir el archivo.",io:"Entrada: .pdf · Salida: PDF sin metadatos",warning:"No elimina adjuntos, comentarios, texto ni datos personales dentro del contenido."},
  {id:"dossier",name:"Armar expediente",icon:"▣",category:"organize",level:"basic",desc:"Reúne anexos PDF en el orden elegido, con portada opcional.",detail:"Une varios anexos PDF generando automáticamente una página de portada inicial titulada para entrega formal.",io:"Entrada: varios .pdf · Salida: expediente PDF",multiple:true},
  {id:"edit",name:"Editor Acrobat · Editar PDF",icon:"✎",category:"edit",level:"advanced",desc:"Reemplaza texto, cambia su formato, anota y censura. Escaneos: reconstrucción local de palabras sobre fondos simples; las zonas complejas se bloquean.",detail:"Abre el editor visual interactivo para editar texto in-situ sin parches blancos, cambiar fuentes/color, anotar y censurar.",io:"Entrada: .pdf · Salida: editor visual + PDF",standaloneTab:true},
  {id:"annotate",name:"Anotar PDF",icon:"✎",category:"edit",level:"advanced",desc:"Resalta zonas, dibuja rectángulos y agrega notas en el editor Acrobat.",detail:"Inicia el lienzo Acrobat enfocado en herramientas de resaltado, recuadros de énfasis y notas adhesivas.",io:"Entrada: .pdf · Salida: PDF anotado",standaloneTab:true},
  {id:"redact",name:"Censurar PDF",icon:"■",category:"edit",level:"advanced",desc:"Elimina contenido de zonas seleccionadas con censura real en el editor Acrobat.",detail:"Destruye texto, imágenes y metadatos dentro de las regiones marcadas de forma irreversible sobre el archivo final.",io:"Entrada: .pdf · Salida: PDF censurado",standaloneTab:true,warning:"Revisa todas las páginas, anotaciones y datos sensibles antes de compartir. No es un saneamiento forense automático."},
  {id:"ocr",name:"Reconocer texto · OCR",icon:"A",category:"optimize",level:"advanced",desc:"Convierte escaneos en PDF con texto que puedes buscar.",detail:"Aplica reconocimiento óptico Tesseract local (español/inglés) con enderezado opcional de hasta 5° y limpieza de papel.",io:"Entrada: PDF escaneado · Salida: PDF buscable",requires:"ocr"},
  {id:"office_to_pdf",name:"Office a PDF",icon:"W",category:"convert",level:"advanced",desc:"Convierte Word, Excel, PowerPoint, RTF y OpenDocument.",detail:"Transforma documentos Office y OpenDocument localmente (LibreOffice headless o Microsoft Office COM local sin macros), con opción para vectorizar capturas incrustadas.",io:"Entrada: .docx/.xlsx/.pptx/.doc/.xls/.ppt/.rtf/.odt · Salida: PDF",requires:"office",accept:".docx,.xlsx,.pptx,.doc,.xls,.ppt,.rtf,.odt,.ods,.odp"},
  {id:"pdf_to_docx",name:"PDF a Word",icon:"W",category:"convert",level:"advanced",desc:"Recupera texto con estilos, tablas e imágenes.",detail:"Exporta texto editable, tablas y formato a .docx; si contiene escaneos, activa OCR + reconstrucción vectorial automática.",io:"Entrada: .pdf · Salida: documento .docx",warning:"Coloca texto y tablas editables en su posición original sobre un fondo con logos, firmas y bordes; mantiene la paginación. Disposición fija: los textos nuevos largos no reacomodan la página; revisa fuentes. Las páginas escaneadas o giradas se conservan como imagen; usa OCR para recuperar texto."},
  {id:"pdf_to_xlsx",name:"PDF a Excel",icon:"X",category:"convert",level:"advanced",desc:"Tablas con formato, texto y referencia visual del original.",detail:"Extrae tablas hacia hojas de cálculo Excel conservando celdas combinadas y una hoja visual de referencia por página.",io:"Entrada: .pdf · Salida: libro .xlsx",warning:"Conserva tablas detectadas, celdas combinadas, estilos y texto fuera de tablas. Cada hoja Original contiene la página como imagen. No infiere fórmulas ni datos de escaneos; revisa la estructura detectada."},
  {id:"pdf_to_pptx",name:"PDF a PowerPoint",icon:"P",category:"convert",level:"advanced",desc:"Diapositivas con texto y tablas editables.",detail:"Genera diapositivas .pptx editables por cada página del PDF, incluyendo reconstrucción OCR/vectorial de diagramas en escaneos.",io:"Entrada: .pdf · Salida: presentación .pptx",warning:"Reconstruye texto horizontal y tablas sobre un fondo limpio; activa el modo escaneo OCR + vectores para páginas escaneadas o diagramas."},
  {id:"crop",name:"Recortar PDF",icon:"⌗",category:"edit",level:"advanced",desc:"Ajusta la región visible usando porcentajes de la página.",detail:"Dibuja visualmente sobre la vista previa o define márgenes porcentuales exactos para recortar bordes no deseados.",io:"Entrada: .pdf · Salida: PDF recortado",warning:"Recorte visual: lo oculto puede seguir en el archivo. Para eliminar información usa Censurar PDF."},
  {id:"resize",name:"Cambiar tamaño",icon:"↔",category:"organize",level:"advanced",desc:"Ajusta páginas a A4, carta u oficio conservando proporciones.",detail:"Estandariza documentos con hojas mixtas hacia dimensiones uniformes A4, Carta u Oficio preservando nitidez vectorial.",io:"Entrada: .pdf · Salida: PDF estandarizado",warning:"Conserva apariencia vectorial, no formularios, anotaciones ni enlaces interactivos."},
  {id:"nup",name:"Varias páginas por hoja",icon:"▦",category:"organize",level:"advanced",desc:"Prepara 2 o 4 páginas por hoja para imprimir.",detail:"Reagrupa 2 o 4 páginas originales en una sola hoja A4, Carta u Oficio para ahorrar papel o revisar borradores.",io:"Entrada: .pdf · Salida: PDF multipágina (2 o 4-up)",warning:"No conserva formularios, anotaciones ni enlaces interactivos."},
  {id:"overlay",name:"Superponer PDF",icon:"▱",category:"edit",level:"advanced",desc:"Aplica un membrete o plantilla sobre un documento.",detail:"Combina tu PDF principal encima o debajo de un segundo PDF plantilla/membrete respetando transparencias.",io:"Entrada: 2 archivos .pdf · Salida: PDF fusionado",multiple:true,warning:"Primero el documento, luego la plantilla PDF. La plantilla debe tener una página o igual cantidad de páginas que el documento."},
  {id:"compare",name:"Comparar PDF",icon:"≠",category:"organize",level:"advanced",desc:"Informe, diferencias de texto y mapas visuales en un ZIP.",detail:"Coteja dos versiones PDF página a página para localizar cambios textuales y mapas visuales resaltados.",io:"Entrada: 2 archivos .pdf · Salida: ZIP con informe",multiple:true,warning:"Selecciona exactamente dos PDF. Compara apariencia a 96 DPI y texto extraído; no certifica equivalencia ni firmas."},
  {id:"stamp",name:"Firma visual e imágenes",icon:"✍",category:"edit",level:"advanced",desc:"Dibuja tu firma o inserta una imagen de firma, sello o logo.",detail:"Permite trazar una firma manuscrita en pantalla o cargar un sello PNG/JPEG y ubicarlo por coordenadas sobre el PDF.",io:"Entrada: PDF + PNG/JPEG · Salida: PDF estampado",multiple:true,accept:".pdf,.png,.jpg,.jpeg",warning:"Primero el PDF y después una imagen PNG/JPEG. Es una firma visual, no firma digital con certificado. Las coordenadas son porcentajes; quite antes cualquier rotación."},
  {id:"grayscale",name:"Escala de grises",icon:"◐",category:"optimize",level:"advanced",desc:"Crea una copia monocromática rasterizada.",detail:"Convierte páginas en color a escala de grises uniforme con DPI configurable útil para impresión en blanco y negro.",io:"Entrada: .pdf · Salida: PDF monocromático",warning:"Pierde texto seleccionable, estructura accesible, enlaces y campos interactivos."},
  {id:"rasterize",name:"Rasterizar PDF",icon:"▦",category:"convert",level:"advanced",desc:"Convierte las páginas en imágenes dentro de un nuevo PDF.",detail:"Aplana cada página como fotografía a una resolución fija impidiendo copiar o editar fuentes y trazos vectoriales.",io:"Entrada: .pdf · Salida: PDF rasterizado",warning:"Pierde texto seleccionable, estructura accesible, enlaces y campos interactivos."},
  {id:"flatten",name:"Aplanar PDF",icon:"▰",category:"edit",level:"advanced",desc:"Integra visualmente anotaciones y campos de formulario.",detail:"Consolida campos rellenados, sellos y comentarios en el flujo visual estático de la página para evitar cambios.",io:"Entrada: .pdf · Salida: PDF aplanado",warning:"Verifica que todos los campos y anotaciones mantengan su apariencia."},
  {id:"repair",name:"Reparar estructura",icon:"⚒",category:"optimize",level:"advanced",desc:"Recupera y reescribe estructuras PDF que qpdf pueda leer.",detail:"Reconstruye tablas de referencias cruzadas y objetos dañados en archivos PDF corruptos o mal exportados.",io:"Entrada: .pdf dañado · Salida: PDF reparado",warning:"No recupera contenido perdido ni certifica integridad visual. Si persisten errores estructurales se rechaza."},
  {id:"web_optimize",name:"Optimizar para web",icon:"↗",category:"optimize",level:"advanced",desc:"Linealiza el PDF para permitir lectura progresiva.",detail:"Reordena los objetos del archivo (Fast Web View) para acelerar la carga página a página en navegadores y servidores.",io:"Entrada: .pdf · Salida: PDF linealizado",warning:"No garantiza menor tamaño ni cambia la política de borrado de EVA PDF Enterprise."},
  {id:"blank_report",name:"Detectar páginas en blanco",icon:"□",category:"organize",level:"advanced",desc:"Genera una lista JSON de candidatas para revisión.",detail:"Analiza tinta, densidad de píxeles y texto de cada página para detectar hojas en blanco sospechosas antes de borrar.",io:"Entrada: .pdf · Salida: informe .json",warning:"Heurística conservadora: verifica visualmente sellos, firmas tenues y páginas escaneadas antes de eliminar."},
  {id:"remove_blank",name:"Eliminar blancos revisados",icon:"⊟",category:"organize",level:"advanced",desc:"Elimina páginas confirmadas que pasan la comprobación de blanco.",detail:"Borra únicamente las páginas en blanco que tú confirmas explícitamente tras revisar el informe previo.",io:"Entrada: .pdf · Salida: PDF sin hojas blancas",warning:"Primero usa Detectar páginas en blanco. Indica explícitamente los números revisados; nunca se eliminan todas las páginas."},
  {id:"form_fields",name:"Consultar formulario",icon:"☷",category:"edit",level:"advanced",desc:"Descarga nombres, tipos y valores de campos AcroForm.",detail:"Lista todos los nombres técnicos y valores actuales de los campos AcroForm del PDF en JSON para automatizar rellenos.",io:"Entrada: .pdf con formulario · Salida: esquema .json",warning:"No admite formularios XFA. El informe puede contener datos sensibles: se descarga a tu equipo."},
  {id:"fill_form",name:"Rellenar formulario",icon:"☑",category:"edit",level:"advanced",desc:"Completa campos AcroForm por sus nombres.",detail:"Inyecta texto y estados en campos de formulario AcroForm enviando un diccionario JSON de clave-valor.",io:"Entrada: .pdf + JSON · Salida: formulario relleno",warning:"Consulta primero los nombres de campos. No ejecuta JavaScript ni firma certificados; no admite XFA ni botones radio."},
  {id:"html_to_pdf",name:"HTML local a PDF",icon:"<>",category:"convert",level:"advanced",desc:"Extrae el texto de un archivo HTML UTF-8 sin conexiones externas.",detail:"Convierte un documento HTML local aislado a PDF limpio leyendo solo su texto y estructura sin cargar scripts ni enlaces.",io:"Entrada: .html/.htm · Salida: PDF de texto",accept:".html,.htm",warning:"Conversión de texto, no captura de una página web: ignora diseño, CSS, imágenes y scripts. Máximo 2 MB. No acepta URLs."},
  {id:"pdf_to_svg",name:"PDF a SVG",icon:"◇",category:"convert",level:"advanced",desc:"Exporta páginas como gráficos SVG con texto convertido en trazados.",detail:"Convierte páginas seleccionadas a archivos vectoriales SVG individuales listos para software de diseño e ilustración.",io:"Entrada: .pdf · Salida: SVG o ZIP con SVGs"},
  {id:"epub_to_pdf",name:"EPUB a PDF",icon:"E",category:"convert",level:"advanced",desc:"Convierte un libro EPUB sin DRM a páginas A4.",detail:"Maqueta automáticamente capítulos e imágenes de un libro electrónico .epub hacia un PDF paginado en A4.",io:"Entrada: .epub sin DRM · Salida: PDF A4",accept:".epub",warning:"Refluye el libro; revisa imágenes, tipografía y saltos. No elimina DRM ni conserva interactividad."},
  {id:"pdf_to_epub",name:"PDF a EPUB de texto",icon:"E",category:"convert",level:"advanced",desc:"Crea un libro de texto con una sección por página.",detail:"Extrae el contenido textual de un PDF en capítulos estructurados para lectores de libros electrónicos .epub.",io:"Entrada: .pdf · Salida: libro .epub",warning:"Solo texto extraíble, sin reconstruir diseño, tablas ni imágenes. Usa OCR primero si es un escaneo."},
  {id:"anti_track",name:"Purga Anti-Rastreo",icon:"🛡",category:"edit",level:"advanced",isV2:true,desc:"Elimina JavaScript, píxeles baliza ocultos y parámetros utm/tracking de enlaces PDF.",detail:"Desactiva acciones JavaScript OpenAction/Names, elimina enlaces baliza 1x1 y limpia parámetros utm/fbclid/gclid de URLs.",io:"Entrada: .pdf · Salida: PDF saneado"},
  {id:"scan_to_office",name:"PDF Escaneado a Office Editable",icon:"✨",category:"convert",level:"professional",isV2:true,desc:"Estilo Acrobat Pro: OCR local de texto + vectorización de tablas, cajas, flechas y diagramas hacia PowerPoint, Word, Excel o PDF.",detail:"Reconoce por OCR texto con color y formato, reconstruye tablas (con/sin bordes y celdas combinadas), vectoriza cajas/flechas de diagramas y limpia texto fantasma del fondo.",io:"Entrada: PDF escaneado o imagen · Salida: .pptx/.docx/.xlsx/.pdf",keywords:"office pdf powerpoint word excel escaneo ocr vectores diagramas acrobat pptx docx xlsx",multiple:true,accept:".pdf,.png,.jpg,.jpeg,.tif,.tiff,.webp,.bmp",warning:"Reconstruye texto OCR con estilo/color, tablas editables (con y sin bordes), formas vectoriales y conectores; borra texto/tablas duplicadas del fondo."},
  {id:"verify_signatures",name:"Comprobar firmas · offline",icon:"✓",category:"edit",level:"professional",desc:"Informe de integridad criptográfica y cobertura de firmas PDF.",detail:"Audita firmas digitales PAdES/PKCS#7 sin red externa para verificar si el hash permanece íntegro o hubo modificaciones posteriores.",io:"Entrada: .pdf firmado · Salida: informe técnico",warning:"No certifica identidad, confianza, revocación ni validez legal. Sin consultas OCSP/CRL/TSA. Revisa cobertura y cambios: una firma correcta puede cubrir una versión anterior. No admite PDF cifrados ni crea firmas."},
  {id:"forensic_sanitize",name:"Desinfección Forense Profunda",icon:"🧹",category:"edit",level:"professional",isV2:true,desc:"Reconstruye el árbol COS a revisión única (%%EOF=1) eliminando rastros e historial oculto.",detail:"Aplica redacción por patrón y recompila la estructura COS en una única revisión limpia eliminando historial incremental, capas y texto oculto.",io:"Entrada: .pdf · Salida: PDF + reporte forense",warning:"Elimina historial incremental, texto invisible, adjuntos, PieceInfo y capas ocultas."},
  {id:"extract_vectors_svg",name:"Cosechador Vectorial SVG/EPS",icon:"📐",category:"convert",level:"professional",isV2:true,desc:"Extrae gráficos y diagramas vectoriales en SVG editables separados en capas (#vectors/#labels).",detail:"Separa los trazados geométricos de las etiquetas textuales en grupos SVG (#vectors y #labels) con exportación opcional a EPS.",io:"Entrada: .pdf · Salida: ZIP con SVG/EPS"},
  {id:"table_bridge_extract",name:"Puente Tabular Tipado (.xlsx)",icon:"📊",category:"convert",level:"professional",isV2:true,desc:"Extrae tablas con y sin bordes con tipado automático (divisas, fechas, %) y coordenadas de retorno.",detail:"Convierte tablas en Excel con formato real (números, monedas, porcentajes) y hoja oculta _EVA_COORDS para reinyectar cambios al PDF.",io:"Entrada: .pdf · Salida: .xlsx/.json/.zip"},
  {id:"scan_enhance_3d",name:"De-warping 3D y MRC",icon:"📷",category:"optimize",level:"professional",isV2:true,desc:"Corrige perspectiva de cámara, curvatura de lomo, sombras y comprime en capas MRC lossless.",detail:"Endereza fotografías oblicuas de documentos, ilumina papel sombreado y separa texto de fondo fotográfico (MRC).",io:"Entrada: PDF o imagen · Salida: PDF mejorado",multiple:true,accept:".pdf,.png,.jpg,.jpeg,.tif,.tiff,.webp,.bmp,.heic,.heif"},
  {id:"edit_reflow",name:"Motor Reflujo Inteligente",icon:"¶",category:"optimize",level:"professional",isV2:true,desc:"Reordena columnas mediante XY-Cut y repagina el texto conservando ilustraciones sin solapamientos.",detail:"Detecta columnas reales con XY-Cut y refluye texto actualizado en párrafos adaptables preservando figuras incrustadas.",io:"Entrada: .pdf · Salida: PDF refluido"},
  {id:"liquid_compile",name:"Compilador Liquid PDF",icon:"📱",category:"convert",level:"professional",isV2:true,desc:"Adapta el flujo del PDF a lectores Kindle 6\", móviles o tabletas como HTML5/PDF líquido.",detail:"Recompila documentos densos para pantallas pequeñas (Kindle 6\", móvil 320px, tablet 16:9) conservando lectura continua.",io:"Entrada: .pdf · Salida: PDF líquido o HTML5"},
  {id:"accessibility_tagger",name:"Normalizador WCAG / Audio-Tags",icon:"♿",category:"optimize",level:"professional",isV2:true,desc:"Genera /StructTreeRoot PDF/UA completo, textos alternativos y guion offline Web Speech.",detail:"Construye jerarquía lógica PDF/UA (/H1, /H2, /P, /Figure), audita accesibilidad y genera guion narrable offline.",io:"Entrada: .pdf · Salida: paquete WCAG ZIP/.pdf"},
  {id:"translate_layout",name:"Traductor Vectorial In-Situ",icon:"🌐",category:"convert",level:"professional",isV2:true,desc:"Traduce bloques entre 20 idiomas preservando las cajas de coordenadas y geometría original del documento.",detail:"Traduce entre los 20 idiomas principales con red neuronal CTranslate2 100% offline (directo o puente inglés) sobre párrafos completos y escaneos OCR sin mover el diseño.",io:"Entrada: .pdf (nativo o escaneado) · Salida: PDF traducido"},
  {id:"research_link",name:"Enlazador Académico BibTeX/DOI",icon:"🎓",category:"convert",level:"professional",isV2:true,desc:"Vincula citas internas/cruzadas entre PDFs y genera paquetes .bib, .ris y CSL APA7.",detail:"Detecta DOIs y referencias [1] entre múltiples artículos PDF creando hipervínculos internos/cruzados y bibliografía estructurada.",io:"Entrada: varios .pdf/.bib · Salida: ZIP con PDFs + .bib/.ris",multiple:true,accept:".pdf,.bib"},
  {id:"forensic_audit",name:"Auditor Custodia y Corpus Local",icon:"⚖",category:"edit",level:"professional",isV2:true,desc:"Analiza historial %%EOF, firmas offline pyHanko, citas huérfanas y similitud de corpus local.",detail:"Audita revisiones incrementales, firmas digitales, referencias sin bibliografía y coincidencia textual comparada localmente.",io:"Entrada: PDF(s) y .txt · Salida: ZIP/JSON forense",multiple:true,accept:".pdf,.txt"},
  {id:"v2_pipeline_studio",name:"Pipeline Batch Sin Código →",icon:"⚙",category:"organize",level:"professional",isV2:true,desc:"Divide PDFs por regex, enruta carpetas, nombra contextualmente y compila plantillas CSV.",detail:"Abre el estudio visual sin código para encadenar reglas de división por regex, enrutamiento de carpetas y plantillas CSV masivas.",io:"Estudio dedicado: /pipeline",workspaceUrl:"/pipeline"},
  {id:"v2_canvas_studio",name:"Canvas Infinito Multidocumento →",icon:"🗺",category:"organize",level:"professional",isV2:true,desc:"Tablero de investigación con extractos sincronizados, enlaces visuales y comparador V1/V2.",detail:"Abre el tablero interactivo para fijar extractos SHA-256 de múltiples PDFs, trazar conexiones y detectar cambios entre versiones.",io:"Estudio dedicado: /canvas",workspaceUrl:"/canvas"},
  {id:"v2_vault_studio",name:"Bóveda Cripto Multi-Rol (.evacrypt) →",icon:"🔐",category:"edit",level:"professional",isV2:true,desc:"Compila contenedores duales AES-256-GCM por rol con descifrado 100% cliente en navegador.",detail:"Empaqueta un PDF en bóveda dual AES-256-GCM con vistas censuradas distintas por cada rol (Auditor, Dirección, Legal, etc.).",io:"Estudio dedicado: /vault",workspaceUrl:"/vault"},
];
// Herramientas por lote: tantos PDF como quepan en la cuota de peso; cada uno se procesa por separado.
const BATCH_TOOLS=new Set(["split","compress","pdf_to_images","extract_text","pdf_to_docx","pdf_to_xlsx","pdf_to_pptx","pdf_to_svg","extract_images","pdf_to_epub"]);
const BULK_TOOLS=new Set([...BATCH_TOOLS,"merge","images_to_pdf","dossier","semantic_replace","pipeline_run","research_link","forensic_audit"]);
const SESSION_TOOL_IDS=new Set([
  "edit","organize","rotate","compress","ocr","watermark","protect","unlock","extract_pages","delete_pages",
  "number_pages","crop","resize","nup","annotate","redact","remove_metadata","grayscale","rasterize",
  "flatten","repair","web_optimize","remove_blank","fill_form",
]);
const MULTI_EDIT_START={id:"multi_edit",name:"Editor AIO (todo en uno)",icon:"✎",category:"edit",level:"advanced",
  desc:"Carga un PDF y elige en la barra lateral las acciones compatibles para modificarlo en esta sesión.",
  accept:".pdf"};
tools.forEach(tool=>{
  if(BATCH_TOOLS.has(tool.id)) {tool.multiple=true; tool.batch=true; tool.desc+=" Admite varios PDF: cada uno se procesa por separado y recibes un ZIP.";}
  if(BULK_TOOLS.has(tool.id)) tool.bulk=true;
});
$("tool-count").textContent=`${tools.length} herramientas · procesamiento local`;
let caps = null, activeCategory = "all", current = null, files = [], edits = [];
let busy = false, resultUrl = null, pageNumber = 1, pageCount = 1, previewImage = null;
let pointerStart = null, viewController = null, previewFile = null;
let sessionActive = false, sessionBaseName = "";
let tooltipTimer = null, tooltipTargetCard = null;
let featureFlags = {};
let adminSession = { is_admin: false, username: "", nombre: "" };
let adminFilterState = "all";
let evaToastTimer = null;

const LOCK_LABELS = {
  development: "Función en desarrollo",
  maintenance: "Función en Mantenimiento",
};

function getToolLockInfo(toolId) {
  if (!toolId || !featureFlags || typeof featureFlags !== "object") return null;
  const info = featureFlags[toolId];
  if (!info || (info.state !== "development" && info.state !== "maintenance")) return null;
  return {
    state: info.state,
    label: info.label || LOCK_LABELS[info.state] || "Función deshabilitada",
    note: info.note || "",
  };
}

function showEvaToast(message, isWarn = false) {
  const el = $("eva-toast");
  if (!el) return;
  if (evaToastTimer) clearTimeout(evaToastTimer);
  el.textContent = message;
  el.classList.toggle("is-warn", Boolean(isWarn));
  el.hidden = false;
  evaToastTimer = setTimeout(() => {
    el.hidden = true;
    evaToastTimer = null;
  }, 3800);
}

function renderSvgIconInto(el, iconKey, fallbackText = "", extraClass = "") {
  if (!el) return;
  if (typeof window.createEvaIcon === "function") {
    el.replaceChildren(window.createEvaIcon(iconKey, extraClass));
  } else {
    el.textContent = fallbackText || "";
  }
}

function notifyLockedTool(toolName, lockInfo) {
  const label = lockInfo?.label || "Función deshabilitada";
  const suffix = lockInfo?.note ? ` — ${lockInfo.note}` : "";
  showEvaToast(`${toolName}: ${label}${suffix}`, true);
}

function applyModuleLocks() {
  // 1. Copiloto IA Local
  const copilotLock = getToolLockInfo("eva_copilot");
  const copilotBox = $("eva-copilot-box");
  const copilotLockedEl = $("eva-copilot-locked");
  if (copilotLockedEl && copilotBox) {
    if (copilotLock) {
      copilotLockedEl.className = `eva-section-locked${copilotLock.state === "maintenance" ? " is-maintenance" : ""}`;
      copilotLockedEl.replaceChildren();
      const titleEl = document.createElement("strong");
      titleEl.textContent = `🔒 Copiloto IA Local · ${copilotLock.label}`;
      const descEl = document.createElement("span");
      descEl.textContent = copilotLock.note || (copilotLock.state === "maintenance"
        ? "El asistente Copiloto IA se encuentra temporalmente en mantenimiento por el administrador."
        : "El asistente Copiloto IA se encuentra temporalmente en desarrollo.");
      copilotLockedEl.append(titleEl, descEl);
      copilotLockedEl.hidden = false;
      copilotBox.hidden = true;
    } else {
      copilotLockedEl.hidden = true;
      copilotBox.hidden = false;
    }
  }

  // 3. Módulo Escritorio, cámara e impresión
  const desktopLock = getToolLockInfo("desktop_tools");
  const desktopActions = $("desktop-actions");
  if (desktopLock && desktopActions) {
    const notice = $("desktop-notice");
    if (notice) notice.classList.remove("active");
    const code = $("desktop-code");
    if (code) code.textContent = desktopLock.state === "maintenance"
      ? "EVA PDF ENTERPRISE / ESTADO: MANTENIMIENTO"
      : "EVA PDF ENTERPRISE / ESTADO: DESARROLLO";
    const heading = $("desktop-heading");
    if (heading) heading.textContent = desktopLock.label;
    const desc = $("construction-description");
    if (desc) desc.textContent = desktopLock.note || (desktopLock.state === "maintenance"
      ? "Este módulo se encuentra temporalmente en mantenimiento por el administrador."
      : "Este módulo se encuentra temporalmente en desarrollo.");
    desktopActions.disabled = true;
    desktopActions.setAttribute("disabled", "");
    desktopActions.classList.remove("enabled");
    for (const btn of desktopActions.querySelectorAll("button")) {
      btn.disabled = true;
      btn.setAttribute("disabled", "");
    }
  } else if (!desktopLock && caps) {
    applyDesktopCapabilities(caps);
  }
}
const theme = localStorage.getItem("folio-theme");
if (theme === "dark" || theme === "light") document.documentElement.dataset.theme = theme;
$("theme").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("folio-theme", next);
});
function normalized(value) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(); }
function unavailableInBackend(tool) {
  if (!caps || !tool || tool.workspaceUrl || tool.standaloneTab) return false;
  const isV2 = Boolean(tool.isV2 || tool.category === "v2" || (Array.isArray(tool.categories) && tool.categories.includes("v2")));
  if (!isV2 || !Array.isArray(caps.v2_operations)) return false;
  return !caps.v2_operations.some(op => op.id === tool.id);
}
function hideToolTooltip() {
  if (tooltipTimer) { clearTimeout(tooltipTimer); tooltipTimer = null; }
  tooltipTargetCard = null;
  const tip = $("tool-tooltip");
  if (!tip) return;
  tip.classList.remove("visible");
  tip.hidden = true;
  tip.setAttribute("aria-hidden", "true");
}
function positionToolTooltip(card, tip) {
  const rect = card.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  tip.style.left = "12px";
  tip.style.top = "12px";
  tip.hidden = false;
  const tipRect = tip.getBoundingClientRect();
  const gap = 10;
  let top = rect.bottom + gap;
  if (top + tipRect.height > vh - 12 && rect.top - gap - tipRect.height >= 12) {
    top = rect.top - gap - tipRect.height;
  } else {
    top = Math.max(12, Math.min(vh - tipRect.height - 12, top));
  }
  let left = rect.left + (rect.width - tipRect.width) / 2;
  left = Math.max(12, Math.min(vw - tipRect.width - 12, left));
  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
}
function showToolTooltip(tool, card) {
  const tip = $("tool-tooltip");
  if (!tip || !card.isConnected) return;
  tooltipTargetCard = card;
  tip.replaceChildren();
  const head = document.createElement("div"); head.className = "tool-tooltip-head";
  const ico = document.createElement("span"); ico.className = "tool-tooltip-icon"; ico.dataset.category = tool.category || "organize"; ico.setAttribute("aria-hidden", "true");
  renderSvgIconInto(ico, tool.id, tool.icon, "eva-ico-svg--sm");
  const title = document.createElement("span"); title.className = "tool-tooltip-title"; title.textContent = tool.name;
  const tier = document.createElement("span"); tier.className = "tool-tooltip-tier"; tier.textContent = tool.tierLabel || LEVEL_LABELS[tool.level] || "Local";
  head.append(ico, title, tier);
  const body = document.createElement("p"); body.className = "tool-tooltip-body"; body.textContent = tool.detail || tool.desc;
  tip.append(head, body);
  if (tool.io || tool.requires) {
    const meta = document.createElement("p"); meta.className = "tool-tooltip-meta";
    const parts = [];
    if (tool.io) parts.push(tool.io);
    if (tool.id === "translate_layout" && caps?.addons) {
      const readyLangs = Array.isArray(caps.addons.nmt_languages) ? caps.addons.nmt_languages.filter(l => l.nmt_ready).length : 0;
      parts.push(caps.addons.nmt_offline ? `NMT neuronal offline (${readyLangs || 2} idiomas listos)` : "Requiere modelo NMT u Opciones IA");
    } else if (tool.requires && caps && !caps[tool.requires]) {
      parts.push("Requiere instalar motor local adicional");
    }
    meta.textContent = parts.join(" · ");
    tip.append(meta);
  }
  tip.setAttribute("aria-hidden", "false");
  positionToolTooltip(card, tip);
  requestAnimationFrame(() => { if (tooltipTargetCard === card && !tip.hidden) tip.classList.add("visible"); });
}
function scheduleToolTooltip(tool, card, delay = 220) {
  if ($("workspace")?.open) return;
  if (tooltipTimer) clearTimeout(tooltipTimer);
  tooltipTargetCard = card;
  tooltipTimer = setTimeout(() => {
    tooltipTimer = null;
    if (tooltipTargetCard === card) showToolTooltip(tool, card);
  }, delay);
}
window.addEventListener("scroll", hideToolTooltip, {passive:true});
window.addEventListener("resize", hideToolTooltip);
document.addEventListener("keydown", e => { if (e.key === "Escape") hideToolTooltip(); });
function toolsForTier(tierId) {
  if (tierId === "aio") return tools.filter(t => SESSION_TOOL_IDS.has(t.id));
  if (tierId === "all") return tools;
  return tools.filter(t => t.level === tierId);
}
function selectMainTier(tierId, { toggle = true } = {}) {
  if (toggle && activeCategory === tierId) {
    activeCategory = "all";
  } else {
    activeCategory = tierId;
  }
  renderTools({ animate: true });
}
function renderTierHub() {
  const hub = $("tier-hub");
  if (!hub) return;
  hub.replaceChildren();
  for (const tier of TIER_CARDS) {
    const tierTools = toolsForTier(tier.id);
    const isAio = tier.id === "aio";
    const multiLock = isAio ? getToolLockInfo("multi_edit") : null;
    const isOpen = activeCategory === tier.id;
    const card = document.createElement("button");
    card.type = "button";
    card.className = "tier-card" + (isOpen ? " is-expanded" : "") + (multiLock ? ` is-locked is-locked--${multiLock.state}` : "");
    card.dataset.tier = tier.id;
    card.setAttribute("aria-expanded", String(isOpen));
    const head = document.createElement("div");
    head.className = "tier-card-head";
    const ico = document.createElement("span");
    ico.className = "tier-card-icon";
    ico.setAttribute("aria-hidden", "true");
    renderSvgIconInto(ico, tier.icon, "");
    const badge = document.createElement("span");
    badge.className = "tier-card-count";
    badge.textContent = multiLock ? multiLock.label : `${tierTools.length} funciones`;
    head.append(ico, badge);

    const ey = document.createElement("span");
    ey.className = "tier-card-eyebrow";
    ey.textContent = tier.eyebrow;

    const title = document.createElement("h3");
    title.textContent = tier.title;

    const desc = document.createElement("p");
    desc.textContent = tier.desc;

    const foot = document.createElement("span");
    foot.className = "tier-card-cta";
    foot.textContent = isOpen ? "Ocultar opciones ↑" : "Desplegar funciones →";

    card.append(head, ey, title, desc, foot);
    card.addEventListener("click", () => {
      selectMainTier(tier.id, { toggle: true });
    });
    hub.append(card);
  }
}
function renderTools({ animate = false } = {}) {
  hideToolTooltip();
  renderTierHub();
  const query = normalized($("search").value);
  const panel = $("generative-panel");
  const grid = $("tool-grid");
  grid.replaceChildren();

  const shouldReveal = activeCategory !== "all" || query.length > 0;
  if (!shouldReveal) {
    if (panel) panel.hidden = true;
    $("empty").hidden = true;
    applyModuleLocks();
    return;
  }

  const baseList = toolsForTier(activeCategory);
  const visible = baseList.filter(t => normalized(t.name+" "+t.desc+" "+(t.detail||"")+" "+(t.keywords||"")+" "+(LEVEL_LABELS[t.level]||"")).includes(query));

  if (panel) {
    const tierInfo = TIER_CARDS.find(c => c.id === activeCategory);
    const titleEl = $("generative-title");
    const subEl = $("generative-sub");
    const eyEl = $("generative-eyebrow");
    const aioBtn = $("generative-aio-launch");
    if (eyEl) eyEl.textContent = tierInfo ? tierInfo.eyebrow : "RESULTADOS DE BÚSQUEDA";
    if (titleEl) titleEl.textContent = tierInfo ? `${tierInfo.title} (${visible.length})` : `Coincidencias encontradas (${visible.length})`;
    if (subEl) subEl.textContent = tierInfo ? tierInfo.desc : "Haz clic en una herramienta para comenzar localmente.";
    if (aioBtn) aioBtn.hidden = activeCategory !== "aio";
    panel.hidden = false;
    if (animate) {
      panel.classList.remove("is-generating");
      void panel.offsetWidth;
      panel.classList.add("is-generating");
    }
  }

  visible.forEach((tool, idx) => {
    const lockInfo = getToolLockInfo(tool.id);
    const card = document.createElement("button");
    card.className = "tool-card is-magic-enter" + (lockInfo ? ` is-locked is-locked--${lockInfo.state}` : "");
    card.style.setProperty("--i", String(idx));
    card.dataset.category = tool.category;
    card.dataset.level = tool.level || "basic";
    card.dataset.toolId = tool.id;
    if (lockInfo) {
      card.dataset.lockState = lockInfo.state;
      card.setAttribute("aria-disabled", "true");
    }
    const icon = document.createElement("span"); icon.className="tool-icon"; icon.setAttribute("aria-hidden","true");
    renderSvgIconInto(icon, tool.id, tool.icon);
    const title = document.createElement("h3"); title.textContent=tool.name;
    const desc = document.createElement("p"); desc.textContent=tool.desc;
    const levelPill = document.createElement("span"); levelPill.className="tool-level"; levelPill.dataset.level=tool.level || "basic"; levelPill.textContent=LEVEL_LABELS[tool.level] || "Local";
    const arrow = document.createElement("span"); arrow.className="card-arrow"; arrow.setAttribute("aria-hidden","true");
    if (lockInfo) {
      renderSvgIconInto(arrow, "lock", "", "eva-ico-svg--xs");
    } else {
      arrow.textContent = "↗";
    }
    if (lockInfo) {
      const rail = document.createElement("span");
      rail.className = "tool-lock-rail";
      rail.setAttribute("aria-hidden", "true");
      card.append(rail);
    }
    card.append(icon, title, desc, levelPill, arrow);
    if (lockInfo) {
      const lockBanner = document.createElement("div");
      lockBanner.className = "tool-lock-banner";
      const lockTitle = document.createElement("span");
      lockTitle.className = "tool-lock-title";
      const lockIco = document.createElement("span");
      lockIco.className = "eva-ico eva-ico--inline";
      renderSvgIconInto(lockIco, lockInfo.state === "maintenance" ? "wrench" : "alert_cone", "", "eva-ico-svg--xs");
      const lockTxt = document.createElement("span");
      lockTxt.textContent = lockInfo.label;
      lockTitle.append(lockIco, lockTxt);
      lockBanner.append(lockTitle);
      if (lockInfo.note) {
        const lockNote = document.createElement("span");
        lockNote.className = "tool-lock-note";
        lockNote.textContent = lockInfo.note;
        lockBanner.append(lockNote);
      }
      card.append(lockBanner);
    } else if (unavailableInBackend(tool)) {
      const badge = document.createElement("span"); badge.className="badge"; badge.textContent="REINICIAR SERVIDOR"; card.append(badge);
    } else if (caps && tool.requires && !caps[tool.requires]) {
      const badge = document.createElement("span"); badge.className="badge"; badge.textContent="MOTOR PENDIENTE"; card.append(badge);
    }
    card.addEventListener("pointerenter", e => { if (e.pointerType !== "touch") scheduleToolTooltip(tool, card); });
    card.addEventListener("pointerleave", hideToolTooltip);
    card.addEventListener("pointerdown", hideToolTooltip);
    card.addEventListener("focus", () => { if (card.matches(":focus-visible")) scheduleToolTooltip(tool, card, 60); });
    card.addEventListener("blur", hideToolTooltip);
    card.addEventListener("click", () => {
      hideToolTooltip();
      const activeLock = getToolLockInfo(tool.id);
      if (activeLock) {
        notifyLockedTool(tool.name, activeLock);
        return;
      }
      if (tool.workspaceUrl) {
        window.location.href = tool.workspaceUrl;
        return;
      }
      if (activeCategory === "aio") {
        sessionActive = true;
        sessionBaseName = "";
        $("workspace").classList.add("multi-edit-workspace");
      }
      openTool(tool);
    });
    grid.append(card);
  });
  $("empty").hidden = visible.length > 0;
  applyModuleLocks();
}
$("generative-close")?.addEventListener("click", () => {
  $("search").value = "";
  selectMainTier("all", { toggle: false });
});
$("generative-aio-launch")?.addEventListener("click", () => { startMultiEdit(); });
$("search").addEventListener("input", () => renderTools({ animate: true }));
function startMultiEdit() {
  const multiLock = getToolLockInfo("multi_edit");
  if (multiLock) {
    notifyLockedTool("Editor AIO (todo en uno)", multiLock);
    return;
  }
  if($("workspace").open) return;
  activeCategory="aio";
  sessionActive=true;
  sessionBaseName="";
  $("workspace").classList.add("multi-edit-workspace");
  openTool(MULTI_EDIT_START,{keepSessionFile:true});
}
function field(name, label, {type="text",value="",hint="",choices=null,min=null,max=null,placeholder=""}={}) {
  const wrapper=document.createElement("label"); wrapper.textContent=label;
  const input=document.createElement(choices ? "select" : type==="textarea" ? "textarea" : "input"); input.name=name; input.id="option-"+name;
  if (choices) choices.forEach(([key,text]) => { const opt=document.createElement("option"); opt.value=key; opt.textContent=text; input.append(opt); });
  else { if(type!=="textarea") input.type=type; if(type==="number") input.step="any"; input.placeholder=placeholder; input.autocomplete=type === "password" ? "new-password" : "off"; input.maxLength=10000; }
  input.value=value; if(min !== null) input.min=min; if(max !== null) input.max=max;
  wrapper.append(input);
  if(hint) { const small=document.createElement("small"); small.textContent=hint; wrapper.append(small); }
  $("options").append(wrapper);
  return input;
}
function clearResult() { if(resultUrl) URL.revokeObjectURL(resultUrl); resultUrl=null; $("download").hidden=true; $("download-link").removeAttribute("href"); }
function setStatus(text, error=false) { $("status").textContent=text; $("status").classList.toggle("error",error); }
function renderSessionTools() {
  const nav=$("session-tools"), list=$("session-tool-list");
  if(!nav || !list) return;
  nav.hidden=!sessionActive;
  $("workspace-body").classList.toggle("has-session-tools",sessionActive);
  list.replaceChildren();
  if(!sessionActive)return;
  $("session-document").textContent=files[0]?.name || (sessionBaseName ? `${sessionBaseName}.pdf` : "Sin PDF cargado");
  for(const tool of tools.filter(item=>SESSION_TOOL_IDS.has(item.id))) {
    const lockInfo = getToolLockInfo(tool.id);
    const button=document.createElement("button");
    button.type="button";
    button.className="session-tool";
    button.classList.toggle("active",tool.id===current.id);
    button.disabled=busy || Boolean(lockInfo);
    button.setAttribute("aria-current",tool.id===current.id?"page":"false");
    const sIco = document.createElement("span");
    sIco.className = "eva-ico eva-ico--inline";
    renderSvgIconInto(sIco, lockInfo ? "lock" : tool.id, tool.icon, "eva-ico-svg--xs");
    const sLbl = document.createElement("span");
    sLbl.textContent = lockInfo ? `${tool.name} (${lockInfo.label})` : tool.name;
    button.append(sIco, sLbl);
    button.addEventListener("click",()=>{
      if (lockInfo) { notifyLockedTool(tool.name, lockInfo); return; }
      openTool(tool,{keepSessionFile:true});
    });
    list.append(button);
  }
}
function openTextEditorSession(file) {
  const params=new URLSearchParams();
  params.set("tool",current?.id==="redact" ? "redact" : current?.id==="annotate" ? "highlight" : "edit");
  if(sessionActive) params.set("session","1");
  if($("workspace").classList.contains("multi-edit-workspace")) params.set("multi","1");
  const target="/editor?"+params;
  if(!file) { window.location.href=target; return; }
  if(!window.saveFileForEditor) {
    throw new Error("No se pudo preparar el PDF para el editor.");
  }
  window.saveFileForEditor(file).then(()=>{
    window.location.href=target;
  }).catch(error=>setStatus("No se pudo abrir el editor: "+error.message,true));
}
document.addEventListener("DOMContentLoaded",async()=>{
  if(new URLSearchParams(window.location.search).get("resume")!=="1")return;
  const file=window.retrieveFileForEditor && await window.retrieveFileForEditor();
  if(!file) {
    $("connection").textContent="No se encontró el PDF para continuar la sesión. Selecciónalo de nuevo.";
    return;
  }
  const editTool=tools.find(tool=>tool.id==="edit");
  if(new URLSearchParams(window.location.search).get("multi")==="1") {
    startMultiEdit();
    openTool(editTool,{keepSessionFile:true});
  } else {
    openTool(editTool);
    sessionActive=true;
  }
  addFiles([file]);
});
function openTool(tool,{keepSessionFile=false}={}) {
  const lockInfo = getToolLockInfo(tool?.id);
  if (lockInfo) {
    notifyLockedTool(tool.name || tool.id, lockInfo);
    return;
  }
  if(!keepSessionFile) {
    files=[];
    sessionActive=false;
    sessionBaseName="";
  }
  current=tool; edits=[]; pageNumber=1; pageCount=1; previewImage=null; previewFile=null;
  if(!keepSessionFile) clearResult();
  setStatus(""); $("process-form").reset(); $("options").replaceChildren();
  const choosingSessionTool=tool.id==="multi_edit";
  $("options").hidden=choosingSessionTool;
  $("process").hidden=choosingSessionTool;
  $("form-footer").hidden=choosingSessionTool;
  $("global-warning").hidden=choosingSessionTool;
  $("workspace").querySelector(".workspace-heading .eyebrow").textContent=
    $("workspace").classList.contains("multi-edit-workspace")
      ? "EDITOR AIO (TODO EN UNO) · UNA SESIÓN · SIN HISTORIAL"
      : "ESPACIO TEMPORAL · SIN HISTORIAL";
  $("workspace-title").textContent=tool.name; $("tool-description").textContent=tool.desc;
  const staleBackend=unavailableInBackend(tool);
  const missing=caps && tool.requires && !caps[tool.requires];
  const missingNmt=tool.id==="translate_layout" && caps && !caps.addons?.nmt_offline && !caps.addons?.loopback_slm && !caps.addons?.edge_ai_opt_in;
  $("tool-warning").hidden=!tool.warning && !missing && !staleBackend && !missingNmt;
  $("tool-warning").textContent=staleBackend
    ? "El servidor EVA PDF en ejecución tiene una versión anterior en memoria que aún no registra esta herramienta. Cierra y reinicia 'servidor local.bat' (o run-lan.ps1) y recarga esta página (Ctrl+F5)."
    : missing
      ? "Este motor aún no está disponible. Contacta al administrador para completar su instalación local."
      : missingNmt
        ? "Modelos neuronales NMT offline (addons/pack-nmt) no detectados: solo disponible glosario básico ES↔EN. Ejecuta deploy\\install-nmt.ps1 para instalar los 20 idiomas."
        : (tool.warning || "");
  $("files").accept=tool.accept || ".pdf"; $("files").multiple=Boolean(tool.multiple && !keepSessionFile);
  $("upload-limits").textContent=uploadLimits(tool);
  if (!["multi_edit","images_to_pdf","office_to_pdf","html_to_pdf","heic_to_jpg","epub_to_pdf","verify_signatures"].includes(tool.id)) field("password","Contraseña actual (si el PDF tiene)",{type:"password"});
  if (["organize","rotate","pdf_to_images","extract_text","watermark","pdf_to_docx","pdf_to_xlsx","pdf_to_pptx","scan_to_office"].includes(tool.id))
    field("pages",tool.id === "organize" ? "Páginas en el orden deseado" : "Páginas a procesar",{placeholder:"Ej. 1,3,5-8",hint:tool.id === "organize" ? "Las páginas omitidas se eliminan. Puedes invertir rangos: 5-1." : "Vacío: todas las páginas (o todas las imágenes cargadas)."});
  if(tool.id==="split") field("groups","Grupos de páginas",{placeholder:"Ej. 1-3;4-6;7",hint:"Separa grupos con punto y coma. Vacío: un PDF por página."});
  if(tool.id==="rotate") field("angle","Ángulo de giro",{choices:[["90","90° a la derecha"],["180","180°"],["270","90° a la izquierda"]],value:"90"});
  if(tool.id==="compress") {
    field("compression","Nivel de compresión",{
      choices:[
        ["medium","Equilibrada (Recomendada - Preserva texto y vectores)"],
        ["low","Baja (Mínima reducción, máxima calidad visual)"],
        ["high","Alta (Máxima reducción preservando texto y vectores)"],
        ["lossless","Estructural, sin pérdida (Compacta estructura interna)"],
        ["raster","Extrema / Rasterizada (120 DPI - Aplana a imagen)"]
      ],
      value:"medium",
      hint:"Las opciones Equilibrada, Baja y Alta optimizan imágenes selectivamente conservando texto seleccionable, fuentes, formularios y enlaces intactos."
    });
  }
  if(["ocr","pdf_to_images"].includes(tool.id)) field("dpi","Resolución (DPI)",{type:"number",value:tool.id==="ocr"?"200":"144",min:tool.id==="ocr"?100:72,max:300});
  if(tool.id==="ocr") field("preprocess","Preparación del escaneo",{choices:[["none","Sin preprocesamiento"],["deskew","Enderezar hasta 5°"],["clean","Enderezar y limpiar en blanco y negro"]],value:"none",hint:"No corrige giros de 90°/180°. La limpieza puede eliminar sellos o trazos tenues; revisa el resultado."});
  if(tool.id==="watermark") field("text","Texto de la marca",{placeholder:"Ej. COPIA DE TRABAJO"});
  if(tool.id==="protect") field("new_password","Nueva contraseña",{type:"password",hint:"Mínimo 8 caracteres, máximo 40 bytes UTF-8. Guárdala: no podemos recuperarla."});
  const pageTools=["extract_pages","delete_pages","number_pages","extract_images","crop","resize","nup","overlay","stamp","grayscale","rasterize","remove_blank","blank_report","pdf_to_svg"];
  if(pageTools.includes(tool.id)) field("pages","Páginas seleccionadas",{placeholder:"Ej. 1,3,5-8",hint:["delete_pages","remove_blank"].includes(tool.id)?"Obligatorio: páginas que confirmas eliminar.":"Vacío: todas."});
  if(tool.id==="number_pages") {
    field("start","Número inicial",{type:"number",value:"1",min:0,max:1000000});
    field("size","Tamaño del número",{type:"number",value:"11",min:6,max:36});
    field("position","Posición",{choices:[["bottom","Abajo"],["top","Arriba"]],value:"bottom"});
  }
  if(["crop","stamp"].includes(tool.id)) for(const [key,label,value] of [
    ["x","Izquierda %","10"],["y","Arriba %",tool.id==="stamp"?"70":"10"],
    ["width","Ancho %",tool.id==="stamp"?"30":"80"],["height","Alto %",tool.id==="stamp"?"15":"80"],
  ]) field(key,label,{type:"number",value,min:key==="width"||key==="height"?1:0,max:100});
  if(tool.id==="stamp") {
    field("remove_background","Eliminar fondo blanco",{
      choices:[["true","Sí, eliminar fondo blanco de papel (firmas manuscritas)"],["false","No, mantener fondo original"]],
      value:"true",
      hint:"Vuelve transparentes los fondos blancos o claros de fotografías o escaneos para que solo resalte el trazo de tinta."
    });
    field("flatten","Aplanar documento",{
      choices:[["false","No, mantener como capa/estampa"],["true","Sí, aplanar permanentemente (bancarizar)"]],
      value:"false",
      hint:"Bancariza e integra permanentemente la firma y campos en el flujo de la página para que nadie pueda extraerla o alterarla."
    });
  }
  if(["resize","nup"].includes(tool.id)) field("paper","Papel de salida",{choices:[["a4","A4"],["letter","Carta"],["legal","Oficio / Legal"]],value:"a4"});
  if(tool.id==="nup") field("per_sheet","Páginas por hoja",{choices:[["2","2"],["4","4"]],value:"4"});
  if(tool.id==="overlay") field("layer","Plantilla",{choices:[["foreground","Encima del documento"],["background","Como fondo"]],value:"foreground"});
  if(tool.id==="dossier") {
    const cover=field("include_cover","Incluir página inicial (portada)",{type:"checkbox"});
    cover.checked=true;
    const title=field("text","Título de la portada",{value:"Expediente documental"});
    cover.addEventListener("change",()=>{title.disabled=!cover.checked;});
  }
  if(tool.id==="fill_form") field("fields","Campos y valores (JSON)",{type:"textarea",value:'{"nombre_del_campo": "valor"}',hint:"Los valores son textos; para casillas usa Off o su estado activo."});
  if(["grayscale","rasterize"].includes(tool.id)) field("dpi","Resolución (DPI)",{type:"number",value:"144",min:72,max:300});
  if(tool.id==="pdf_to_images") field("image_format","Formato",{choices:[["png","PNG"],["jpg","JPEG"],["tiff","TIFF por página"]],value:"png"});
  if(tool.id==="scan_to_office") {
    field("target_format","Formato exportado editable",{choices:[["pptx","PowerPoint editable (.pptx) · Modo Acrobat Pro"],["docx","Word editable (.docx)"],["xlsx","Excel editable (.xlsx)"],["pdf","PDF vectorial + OCR limpio (.pdf)"]],value:"pptx"});
    field("ocr_dpi","Resolución de análisis y OCR",{choices:[["150","150 DPI · Rápido"],["200","200 DPI · Recomendado"],["300","300 DPI · Alta precisión"]],value:"200"});
    field("preprocess","Limpieza previa de escaneo",{choices:[["auto","Automático (enderezado si requiere)"],["deskew","Enderezar inclinación (hasta 5°)"],["clean","Enderezar y limpiar sombras/papel"],["none","Sin preprocesamiento"]],value:"auto"});
    const vt=field("vectorize_tables","Reconocer y reconstruir tablas editables (con y sin bordes)",{type:"checkbox"}); vt.checked=true;
    const vd=field("vectorize_diagrams","Vectorizar formas, cajas y flechas de diagramas",{type:"checkbox"}); vd.checked=true;
    field("ocr_mode","Lectura de texto OCR",{choices:[["auto","Automático (OCR local si es escaneo)"],["force","Forzar nueva lectura OCR en todas las páginas"],["existing_only","Solo capa OCR oculta existente"]],value:"auto"});
  }
  if(["pdf_to_pptx","pdf_to_docx","pdf_to_xlsx"].includes(tool.id)) {
    if(tool.id==="pdf_to_docx"||tool.id==="pdf_to_pptx") {
      field("layout_mode","Modo de reconstrucción",{choices:[["retain","Fidelidad visual exacta (posición fija)"],["flow","Documento fluido editable (párrafos, cabeceras e imágenes separadas)"]],value:"retain"});
    }
    const db=field("detect_borderless","Detectar tablas sin bordes en PDFs digitales",{type:"checkbox"}); db.checked=true;
    if(tool.id==="pdf_to_xlsx") {
      const tc=field("typed_cells","Tipar números, monedas, porcentajes y fechas en Excel",{type:"checkbox"}); tc.checked=true;
    }
    const sem=field("scan_editable_mode","Refinar escaneos y páginas mixtas (OCR + vectores de tablas y diagramas)",{type:"checkbox",hint:"Cuando una página sea escaneada, girada o contenga regiones raster sin texto, ejecuta OCR local, reconstruye tablas y diagramas vectoriales editables y limpia texto fantasma del fondo."});
    sem.checked=true;
    const vd=field("vectorize_diagrams","Vectorizar cajas, conectores y diagramas en páginas escaneadas",{type:"checkbox"}); vd.checked=true;
    field("ocr_dpi","DPI de reconocimiento (solo si es escaneo)",{choices:[["150","150 DPI"],["200","200 DPI (Recomendado)"],["300","300 DPI"]],value:"200"});
    field("preprocess","Preprocesamiento de escaneo",{choices:[["auto","Automático"],["deskew","Enderezar"],["clean","Enderezar + limpiar fondo"],["none","Sin cambios"]],value:"auto"});
    sem.addEventListener("change",()=>{
      const on=sem.checked;
      vd.disabled=!on;
      $("option-ocr_dpi").disabled=!on;
      $("option-preprocess").disabled=!on;
    });
  }
  if(tool.id==="office_to_pdf") {
    field("office_engine","Motor local de conversión",{choices:[["auto","Automático local (LibreOffice / MS Office fallback)"],["ms_office","Microsoft Office local (fidelidad nativa sin macros)"],["libreoffice","LibreOffice headless aislado"]],value:"auto"});
    field("refine_scans","Refinar imágenes escaneadas incrustadas (OCR buscable + vectorizar tablas/diagramas)",{type:"checkbox",hint:"Opcional: si tu archivo de Office contiene capturas o escaneos pegados, intenta reconstruir tablas/diagramas vectoriales y capa de texto buscable en el PDF."});
  }
  if(tool.id==="liquid_compile") field("preset","Tamaño de pantalla objetivo",{choices:[["kindle_6","Kindle 6\""],["mobile","Móvil (320px)"],["tablet_16_9","Tablet 16:9"],["a4","A4"],["letter","Carta"]],value:"kindle_6"});
  if(tool.id==="translate_layout") {
    const fallbackLangs=[
      {code:"es",name:"Español"},{code:"en",name:"Inglés"},{code:"fr",name:"Francés"},
      {code:"pt",name:"Portugués"},{code:"de",name:"Alemán"},{code:"it",name:"Italiano"},
      {code:"zh",name:"Chino"},{code:"ja",name:"Japonés"},{code:"ko",name:"Coreano"},
      {code:"ru",name:"Ruso"},{code:"ar",name:"Árabe"},{code:"hi",name:"Hindi"},
      {code:"nl",name:"Neerlandés"},{code:"pl",name:"Polaco"},{code:"tr",name:"Turco"},
      {code:"sv",name:"Sueco"},{code:"uk",name:"Ucraniano"},{code:"vi",name:"Vietnamita"},
      {code:"id",name:"Indonesio"},{code:"el",name:"Griego"},
    ];
    const langs=Array.isArray(caps?.addons?.nmt_languages) && caps.addons.nmt_languages.length
      ? caps.addons.nmt_languages
      : fallbackLangs;
    const directPairs=new Set(caps?.addons?.nmt_pairs || []);
    const reachablePairs=new Set(caps?.addons?.nmt_reachable_pairs || []);
    const aiReady=Boolean(caps?.addons?.loopback_slm || caps?.addons?.edge_ai_opt_in);
    const nmtReady=Boolean(caps?.addons?.nmt_offline);
    const langChoices=langs.map(l => {
      const tag=(nmtReady && !aiReady && l.nmt_ready === false) ? " · requiere instalar" : "";
      return [l.code, `${l.name} (${l.code.toUpperCase()})${tag}`];
    });
    const srcEl=field("source_lang","Idioma origen",{choices:langChoices,value:"es"});
    const dstEl=field("target_lang","Idioma destino",{choices:langChoices,value:"en",hint:"Cargando estado del motor..."});
    const hintEl=dstEl.closest("label")?.querySelector("small");
    const refreshTranslateHint=() => {
      const s=srcEl.value, d=dstEl.value;
      const pk=`${s}_${d}`;
      if(!hintEl) return;
      if(directPairs.has(pk)) {
        hintEl.textContent=`Motor neuronal CTranslate2 100% offline directo activo (${s.toUpperCase()} → ${d.toUpperCase()}). Incluye OCR automático si el PDF es escaneado.`;
      } else if(reachablePairs.has(pk)) {
        hintEl.textContent=`Motor neuronal CTranslate2 100% offline activo vía puente inglés (${s.toUpperCase()} → EN → ${d.toUpperCase()}). Incluye OCR automático si el PDF es escaneado.`;
      } else if(aiReady) {
        hintEl.textContent=`Traducción multilingüe mediante motor IA configurado (${s.toUpperCase()} → ${d.toUpperCase()}).`;
      } else if((s==="es" && d==="en") || (s==="en" && d==="es")) {
        hintEl.textContent="Modo glosario básico ES↔EN (ejecuta deploy\\install-nmt.ps1 para traducción neuronal completa).";
      } else {
        const need=(s==="en" || d==="en") ? `${s},${d}` : `${s},en,${d}`;
        hintEl.textContent=`Modelo offline no instalado para ${s.toUpperCase()} → ${d.toUpperCase()}. Ejecuta: powershell -ExecutionPolicy Bypass -File .\\deploy\\install-nmt.ps1 -Languages ${need}`;
      }
    };
    srcEl.addEventListener("change", () => {
      if(dstEl.value===srcEl.value) dstEl.value=srcEl.value==="es"?"en":"es";
      refreshTranslateHint();
    });
    dstEl.addEventListener("change", () => {
      if(srcEl.value===dstEl.value) srcEl.value=dstEl.value==="es"?"en":"es";
      refreshTranslateHint();
    });
    refreshTranslateHint();
  }
  if(tool.id==="accessibility_tagger") field("lang","Idioma del árbol PDF/UA",{value:"es-ES"});
  if(tool.id==="anti_track") field("strip_external_uris","Eliminar también enlaces externos http/https",{type:"checkbox"});
  $("editor").hidden=tool.id!=="crop";
  $("signature-editor").hidden=tool.id!=="stamp";
  clearSignature();
  if(tool.id==="edit" || tool.standaloneTab) {
    const tabBtn=document.createElement("button");
    tabBtn.type="button";
    tabBtn.className="primary standalone-tab-btn";
    tabBtn.textContent="Abrir editor Acrobat →";
    tabBtn.addEventListener("click", () => {
      try {
        openTextEditorSession(files[0]);
      } catch(error) { setStatus(error.message,true); }
    });
    $("options").append(tabBtn);
    $("process").textContent="Abrir editor Acrobat →";
  } else {
    $("process").innerHTML='Procesar documento <span aria-hidden="true">→</span>';
  }
  $("process").disabled=Boolean(missing || staleBackend) || !caps;
  renderFiles(); renderEdits(); drawPreview(); renderSessionTools();
  if(!$("workspace").open) $("workspace").showModal();
}
function closeWorkspace() {
  if(busy) { setStatus("Espera a que termine el trabajo. El servidor eliminará sus temporales al finalizar."); return; }
  if(viewController) viewController.abort();
  const wasMultiEdit=$("workspace").classList.contains("multi-edit-workspace");
  $("workspace").close(); $("workspace").classList.remove("multi-edit-workspace");
  if(wasMultiEdit) {
    activeCategory="all";
    renderTools();
  }
  files=[]; edits=[]; sessionActive=false; sessionBaseName=""; previewImage=null; previewFile=null; $("files").value="";
  $("process-form").reset(); clearResult(); renderFiles(); drawPreview();
  $("options").replaceChildren(); $("edit-list").replaceChildren(); clearSignature(); renderSessionTools();
}
$("close-workspace").addEventListener("click", closeWorkspace);
$("workspace").addEventListener("cancel", event => { event.preventDefault(); closeWorkspace(); });
function addFiles(incoming) {
  if(busy) return;
  const selected=Array.from(incoming);
  const singleSessionFile=sessionActive && (SESSION_TOOL_IDS.has(current?.id) || current?.id==="multi_edit");
  if(singleSessionFile && (selected.length>1 || selected.some(file=>!file.name.toLowerCase().endsWith(".pdf")))) {
    setStatus("La sesión de modificaciones solo admite un PDF cada vez.",true);
    $("files").value="";
    return;
  }
  const next=singleSessionFile ? selected.slice(0,1) : current.multiple ? files.concat(selected) : selected.slice(0,1);
  const problem=quotaProblem(next);
  if(problem) { setStatus(problem+" No se agregaron los archivos.",true); $("files").value=""; return; }
  files=next;
  if((current?.id === "edit" || current?.standaloneTab || current?.id === "edit_text_pro")
    && !SESSION_TOOL_IDS.has(current?.id) && files.length > 0) {
    const target = files[0];
    openTextEditorSession(target);
    return;
  }
  if(singleSessionFile && files.length===1 && files[0].name.toLowerCase().endsWith(".pdf")) {
    sessionActive=true;
    sessionBaseName=files[0].name.replace(/\.pdf$/i,"");
    $("files").multiple=false;
  }
  edits=[]; previewImage=null; previewFile=null; pageNumber=1; pageCount=1;
  clearResult(); setStatus(""); renderFiles(); renderEdits(); drawPreview(); renderSessionTools();
}
$("files").addEventListener("change", e => addFiles(e.target.files));
$("dropzone").addEventListener("keydown", event => { if(event.key==="Enter" || event.key===" ") { event.preventDefault(); if(!busy) $("files").click(); } });
["dragenter","dragover"].forEach(name => $("dropzone").addEventListener(name,event => {event.preventDefault(); if(!busy) $("dropzone").classList.add("dragging");}));
["dragleave","drop"].forEach(name => $("dropzone").addEventListener(name,event => {event.preventDefault(); $("dropzone").classList.remove("dragging");}));
$("dropzone").addEventListener("drop", event => addFiles(event.dataTransfer.files));
function renderFiles() {
  $("file-list").replaceChildren();
  files.forEach((file,index) => {
    const row=document.createElement("li"), name=document.createElement("span"), size=document.createElement("span");
    name.className="file-name"; name.textContent=`${index+1}. ${file.name}`;
    size.className="file-size"; size.textContent=(file.size/1024/1024).toFixed(2)+" MB"; row.append(name,size);
    if(current && current.multiple) for(const [label,delta] of [["↑",-1],["↓",1]]) {
      const button=document.createElement("button"); button.type="button"; button.textContent=label; button.disabled=busy || index+delta<0 || index+delta>=files.length;
      button.setAttribute("aria-label",`${delta<0?"Subir":"Bajar"} ${file.name}`);
      button.addEventListener("click",()=>{[files[index],files[index+delta]]=[files[index+delta],files[index]];clearResult();renderFiles();}); row.append(button);
    }
    const remove=document.createElement("button"); remove.type="button"; remove.textContent="×"; remove.disabled=busy; remove.setAttribute("aria-label",`Quitar ${file.name}`);
    remove.addEventListener("click",()=>{ files.splice(index,1); if(!files.length)sessionBaseName=""; edits=[]; previewImage=null;previewFile=null;clearResult();renderFiles();renderEdits();drawPreview();renderSessionTools(); });row.append(remove);
    $("file-list").append(row);
  });
  if(current) $("upload-limits").textContent=uploadLimits(current);
}
function options() {
  const result={};
  $("options").querySelectorAll("input,select,textarea").forEach(input=>{
    if(!input.disabled) result[input.name]=input.type==="checkbox" ? input.checked : input.value;
  });
  if(current.id==="fill_form") {
    try { result.fields=JSON.parse(result.fields); } catch { throw new Error("Los campos deben ser un objeto JSON válido."); }
  }
  return result;
}
function limitLabel(mb) {
  return mb>=1024 ? `${Number((mb/1024).toFixed(1))} GB` : `${mb} MB`;
}
function sizeLabel(bytes) {
  return bytes>=1024**3 ? `${(bytes/1024**3).toFixed(2)} GB` : `${(bytes/1024**2).toFixed(1)} MB`;
}
function quota() {
  const count=current?.bulk ? (caps?.max_batch_files || 200) : (caps?.max_files || 5);
  return {count, perFile:(caps?.max_file_mb || 1024)*1024*1024, total:(caps?.max_upload_mb || 1024)*1024*1024};
}
// Cuota por sesion de procesamiento: maximo de archivos y peso conjunto.
function quotaProblem(list) {
  const limit=quota(), used=list.reduce((sum,file)=>sum+file.size,0);
  if(list.length>limit.count) return `Máximo ${limit.count} archivos por sesión de procesamiento.`;
  if(list.some(file=>file.size>limit.perFile)) return `Cada archivo debe pesar como máximo ${sizeLabel(limit.perFile)}.`;
  if(used>limit.total) return `El peso conjunto (${sizeLabel(used)}) supera el límite de ${sizeLabel(limit.total)} por sesión.`;
  return "";
}
function uploadLimits(tool) {
  const limit=quota(), used=files.reduce((sum,file)=>sum+file.size,0);
  const scope=sessionActive ? `un PDF de hasta ${sizeLabel(limit.perFile)}`
    : tool.bulk ? `tantos archivos como quepan en ${sizeLabel(limit.total)}`
    : tool.multiple ? `hasta ${limit.count} archivos · ${sizeLabel(limit.total)} en conjunto` : `un archivo de hasta ${sizeLabel(limit.perFile)}`;
  const usage=files.length ? ` · usado ${sizeLabel(used)} de ${sizeLabel(limit.total)} (${files.length} ${files.length===1?"archivo":"archivos"})` : "";
  const budget=caps?.timeout_seconds || 120;
  const pages=caps?.max_pages ? `hasta ${caps.max_pages} páginas por PDF` : "sin tope fijo de páginas";
  const recommended=caps?.queue
    ? ` · recomendado: hasta ${caps.queue.recommended_upload_mb} MB en conjunto; desde ${caps.queue.heavy_upload_mb} MB, carga pesada`
    : "";
  return `${scope}${usage} · ${tool.accept || "PDF"} · ${pages} · motor: máximo ${budget} s${recommended}`;
}
function validateFiles() {
  if(!files.length) throw new Error("Selecciona un archivo antes de continuar.");
  const problem=quotaProblem(files); if(problem) throw new Error(problem);
  const allowed=(current.accept || ".pdf").split(",");
  if(files.some(file=>!allowed.some(ext=>file.name.toLowerCase().endsWith(ext)))) throw new Error("Hay un formato no admitido en la selección.");
}
async function send(operation, extra={}, signal) {
  validateFiles();
  const form=new FormData(); files.forEach(file=>form.append("files",file)); form.append("options",JSON.stringify({...options(),...extra}));
  const response=await window.folioProcess(operation,form,{signal});
  if(!response.ok) {
    const json=await response.json().catch(()=>({error:"El servidor rechazó la solicitud."}));
    throw new Error(json.error);
  }
  return response;
}
function setBusy(value) {
  busy=value; $("process-form").setAttribute("aria-busy",String(value));
  $("process-form").querySelectorAll("button,input,select,textarea").forEach(element=>element.disabled=value);
  if(!value) {
    $("process").disabled=!caps || Boolean(current.requires && !caps[current.requires]) || unavailableInBackend(current); renderFiles();
  }
  renderSessionTools();
  if(value) $("process").textContent="Procesando…";
  else if(current?.id==="edit" || current?.standaloneTab) $("process").textContent="Abrir editor Acrobat →";
  else $("process").innerHTML='Procesar documento <span aria-hidden="true">→</span>';
}
$("process-form").addEventListener("submit",async event=>{
  event.preventDefault(); if(busy)return;
  if(current?.id==="multi_edit") return;
  if(!sessionActive) clearResult();
  try{
    if(current.id==="edit" || current.standaloneTab) {
      openTextEditorSession(files[0]);
      return;
    }
    validateFiles();
    if(current.id==="merge" && files.length<2) throw new Error("Selecciona al menos dos PDF.");
    if(["overlay","compare","stamp"].includes(current.id) && files.length!==2) throw new Error("Selecciona exactamente dos archivos en el orden indicado.");
    const payload=options();
    setBusy(true); setStatus("Enviando al servidor. El aviso mostrará la espera o el procesamiento…");
    // Los controles deshabilitados no se serializan con FormData; options se toma explícitamente.
    const response=await send(current.operation || current.id,payload);
    const blob=await response.blob();
    if(!["complete","on-delivery"].includes(response.headers.get("X-PDF-Cleanup"))) throw new Error("El servidor no confirmó la eliminación temporal.");
    if(sessionActive) {
      if(!response.headers.get("Content-Type")?.toLowerCase().includes("application/pdf")) {
        throw new Error("Esta acción no devolvió un PDF y no puede continuar dentro de la sesión.");
      }
      files=[new File([blob],`${sessionBaseName} (sesion).pdf`,{type:"application/pdf"})];
      $("files").value="";
      renderFiles();
      renderSessionTools();
    }
    clearResult();
    resultUrl=URL.createObjectURL(blob); const link=$("download-link"); link.href=resultUrl;
    const disposition=response.headers.get("Content-Disposition") || "";
    const match=disposition.match(/filename="?([^";]+)"?/); link.download=match ? match[1] : "resultado";
    $("result-notice").textContent=response.headers.get("X-PDF-Notice") || "Documento procesado correctamente.";
    $("download").hidden=false; setStatus(sessionActive
      ? "Listo. El PDF actualizado está disponible para la siguiente modificación de esta sesión."
      : "Listo. Los originales y temporales ya se eliminaron del servidor.");
    $("option-password") && ($("option-password").value=""); $("option-new_password") && ($("option-new_password").value="");
    link.focus();
  }catch(error){setStatus(error instanceof TypeError ? "Se perdió la conexión. El servidor continuará la limpieza al finalizar; vuelve a intentar cuando esté disponible." : error.message,true);}
  finally{setBusy(false);}
});
async function loadPreview(nextPage=pageNumber) {
  if(busy)return;
  try {
    validateFiles(); const payload=options(); viewController=new AbortController();
    setBusy(true); setStatus("Creando vista previa temporal…");
    const response=await send("inspect",{...payload,page:nextPage},viewController.signal); const data=await response.json();
    const image=new Image();
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error("No se pudo mostrar la vista previa."));image.src="data:image/jpeg;base64,"+data.image;});
    previewImage=image; previewFile=files[0];pageNumber=data.page;pageCount=data.pages;drawPreview();
    setStatus("Vista lista. Dibuja una caja o usa las coordenadas por teclado.");
  }catch(error){if(error.name!=="AbortError")setStatus(error.message,true);}
  finally{viewController=null;setBusy(false);}
}
$("load-preview").addEventListener("click",()=>loadPreview());
$("previous").addEventListener("click",()=>{if(pageNumber>1)loadPreview(pageNumber-1);});
$("next").addEventListener("click",()=>{if(pageNumber<pageCount)loadPreview(pageNumber+1);});
function drawPreview(draft=null) {
  const canvas=$("preview"), ctx=canvas.getContext("2d");
  if(!previewImage) {canvas.width=600;canvas.height=180;ctx.clearRect(0,0,600,180);ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue("--paper-muted").trim();ctx.font="16px Segoe UI";ctx.textAlign="center";ctx.fillText("Carga un PDF para abrir su vista previa",300,95);return;}
  canvas.width=previewImage.naturalWidth;canvas.height=previewImage.naturalHeight;
  ctx.drawImage(previewImage,0,0);
  const display=edits.filter(edit=>edit.page===pageNumber);if(draft)display.push(draft);
  for(const edit of display){
    const {x,y,w,h}=edit;ctx.fillStyle=edit.kind==="redact"?"rgba(0,0,0,.85)":"rgba(98,89,170,.14)";
    ctx.strokeStyle=edit.kind==="redact"?"#333":"#6259aa";ctx.lineWidth=2;
    ctx.fillRect(x*canvas.width,y*canvas.height,w*canvas.width,h*canvas.height);
    ctx.strokeRect(x*canvas.width,y*canvas.height,w*canvas.width,h*canvas.height);
  }
  $("page-label").textContent=`Página ${pageNumber} de ${pageCount}`;
}
function point(event) {const rect=$("preview").getBoundingClientRect();return{x:Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width)),y:Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height))};}
function makeEdit(box) {return {...box,kind:"highlight",page:pageNumber};}
function appendEdit(box) {
  if(busy || !previewImage || previewFile!==files[0]) {setStatus("Carga la vista previa primero.",true);return;}
  const edit=makeEdit(box);
  if(current.id!=="crop") return;
  if(!Object.values(box).every(Number.isFinite) || box.w<=0 || box.h<=0 || box.x<0 || box.y<0 || box.x+box.w>1.001 || box.y+box.h>1.001){setStatus("La caja debe quedar dentro de la página.",true);return;}
  for(const [key,value] of Object.entries({x:box.x,y:box.y,width:box.w,height:box.h})) $("option-"+key).value=(value*100).toFixed(2);
  edits=[edit];clearResult();renderEdits();drawPreview();setStatus("Zona de recorte elegida. Procesa para aplicarla a la selección de páginas.");
}
$("preview").addEventListener("pointerdown",event=>{if(!previewImage || busy)return;pointerStart=point(event);$("preview").setPointerCapture(event.pointerId);});
$("preview").addEventListener("pointermove",event=>{if(!pointerStart)return;const end=point(event);drawPreview(makeEdit({x:Math.min(pointerStart.x,end.x),y:Math.min(pointerStart.y,end.y),w:Math.abs(end.x-pointerStart.x),h:Math.abs(end.y-pointerStart.y)}));});
$("preview").addEventListener("pointerup",event=>{if(!pointerStart)return;const end=point(event),start=pointerStart;pointerStart=null;const box={x:Math.min(start.x,end.x),y:Math.min(start.y,end.y),w:Math.abs(end.x-start.x),h:Math.abs(end.y-start.y)};if(box.w>.005&&box.h>.005)appendEdit(box);else drawPreview();});
$("preview").addEventListener("pointercancel",()=>{pointerStart=null;drawPreview();});
$("add-box").addEventListener("click",()=>appendEdit({x:Number($("box-x").value)/100,y:Number($("box-y").value)/100,w:Number($("box-w").value)/100,h:Number($("box-h").value)/100}));
function renderEdits() {
  $("edit-list").replaceChildren();
  edits.forEach((edit,index)=>{
    const li=document.createElement("li"),span=document.createElement("span"),remove=document.createElement("button");
    span.className="file-name";span.textContent=`Pág. ${edit.page}: zona de recorte`;
    remove.type="button";remove.textContent="Quitar";remove.addEventListener("click",()=>{if(busy)return;edits.splice(index,1);clearResult();renderEdits();drawPreview();});
    li.append(span,remove);$("edit-list").append(li);
  });
}
window.addEventListener("pagehide",()=>{clearResult();files=[];edits=[];previewImage=null;previewFile=null;stopCamera();clearSignature();});
renderTools();
fetch("/api/capabilities").then(response=>{if(!response.ok)throw new Error();return response.json();}).then(data=>{
  caps=data;
  featureFlags = (data && data.feature_flags && typeof data.feature_flags === "object") ? data.feature_flags : {};
  const nmtReadyCount = Array.isArray(data.addons?.nmt_languages) ? data.addons.nmt_languages.filter(l => l.nmt_ready).length : 0;
  const engines=[data.office?"Office listo":"Office pendiente",data.ocr?"OCR listo":"OCR pendiente",data.addons?.nmt_offline?`Traducción offline (${nmtReadyCount || 2} idiomas)`:"Traducción NMT pendiente"];
  if (data.scanners && data.scanners.available) engines.push(`Escáner listo (${data.scanners.count})`);
  const hasStaleTools=tools.some(unavailableInBackend);
  const isLanHttp = location.protocol === "http:" && !["localhost", "127.0.0.1", "::1"].includes(location.hostname);
  $("connection").textContent=`Motor local conectado · ${engines.join(" · ")} · ${limitLabel(data.max_upload_mb)} por sesión` +
    (hasStaleTools ? " · ⚠ Servidor en memoria desactualizado: reinicia 'servidor local.bat' y recarga (Ctrl+F5)." : "") +
    (isLanHttp ? " · ⚠ Acceso LAN sin cifrar (HTTP): active HTTPS/TLS en el servidor para proteger contraseñas y documentos." : "");
  renderTools();
  updateAdminTriggerBadge();
  applyDesktopCapabilities(data);
  applyModuleLocks();
  const blockedParam = new URLSearchParams(window.location.search).get("blocked");
  if (blockedParam) {
    const bLock = getToolLockInfo(blockedParam);
    const bTool = tools.find(x => x.id === blockedParam);
    if (bLock) notifyLockedTool(bTool ? bTool.name : blockedParam, bLock);
  }
  if($("workspace").open && current) {
    $("process").disabled=Boolean(current.requires && !caps[current.requires]) || unavailableInBackend(current);
    $("upload-limits").textContent=uploadLimits(current);
  }
}).catch(()=>{$("connection").textContent="Sin conexión con el motor. Recarga la página cuando el servidor esté disponible.";});

let signatureDrawing=false, signatureHasInk=false, cameraStream=null, cameraStarting=false;
function clearSignature() {
  const canvas=$("signature-pad");
  canvas.getContext("2d").clearRect(0,0,canvas.width,canvas.height);
  signatureHasInk=false; signatureDrawing=false;
}
function signaturePoint(event) {
  const rect=$("signature-pad").getBoundingClientRect();
  return {x:(event.clientX-rect.left)*600/rect.width,y:(event.clientY-rect.top)*180/rect.height};
}
$("signature-pad").addEventListener("pointerdown",event=>{
  if(busy)return;
  const ctx=$("signature-pad").getContext("2d"),point=signaturePoint(event);
  ctx.beginPath();ctx.moveTo(point.x,point.y);ctx.strokeStyle="#111";ctx.lineWidth=2;ctx.lineCap="round";
  signatureDrawing=true;$("signature-pad").setPointerCapture(event.pointerId);
});
$("signature-pad").addEventListener("pointermove",event=>{
  if(!signatureDrawing || busy)return;
  const ctx=$("signature-pad").getContext("2d"),point=signaturePoint(event);
  ctx.lineTo(point.x,point.y);ctx.stroke();signatureHasInk=true;
});
for(const name of ["pointerup","pointercancel"]) $("signature-pad").addEventListener(name,()=>signatureDrawing=false);
$("signature-clear").addEventListener("click",()=>{if(!busy)clearSignature();});
$("signature-use").addEventListener("click",()=>{
  if(busy)return;
  if(!signatureHasInk){setStatus("Dibuja una firma primero.",true);return;}
  if(files.length!==1 || !files[0].name.toLowerCase().endsWith(".pdf")){setStatus("Selecciona primero un solo PDF; luego usa la firma.",true);return;}
  $("signature-pad").toBlob(blob=>{
    if(!blob || busy || !current || current.id!=="stamp")return;
    addFiles([new File([blob],"firma-visual.png",{type:"image/png"})]);
    setStatus("Firma añadida como segundo archivo. Ajusta sus porcentajes y procesa el PDF.");
  },"image/png");
});
function stopCamera() {
  if(cameraStream) cameraStream.getTracks().forEach(track=>track.stop());
  cameraStream=null;$("camera-video").srcObject=null;
}
function closeCamera() { stopCamera();if($("camera-dialog").open)$("camera-dialog").close(); }
$("camera-close").addEventListener("click",closeCamera);
$("camera-dialog").addEventListener("cancel",event=>{event.preventDefault();closeCamera();});
document.addEventListener("visibilitychange",()=>{if(document.hidden)closeCamera();});
async function captureFile(video,name) {
  if(!video.videoWidth || !video.videoHeight)throw new Error("La fuente de vídeo aún no está lista.");
  const ratio=Math.min(1,2400/Math.max(video.videoWidth,video.videoHeight));
  const canvas=document.createElement("canvas");canvas.width=Math.round(video.videoWidth*ratio);canvas.height=Math.round(video.videoHeight*ratio);
  canvas.getContext("2d").drawImage(video,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.92));
  canvas.width=1;canvas.height=1;
  if(!blob)throw new Error("No se pudo crear la imagen.");
  return new File([blob],name,{type:"image/jpeg"});
}
let desktopStatusActionHandler = null;
function setDesktopStatus(message, {isError = false, actionLabel = "", onAction = null} = {}) {
  const box = $("desktop-status");
  const textEl = $("desktop-status-text");
  const actionBtn = $("desktop-status-action");
  if (!box || !textEl) return;
  if (!message) {
    box.hidden = true;
    box.classList.remove("is-error");
    desktopStatusActionHandler = null;
    if (actionBtn) actionBtn.hidden = true;
    return;
  }
  textEl.textContent = message;
  box.classList.toggle("is-error", Boolean(isError));
  box.hidden = false;
  desktopStatusActionHandler = typeof onAction === "function" ? onAction : null;
  if (actionBtn) {
    if (actionLabel && desktopStatusActionHandler) {
      actionBtn.textContent = actionLabel;
      actionBtn.hidden = false;
    } else {
      actionBtn.hidden = true;
    }
  }
}
$("desktop-status-action")?.addEventListener("click", () => {
  if (typeof desktopStatusActionHandler === "function") desktopStatusActionHandler();
});

const DESKTOP_ACTIONS_INFO = {
  "desktop-scan": {
    id: "desktop-scan",
    icon: "🖥️",
    name: "Complemento Windows · Escáner WIA",
    tierLabel: "Hardware local",
    detail: "Abre el asistente nativo de escaneo WIA de Windows en tu equipo para digitalizar hojas desde tu escáner físico y guardarlas en PNG de alta calidad. Desde otro equipo de la red descarga el complemento local EVA-Desktop.ps1.",
    io: "Entrada: Escáner WIA físico · Salida: Imagen PNG local → Imágenes a PDF",
  },
  "camera-open": {
    id: "camera-open",
    icon: "📷",
    name: "Tomar foto para PDF",
    tierLabel: "Cámara local",
    detail: "Activa la cámara de tu equipo o dispositivo para fotografiar documentos, facturas o actas y cargarlos automáticamente en la herramienta Imágenes a PDF. En conexiones HTTP sin HTTPS abre el selector nativo de cámara/foto.",
    io: "Entrada: Cámara o fotografía · Salida: Foto cargada en Imágenes a PDF",
  },
  "screen-capture": {
    id: "screen-capture",
    icon: "🖼️",
    name: "Capturar pantalla para PDF",
    tierLabel: "Captura local",
    detail: "Captura una ventana, pestaña o pantalla completa directamente desde el navegador y envía la imagen automáticamente a Imágenes a PDF para convertirla en PDF. Requiere HTTPS o localhost (en HTTP facilita abrir Imágenes a PDF).",
    io: "Entrada: Ventana o pantalla · Salida: Captura cargada en Imágenes a PDF",
  },
  "desktop-print": {
    id: "desktop-print",
    icon: "🖨️",
    name: "Imprimir documento",
    tierLabel: "Impresión local",
    detail: "Abre el selector de archivos PDF para enviarlo a tu impresora física de Windows o a Microsoft Print to PDF. Desde otros equipos de la LAN permite seleccionar un PDF local y abrirlo en una pestaña lista para imprimir con Ctrl+P.",
    io: "Entrada: Archivo .pdf local · Salida: Cola de impresión local",
  },
  "desktop-help": {
    id: "desktop-help",
    icon: "❓",
    name: "¿Cómo usar esta función?",
    tierLabel: "Guía rápida",
    detail: "Abre la guía paso a paso con el listado de dispositivos detectados en el equipo y explica cómo usar el escáner WIA, la cámara, la captura de pantalla y la impresión local.",
    io: "Ventana de ayuda interactiva · Sin envío de archivos",
  },
};

function attachDesktopActionTooltips() {
  Object.entries(DESKTOP_ACTIONS_INFO).forEach(([id, info]) => {
    const btn = $(id);
    if (!btn || btn.dataset.tooltipBound === "1") return;
    btn.dataset.tooltipBound = "1";
    btn.title = info.detail;
    btn.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "touch") scheduleToolTooltip(info, btn, 150);
    });
    btn.addEventListener("pointerleave", hideToolTooltip);
    btn.addEventListener("pointerdown", hideToolTooltip);
    btn.addEventListener("focus", () => {
      if (btn.matches(":focus-visible")) scheduleToolTooltip(info, btn, 60);
    });
    btn.addEventListener("blur", hideToolTooltip);
  });
}
attachDesktopActionTooltips();

function waitForVideoReady(video, timeoutMs = 4000) {
  if (video.videoWidth > 0 && video.videoHeight > 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (fn, arg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeEventListener("loadedmetadata", onReady);
      video.removeEventListener("loadeddata", onReady);
      fn(arg);
    };
    const onReady = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) done(resolve);
    };
    const timer = setTimeout(() => {
      if (video.videoWidth > 0 && video.videoHeight > 0) done(resolve);
      else done(reject, new Error("La fuente de vídeo aún no está lista. Inténtalo de nuevo."));
    }, timeoutMs);
    video.addEventListener("loadedmetadata", onReady);
    video.addEventListener("loadeddata", onReady);
  });
}

function openImagesToPdfWithFiles(fileList) {
  const imgTool = tools.find((tool) => tool.id === "images_to_pdf");
  if (!imgTool) return;
  openTool(imgTool);
  if (fileList && fileList.length) {
    addFiles(Array.from(fileList));
  }
}

$("desktop-photo-fallback")?.addEventListener("change", (e) => {
  const picked = e.target.files;
  if (!picked || !picked.length) return;
  openImagesToPdfWithFiles(picked);
  setDesktopStatus("Imagen cargada en Imágenes a PDF. Pulsa Procesar documento para generar tu PDF.");
  e.target.value = "";
});

$("desktop-print-fallback")?.addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const blobUrl = URL.createObjectURL(file);
  const win = window.open(blobUrl, "_blank");
  if (win) {
    setDesktopStatus(`PDF "${file.name}" abierto en una nueva pestaña. Usa Ctrl+P para elegir tu impresora e imprimir.`);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
  } else {
    URL.revokeObjectURL(blobUrl);
    setDesktopStatus("El navegador bloqueó la pestaña emergente para imprimir. Permite ventanas emergentes o abre el PDF directamente con Ctrl+P.", {isError: true});
  }
  e.target.value = "";
});

function captureError(error) {
  const messages = {
    NotAllowedError: "Permiso denegado o captura cancelada. No se tomó ninguna imagen.",
    NotFoundError: "No se encontró una cámara o fuente compatible en este equipo.",
    NotReadableError: "El dispositivo está ocupado por otra aplicación o no puede utilizarse.",
    AbortError: "La captura fue cancelada antes de completarse.",
  };
  const msg = messages[error?.name] || error?.message || "No se pudo completar la captura.";
  setDesktopStatus(msg, {isError: true});
  if ($("connection")) $("connection").textContent = msg;
}

$("camera-open").addEventListener("click", async () => {
  if (cameraStarting) return;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    setDesktopStatus(
      "La cámara en vivo del navegador requiere HTTPS o localhost. Selecciona o toma una foto desde tu equipo para cargarla directamente en Imágenes a PDF.",
      {
        actionLabel: "📷 Elegir / tomar foto",
        onAction: () => $("desktop-photo-fallback")?.click(),
      }
    );
    $("desktop-photo-fallback")?.click();
    return;
  }
  cameraStarting = true;
  stopCamera();
  setDesktopStatus("Solicitando acceso a la cámara local…");
  $("camera-status").textContent = "Solicitando permiso…";
  $("camera-shot").disabled = true;
  $("camera-dialog").showModal();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: "environment"}, width: {ideal: 1920}, height: {ideal: 1080}}, audio: false});
    if (!$("camera-dialog").open || document.hidden) { stream.getTracks().forEach((track) => track.stop()); return; }
    cameraStream = stream;
    $("camera-video").srcObject = stream;
    await $("camera-video").play();
    await waitForVideoReady($("camera-video"));
    $("camera-status").textContent = "Cámara activa. Pulsa Capturar cuando estés listo.";
    $("camera-shot").disabled = false;
    setDesktopStatus("Cámara activa. Captura tu documento para convertirlo a PDF.");
  } catch (error) {
    closeCamera();
    captureError(error);
  } finally {
    cameraStarting = false;
  }
});

$("camera-shot").addEventListener("click", async () => {
  $("camera-shot").disabled = true;
  try {
    const file = await captureFile($("camera-video"), "captura-camara.jpg");
    closeCamera();
    openImagesToPdfWithFiles([file]);
    setDesktopStatus("Foto capturada y cargada en Imágenes a PDF.");
  } catch (error) {
    closeCamera();
    captureError(error);
  }
});

$("screen-capture").addEventListener("click", async () => {
  if (!window.isSecureContext || !navigator.mediaDevices?.getDisplayMedia) {
    setDesktopStatus(
      "La captura directa de pantalla desde el navegador requiere HTTPS o localhost. En HTTP LAN puedes capturar con Win+Shift+S, guardar la imagen y cargarla en Imágenes a PDF.",
      {
        isError: true,
        actionLabel: "Abrir Imágenes a PDF",
        onAction: () => openImagesToPdfWithFiles([]),
      }
    );
    return;
  }
  let stream = null, video = null;
  setDesktopStatus("Selecciona la ventana o pantalla que deseas capturar…");
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({video: true, audio: false});
    video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    await waitForVideoReady(video);
    const file = await captureFile(video, "captura-pantalla.jpg");
    openImagesToPdfWithFiles([file]);
    setDesktopStatus("Captura de pantalla realizada y cargada en Imágenes a PDF.");
  } catch (error) {
    captureError(error);
  } finally {
    if (stream) stream.getTracks().forEach((track) => track.stop());
    if (video) video.srcObject = null;
  }
});

function applyDesktopCapabilities(data) {
  if (!data || !data.scanners || !data.scanners.available) {
    const desc = $("construction-description");
    if (desc) desc.textContent = "No se detectaron controladores de escáner en este equipo. Conecte un escáner WIA o instale su controlador para habilitar estas funciones.";
    return;
  }
  const devicesText = data.scanners.devices && data.scanners.devices.length
    ? data.scanners.devices.join(", ")
    : "Controlador WIA / Image instalado";
  const eyebrow = $("desktop-eyebrow");
  if (eyebrow) eyebrow.innerHTML = '<span></span>MÓDULO LOCAL · DISPOSITIVOS DETECTADOS';
  const notice = $("desktop-notice");
  if (notice) notice.classList.add("active");
  const code = $("desktop-code");
  if (code) code.textContent = "EVA PDF ENTERPRISE / HARDWARE: VINCULADO";
  const heading = $("desktop-heading");
  if (heading) heading.textContent = "Dispositivos Habilitados";
  const desc = $("construction-description");
  if (desc) desc.textContent = `Controlador(es) de escáner detectados: ${devicesText}. Las funciones de escaneo local, cámara para PDF e impresión están activas.`;
  const caption = $("desktop-caption");
  if (caption) caption.textContent = "HARDWARE LOCAL VINCULADO · PROCESAMIENTO PRIVADO";
  const legend = $("desktop-legend");
  if (legend) legend.textContent = "Herramientas de escritorio activas (pasa el cursor sobre cada botón para ver qué hace):";
  const actions = $("desktop-actions");
  if (actions) {
    actions.disabled = false;
    actions.removeAttribute("disabled");
    actions.classList.add("enabled");
    actions.setAttribute("aria-label", "Herramientas de escritorio activas");
    for (const btn of actions.querySelectorAll("button")) {
      btn.disabled = false;
      btn.removeAttribute("disabled");
    }
  }
  const detectedList = $("desktop-detected-list");
  if (detectedList) detectedList.textContent = `Dispositivos detectados: ${devicesText}`;
  attachDesktopActionTooltips();
}

$("desktop-help")?.addEventListener("click", () => {
  hideToolTooltip();
  const guide = $("desktop-guide-dialog");
  if (guide && !guide.open) guide.showModal();
});
$("close-desktop-guide")?.addEventListener("click", () => {
  $("desktop-guide-dialog")?.close();
});
$("desktop-guide-ok")?.addEventListener("click", () => {
  $("desktop-guide-dialog")?.close();
});
$("desktop-guide-dialog")?.addEventListener("click", (e) => {
  if (e.target === $("desktop-guide-dialog")) $("desktop-guide-dialog").close();
});

$("desktop-scan")?.addEventListener("click", async () => {
  hideToolTooltip();
  const btn = $("desktop-scan");
  if (btn) btn.disabled = true;
  setDesktopStatus("Abriendo asistente de escaneo local WIA en Windows…");
  try {
    const res = await fetch("/desktop/launch/Scan", {
      method: "POST",
      headers: {"X-PDF-Client": BUILD},
    });
    const result = await res.json().catch(() => ({}));
    if (res.ok && result.ok) {
      setDesktopStatus(
        "✓ Asistente de escaneo WIA iniciado en tu equipo. Guarda la imagen escaneada y conviértela con Imágenes a PDF.",
        {
          actionLabel: "Abrir Imágenes a PDF",
          onAction: () => openImagesToPdfWithFiles([]),
        }
      );
    } else if (result.local_only) {
      setDesktopStatus(
        "⬇ Estás accediendo desde otro equipo de la red: se descargó EVA-Desktop.ps1. Ejecútalo con clic derecho → Ejecutar con PowerShell para escanear con tu escáner local.",
        {
          actionLabel: "Abrir Imágenes a PDF",
          onAction: () => openImagesToPdfWithFiles([]),
        }
      );
      window.location.href = "/desktop/download";
    } else {
      setDesktopStatus(result.error || `No se pudo iniciar el escáner (HTTP ${res.status}).`, {isError: true});
    }
  } catch {
    setDesktopStatus("No se pudo conectar con el lanzador local; descargando complemento EVA-Desktop.ps1…");
    window.location.href = "/desktop/download";
  } finally {
    if (btn) btn.disabled = false;
  }
});

$("desktop-print")?.addEventListener("click", async () => {
  hideToolTooltip();
  const btn = $("desktop-print");
  if (btn) btn.disabled = true;
  setDesktopStatus("Abriendo selector de impresión local…");
  try {
    const res = await fetch("/desktop/launch/Print", {
      method: "POST",
      headers: {"X-PDF-Client": BUILD},
    });
    const result = await res.json().catch(() => ({}));
    if (res.ok && result.ok) {
      setDesktopStatus("✓ Selector de impresión local abierto en Windows. Elige el PDF que deseas enviar a tu impresora.");
    } else if (result.local_only) {
      setDesktopStatus(
        "Selecciona el archivo PDF de tu equipo para abrirlo en una pestaña lista para imprimir con Ctrl+P.",
        {
          actionLabel: "🖨️ Seleccionar PDF",
          onAction: () => $("desktop-print-fallback")?.click(),
        }
      );
      $("desktop-print-fallback")?.click();
    } else {
      setDesktopStatus(result.error || `No se pudo iniciar la impresión (HTTP ${res.status}).`, {isError: true});
    }
  } catch {
    setDesktopStatus("Selecciona el archivo PDF local para abrirlo e imprimir con Ctrl+P.");
    $("desktop-print-fallback")?.click();
  } finally {
    if (btn) btn.disabled = false;
  }
});

window.openToolById = function(toolId, file) {
  const lockInfo = getToolLockInfo(toolId);
  if (lockInfo) {
    const match = toolId === "multi_edit" ? MULTI_EDIT_START : tools.find(x => x.id === toolId);
    notifyLockedTool(match ? match.name : toolId, lockInfo);
    return true;
  }
  if (toolId === "multi_edit") {
    startMultiEdit();
    if (file) {
      setTimeout(() => {
        try { addFiles([file]); } catch(e){}
      }, 80);
    }
    return true;
  }
  const t = tools.find(x => x.id === toolId);
  if (!t) return false;
  if (t.workspaceUrl) {
    window.location.href = t.workspaceUrl;
    return true;
  }
  openTool(t);
  if (file) {
    setTimeout(() => {
      try { addFiles([file]); } catch(e){}
    }, 80);
  }
  return true;
};

window.getEvaToolsCatalog = function() {
  const multiLock = getToolLockInfo(MULTI_EDIT_START.id);
  const multiItem = {
    id: MULTI_EDIT_START.id,
    name: MULTI_EDIT_START.name,
    icon: MULTI_EDIT_START.icon,
    category: MULTI_EDIT_START.category,
    level: MULTI_EDIT_START.level,
    levelLabel: "Editor AIO (todo en uno)",
    desc: MULTI_EDIT_START.desc,
    detail: MULTI_EDIT_START.desc,
    keywords: "multiple sesion cadena editar varias funciones",
    io: "Entrada: .pdf · Salida: PDF editado en sesión",
    workspaceUrl: null,
    unavailable: false,
    pendingMotor: false,
    lockedState: multiLock ? multiLock.state : null,
    lockedLabel: multiLock ? multiLock.label : "",
    lockedNote: multiLock ? multiLock.note : "",
  };
  return [multiItem].concat(tools.map((t) => {
    const tLock = getToolLockInfo(t.id);
    return {
      id: t.id,
      name: t.name,
      icon: t.icon,
      category: t.category,
      level: t.level || "basic",
      levelLabel: LEVEL_LABELS[t.level] || "Local",
      desc: t.desc || "",
      detail: t.detail || "",
      keywords: t.keywords || "",
      io: t.io || "",
      workspaceUrl: t.workspaceUrl || null,
      unavailable: Boolean(unavailableInBackend(t)),
      pendingMotor: Boolean(caps && t.requires && !caps[t.requires]),
      lockedState: tLock ? tLock.state : null,
      lockedLabel: tLock ? tLock.label : "",
      lockedNote: tLock ? tLock.note : "",
    };
  }));
};

// =========================================================================
// CONSOLA ADMINISTRATIVA: HABILITAR / INHABILITAR FUNCIONES
// =========================================================================
function getAllManagedFeatures() {
  const extraModules = [
    { id: "multi_edit", name: "Editor AIO (todo en uno)", icon: "tier_aio", levelLabel: "Módulo de sesión" },
    { id: "eva_copilot", name: "Copiloto IA Local", icon: "console_doc", levelLabel: "Asistente local" },
    { id: "desktop_tools", name: "Escritorio, cámara e impresión", icon: "console_doc", levelLabel: "Módulo local" },
  ];
  return tools.map((t) => ({
    id: t.id,
    name: t.name,
    icon: t.id,
    levelLabel: LEVEL_LABELS[t.level] || "Local",
  })).concat(extraModules);
}

function updateAdminTriggerBadge() {
  const btn = $("eva-admin-btn");
  if (!btn) return;
  const blockedCount = Object.keys(featureFlags || {}).length;
  btn.classList.toggle("is-admin", Boolean(adminSession.is_admin));
  const icoSpan = document.createElement("span");
  icoSpan.className = "eva-ico eva-ico--inline";
  icoSpan.setAttribute("aria-hidden", "true");
  renderSvgIconInto(icoSpan, adminSession.is_admin ? "shield" : "lock", "", "eva-ico-svg--sm");
  const textSpan = document.createElement("span");
  if (adminSession.is_admin) {
    textSpan.textContent = blockedCount > 0 ? `Admin (${blockedCount})` : "Admin";
    btn.title = `Sesión administrativa activa (${adminSession.nombre || adminSession.username}) · Gestionar funciones`;
  } else {
    textSpan.textContent = "Admin";
    btn.title = "Acceso Administrador · Habilitar o inhabilitar funciones";
  }
  btn.replaceChildren(icoSpan, textSpan);
}

async function checkAdminSession() {
  try {
    const res = await fetch("/api/admin/session", { credentials: "same-origin" });
    if (res.ok) {
      const data = await res.json();
      adminSession = {
        is_admin: Boolean(data.is_admin),
        username: data.username || "",
        nombre: data.nombre || "",
      };
      updateAdminTriggerBadge();
    }
  } catch (_) {}
}

function renderAdminFeatureList() {
  const listEl = $("eva-admin-list");
  const statsEl = $("eva-admin-stats");
  const metaEl = $("eva-admin-user-meta");
  if (!listEl || !statsEl) return;

  if (metaEl) {
    metaEl.textContent = `Sesión activa: ${adminSession.nombre || adminSession.username || "ADMINISTRADOR"} · Los cambios se aplican de inmediato para todos los usuarios.`;
  }

  const allItems = getAllManagedFeatures();
  let devCount = 0;
  let maintCount = 0;
  for (const item of allItems) {
    const lock = getToolLockInfo(item.id);
    if (lock?.state === "development") devCount += 1;
    else if (lock?.state === "maintenance") maintCount += 1;
  }
  const enabledCount = allItems.length - devCount - maintCount;

  statsEl.replaceChildren();
  const makeStat = (text, extraCls = "", iconKey = "") => {
    const s = document.createElement("span");
    s.className = "eva-admin-stat" + (extraCls ? " " + extraCls : "");
    if (iconKey) {
      const iEl = document.createElement("span");
      iEl.className = "eva-ico eva-ico--inline";
      renderSvgIconInto(iEl, iconKey, "", "eva-ico-svg--xs");
      s.append(iEl);
    }
    const tEl = document.createElement("span");
    tEl.textContent = text;
    s.append(tEl);
    return s;
  };
  statsEl.append(
    makeStat(`Total: ${allItems.length}`),
    makeStat(`Habilitadas: ${enabledCount}`, "", "check"),
    makeStat(`En desarrollo: ${devCount}`, "eva-admin-stat--dev", "alert_cone"),
    makeStat(`En Mantenimiento: ${maintCount}`, "eva-admin-stat--maint", "wrench")
  );

  const q = normalized(($("eva-admin-search")?.value || "").trim());
  const filtered = allItems.filter((item) => {
    const lock = getToolLockInfo(item.id);
    const st = lock ? lock.state : "enabled";
    if (adminFilterState !== "all" && st !== adminFilterState) return false;
    if (!q) return true;
    return normalized(`${item.name} ${item.id} ${item.levelLabel}`).includes(q);
  });

  listEl.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "eva-admin-desc";
    empty.textContent = "No hay funciones que coincidan con el filtro seleccionado.";
    listEl.append(empty);
    return;
  }

  for (const item of filtered) {
    const lock = getToolLockInfo(item.id);
    const currentState = lock ? lock.state : "enabled";
    const row = document.createElement("div");
    row.className = "eva-admin-row" + (lock ? ` is-${lock.state}` : "");

    const info = document.createElement("div");
    info.className = "eva-admin-row-info";
    const ico = document.createElement("span");
    ico.className = "eva-admin-row-icon";
    ico.setAttribute("aria-hidden", "true");
    renderSvgIconInto(ico, item.id, item.icon, "eva-ico-svg--sm");
    const txt = document.createElement("div");
    txt.className = "eva-admin-row-text";
    const nameEl = document.createElement("strong");
    nameEl.textContent = item.name;
    const subEl = document.createElement("small");
    subEl.textContent = `${item.levelLabel} · ${item.id}`;
    txt.append(nameEl, subEl);
    info.append(ico, txt);

    const sel = document.createElement("select");
    sel.className = "eva-admin-select";
    sel.setAttribute("aria-label", `Estado de ${item.name}`);
    [
      ["enabled", "Habilitada"],
      ["development", "Función en desarrollo"],
      ["maintenance", "Función en Mantenimiento"],
    ].forEach(([val, lbl]) => {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = lbl;
      if (val === currentState) opt.selected = true;
      sel.append(opt);
    });

    const noteInp = document.createElement("input");
    noteInp.type = "text";
    noteInp.className = "eva-admin-note";
    noteInp.maxLength = 180;
    noteInp.placeholder = "Nota opcional (ej. ajuste de motor…)";
    noteInp.value = lock ? lock.note : "";
    noteInp.disabled = currentState === "enabled";
    noteInp.setAttribute("aria-label", `Nota de estado para ${item.name}`);

    const persistRow = async () => {
      const nextState = sel.value;
      noteInp.disabled = nextState === "enabled";
      try {
        const res = await fetch("/api/admin/features", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            "X-PDF-Client": BUILD,
          },
          body: JSON.stringify({
            tool_id: item.id,
            state: nextState,
            note: nextState === "enabled" ? "" : noteInp.value.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showEvaToast(data.error || "No se pudo guardar el estado.", true);
          if (res.status === 401) {
            adminSession = { is_admin: false, username: "", nombre: "" };
            updateAdminTriggerBadge();
            $("eva-admin-dialog")?.close();
          }
          return;
        }
        featureFlags = data.feature_flags || {};
        updateAdminTriggerBadge();
        renderTools();
        renderAdminFeatureList();
        const labelTxt = nextState === "enabled" ? "Habilitada" : LOCK_LABELS[nextState];
        showEvaToast(`${item.name}: ${labelTxt}`);
      } catch (_) {
        showEvaToast("Error de conexión al guardar la configuración.", true);
      }
    };

    sel.addEventListener("change", () => { void persistRow(); });
    noteInp.addEventListener("change", () => {
      if (sel.value !== "enabled") void persistRow();
    });

    row.append(info, sel, noteInp);
    listEl.append(row);
  }
}

let lastGeneratedManifestJson = null;

function switchAdminSection(sectionName) {
  const sections = {
    features: $("eva-admin-features-view"),
    portable: $("eva-admin-portable-view"),
    security: $("eva-admin-security-view"),
  };
  document.querySelectorAll("[data-admin-section]").forEach((tab) => {
    const active = tab.dataset.adminSection === sectionName;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  Object.entries(sections).forEach(([key, el]) => {
    if (el) el.hidden = key !== sectionName;
  });
  const resetBtn = $("eva-admin-reset-all");
  if (resetBtn) resetBtn.hidden = sectionName !== "features";
}

function renderGlobalPortableConfig(data) {
  if ($("eva-global-manifest-url")) $("eva-global-manifest-url").value = data.manifest_url || "";
  if ($("eva-global-package-url")) $("eva-global-package-url").value = data.portable_package_url || "";
  if ($("eva-global-allowed-hosts")) $("eva-global-allowed-hosts").value = Array.isArray(data.allowed_hosts) ? data.allowed_hosts.join(", ") : "";
  const syncEl = $("eva-global-sync-portable");
  if (syncEl) {
    syncEl.disabled = !data.portable_dir_exists;
    if (!data.portable_dir_exists) syncEl.checked = false;
  }
  const stEl = $("eva-global-portable-status");
  if (stEl) {
    const parts = [
      `Versión repositorio: v${data.app_version || "3.2.0"} · Origen: ${data.manifest_url ? "Nube externa" : "GitHub / Pendiente"}`,
      data.portable_dir_exists
        ? `Suite portable detectada (${data.portable_synced ? "sincronizada recién" : (data.portable_manifest_url ? "enlace configurado" : "sin enlace global aún")})`
        : "Suite portable hermana no encontrada en este directorio padre.",
    ];
    stEl.replaceChildren();
    parts.forEach((line) => {
      const p = document.createElement("p");
      p.textContent = line;
      stEl.append(p);
    });
    if (data.generated_manifest) {
      lastGeneratedManifestJson = JSON.stringify(data.generated_manifest, null, 2);
      const pre = document.createElement("pre");
      pre.className = "eva-update-notes";
      pre.textContent = lastGeneratedManifestJson;
      stEl.append(pre);
    }
    stEl.hidden = false;
  }
  const dlBtn = $("eva-global-manifest-download");
  if (dlBtn) dlBtn.hidden = !lastGeneratedManifestJson;
}

async function loadGlobalPortableConfig() {
  try {
    const res = await fetch("/api/admin/portable-update", { credentials: "same-origin" });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) renderGlobalPortableConfig(data);
  } catch (_) {}
}

document.querySelectorAll("[data-admin-section]").forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.adminSection || "features";
    switchAdminSection(target);
    if (target === "portable") void loadGlobalPortableConfig();
  });
});

$("eva-global-portable-save")?.addEventListener("click", async () => {
  const errEl = $("eva-global-portable-error");
  const saveBtn = $("eva-global-portable-save");
  if (errEl) { errEl.hidden = true; errEl.textContent = ""; }
  if (saveBtn) saveBtn.disabled = true;
  try {
    const res = await fetch("/api/admin/portable-update", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-PDF-Client": BUILD },
      body: JSON.stringify({
        manifest_url: ($("eva-global-manifest-url")?.value || "").trim(),
        package_url: ($("eva-global-package-url")?.value || "").trim(),
        allowed_hosts: ($("eva-global-allowed-hosts")?.value || "").trim(),
        manifest_version: ($("eva-global-manifest-ver")?.value || "").trim(),
        package_sha256: ($("eva-global-package-sha")?.value || "").trim(),
        package_notes: ($("eva-global-notes")?.value || "").trim(),
        sync_portable: Boolean($("eva-global-sync-portable")?.checked),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (errEl) { errEl.textContent = data.error || "No se pudo guardar el enlace global."; errEl.hidden = false; }
      return;
    }
    renderGlobalPortableConfig(data);
    showEvaToast(data.portable_synced ? "Enlace global guardado y sincronizado al portable." : "Enlace global guardado.");
  } catch (_) {
    if (errEl) { errEl.textContent = "Error de conexión al guardar la configuración global."; errEl.hidden = false; }
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
});

$("eva-global-manifest-download")?.addEventListener("click", () => {
  if (!lastGeneratedManifestJson) return;
  const blob = new Blob([lastGeneratedManifestJson + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "manifest.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$("eva-admin-pw-save")?.addEventListener("click", async () => {
  const errEl = $("eva-admin-pw-error");
  const btn = $("eva-admin-pw-save");
  if (errEl) { errEl.hidden = true; errEl.textContent = ""; }
  const curPw = $("eva-admin-cur-pw")?.value || "";
  const newPw = $("eva-admin-new-pw")?.value || "";
  const newPw2 = $("eva-admin-new-pw2")?.value || "";
  if (newPw.length < 8) {
    if (errEl) { errEl.textContent = "La nueva contraseña debe tener al menos 8 caracteres."; errEl.hidden = false; }
    return;
  }
  if (newPw !== newPw2) {
    if (errEl) { errEl.textContent = "Las contraseñas nuevas no coinciden."; errEl.hidden = false; }
    return;
  }
  if (btn) btn.disabled = true;
  try {
    const res = await fetch("/api/admin/password", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-PDF-Client": BUILD },
      body: JSON.stringify({ current_password: curPw, new_password: newPw }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (errEl) { errEl.textContent = data.error || "No se pudo actualizar la contraseña."; errEl.hidden = false; }
      return;
    }
    if ($("eva-admin-cur-pw")) $("eva-admin-cur-pw").value = "";
    if ($("eva-admin-new-pw")) $("eva-admin-new-pw").value = "";
    if ($("eva-admin-new-pw2")) $("eva-admin-new-pw2").value = "";
    showEvaToast("Contraseña de administrador local actualizada.");
  } catch (_) {
    if (errEl) { errEl.textContent = "Error de conexión al actualizar la contraseña."; errEl.hidden = false; }
  } finally {
    if (btn) btn.disabled = false;
  }
});

async function openAdminModal() {
  await checkAdminSession();
  if (adminSession.is_admin) {
    try {
      const res = await fetch("/api/admin/features", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        featureFlags = data.feature_flags || {};
      }
    } catch (_) {}
    switchAdminSection("features");
    renderAdminFeatureList();
    void loadGlobalPortableConfig();
    const dlg = $("eva-admin-dialog");
    if (dlg && !dlg.open) dlg.showModal();
  } else {
    const errBox = $("eva-admin-login-error");
    if (errBox) { errBox.hidden = true; errBox.textContent = ""; }
    if ($("eva-admin-password")) $("eva-admin-password").value = "";
    const loginDlg = $("eva-admin-login-dialog");
    if (loginDlg && !loginDlg.open) {
      loginDlg.showModal();
      $("eva-admin-username")?.focus();
    }
  }
}

$("eva-admin-btn")?.addEventListener("click", () => { void openAdminModal(); });
$("eva-admin-login-close")?.addEventListener("click", () => $("eva-admin-login-dialog")?.close());
$("eva-admin-login-cancel")?.addEventListener("click", () => $("eva-admin-login-dialog")?.close());
$("eva-admin-login-dialog")?.addEventListener("click", (e) => {
  if (e.target === $("eva-admin-login-dialog")) $("eva-admin-login-dialog").close();
});

$("eva-admin-login-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const errBox = $("eva-admin-login-error");
  const submitBtn = $("eva-admin-login-submit");
  const username = ($("eva-admin-username")?.value || "").trim();
  const password = $("eva-admin-password")?.value || "";
  if (errBox) { errBox.hidden = true; errBox.textContent = ""; }
  if (submitBtn) submitBtn.disabled = true;
  try {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-PDF-Client": BUILD,
      },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (errBox) {
        errBox.textContent = data.error || "Credenciales de administrador inválidas.";
        errBox.hidden = false;
      }
      return;
    }
    adminSession = {
      is_admin: true,
      username: data.username || username,
      nombre: data.nombre || username.toUpperCase(),
    };
    featureFlags = data.feature_flags || featureFlags;
    updateAdminTriggerBadge();
    renderTools();
    $("eva-admin-login-dialog")?.close();
    switchAdminSection("features");
    renderAdminFeatureList();
    void loadGlobalPortableConfig();
    $("eva-admin-dialog")?.showModal();
    showEvaToast(`Sesión de administrador iniciada (${adminSession.nombre}).`);
  } catch (_) {
    if (errBox) {
      errBox.textContent = "No fue posible contactar el servidor local.";
      errBox.hidden = false;
    }
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

$("eva-admin-close")?.addEventListener("click", () => $("eva-admin-dialog")?.close());
$("eva-admin-done")?.addEventListener("click", () => $("eva-admin-dialog")?.close());
$("eva-admin-dialog")?.addEventListener("click", (e) => {
  if (e.target === $("eva-admin-dialog")) $("eva-admin-dialog").close();
});
$("eva-admin-search")?.addEventListener("input", renderAdminFeatureList);
$("eva-admin-filters")?.querySelectorAll("[data-admin-filter]").forEach((btn) => {
  btn.addEventListener("click", () => {
    adminFilterState = btn.dataset.adminFilter || "all";
    $("eva-admin-filters").querySelectorAll("[data-admin-filter]").forEach((item) => {
      const isAct = item === btn;
      item.classList.toggle("active", isAct);
      item.setAttribute("aria-pressed", String(isAct));
    });
    renderAdminFeatureList();
  });
});

$("eva-admin-reset-all")?.addEventListener("click", async () => {
  try {
    const res = await fetch("/api/admin/features", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-PDF-Client": BUILD,
      },
      body: JSON.stringify({ reset_all: true }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showEvaToast(data.error || "No se pudo restablecer el estado.", true);
      return;
    }
    featureFlags = data.feature_flags || {};
    updateAdminTriggerBadge();
    renderTools();
    renderAdminFeatureList();
    showEvaToast("Todas las funciones fueron habilitadas.");
  } catch (_) {
    showEvaToast("Error de conexión al habilitar todas las funciones.", true);
  }
});

$("eva-admin-logout")?.addEventListener("click", async () => {
  try {
    await fetch("/api/admin/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "X-PDF-Client": BUILD },
    });
  } catch (_) {}
  adminSession = { is_admin: false, username: "", nombre: "" };
  updateAdminTriggerBadge();
  $("eva-admin-dialog")?.close();
  showEvaToast("Sesión administrativa cerrada.");
});

void checkAdminSession();

// Auto-actualizador (Nube externa HTTPS y respaldo GitHub Releases)
(function initGithubUpdater() {
  const openBtn = $("eva-update-btn");
  const dlg = $("eva-update-dialog");
  if (!openBtn || !dlg) return;
  const metaEl = $("eva-update-meta");
  const summaryEl = $("eva-update-summary");
  const notesEl = $("eva-update-notes");
  const errEl = $("eva-update-error");
  const urlInput = $("eva-update-manifest-url");
  const saveUrlBtn = $("eva-update-save-url");
  const checkBtn = $("eva-update-check-btn");
  const stageBtn = $("eva-update-stage-btn");
  const applyBtn = $("eva-update-apply-btn");

  const showErr = (msg) => {
    if (!errEl) return;
    errEl.textContent = msg || "";
    errEl.hidden = !msg;
  };

  const formatSourceLabel = (data) => {
    if (data.manifest_url) {
      return `Nube externa (${data.source_host || "HTTPS"})`;
    }
    return data.github_repo ? `GitHub (${data.github_repo})` : "GitHub Releases";
  };

  const renderUpdateState = (data) => {
    if (urlInput && document.activeElement !== urlInput) {
      urlInput.value = data.manifest_url || "";
    }
    if (metaEl) {
      metaEl.textContent = `Versión instalada: v${data.current_version || "?"} · Canal ${data.channel || "stable"} · Origen: ${formatSourceLabel(data)}`;
    }
    if (data.staged) {
      if (summaryEl) {
        summaryEl.textContent = `Actualización v${data.staged.version} descargada y verificada por SHA-256. Lista para aplicar.`;
      }
      if (stageBtn) stageBtn.hidden = true;
      if (applyBtn) applyBtn.hidden = data.can_self_apply === false;
      if (data.can_self_apply === false && summaryEl) {
        summaryEl.textContent += " (Modo código fuente: usa la suite portable para aplicar este paquete automáticamente).";
      }
    }
  };

  const refreshLocalStatus = async () => {
    showErr("");
    try {
      const res = await fetch("/api/system/update-status", { credentials: "same-origin" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) renderUpdateState(data);
    } catch (_) {}
  };

  openBtn.addEventListener("click", async () => {
    await refreshLocalStatus();
    if (!dlg.open) dlg.showModal();
  });
  $("eva-update-close")?.addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  saveUrlBtn?.addEventListener("click", async () => {
    showErr("");
    saveUrlBtn.disabled = true;
    try {
      const res = await fetch("/api/system/update-config", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-PDF-Client": BUILD,
        },
        body: JSON.stringify({ manifest_url: (urlInput?.value || "").trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showErr(data.error || "No se pudo guardar el origen de actualización.");
        return;
      }
      renderUpdateState(data);
      showEvaToast(data.manifest_url ? "Origen de nube externa guardado." : "Origen restablecido.");
    } catch (_) {
      showErr("Error guardando la configuración de actualización.");
    } finally {
      saveUrlBtn.disabled = false;
    }
  });

  checkBtn?.addEventListener("click", async () => {
    showErr("");
    checkBtn.disabled = true;
    if (summaryEl) summaryEl.textContent = "Consultando origen de actualización…";
    if (notesEl) notesEl.hidden = true;
    try {
      const res = await fetch("/api/system/update-check", {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-PDF-Client": BUILD },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showErr(data.error || "No se pudo consultar el origen de actualizaciones.");
        return;
      }
      if (metaEl) {
        const originLabel = data.update_source === "external_cloud" ? "Nube externa" : "GitHub";
        metaEl.textContent = `Instalada: v${data.current_version} · Disponible (${originLabel}): v${data.latest_version}`;
      }
      if (data.update_available) {
        if (summaryEl) {
          const mb = data.asset_size ? ` (${(data.asset_size / 1048576).toFixed(1)} MB)` : "";
          summaryEl.textContent = `Nueva versión disponible: v${data.latest_version}${mb}.`;
        }
        if (notesEl && data.notes) {
          notesEl.textContent = data.notes;
          notesEl.hidden = false;
        }
        if (stageBtn) stageBtn.hidden = !data.asset_url;
        if (applyBtn) applyBtn.hidden = !(data.staged && data.staged.version === data.latest_version);
      } else {
        if (summaryEl) summaryEl.textContent = `Ya tienes la versión más reciente (v${data.current_version}).`;
        if (stageBtn) stageBtn.hidden = true;
        if (applyBtn) applyBtn.hidden = true;
      }
    } catch (_) {
      showErr("Error de red al consultar actualizaciones.");
    } finally {
      checkBtn.disabled = false;
    }
  });

  stageBtn?.addEventListener("click", async () => {
    showErr("");
    stageBtn.disabled = true;
    if (summaryEl) summaryEl.textContent = "Descargando paquete y verificando SHA-256 / firma…";
    try {
      const res = await fetch("/api/system/update-stage", {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-PDF-Client": BUILD },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showErr(data.error || "Fallo la descarga o verificación.");
        return;
      }
      if (summaryEl) {
        summaryEl.textContent = `Paquete v${data.staged.version} verificado correctamente (${data.staged.sha256.slice(0, 12)}…).`;
      }
      stageBtn.hidden = true;
      await refreshLocalStatus();
      showEvaToast("Actualización verificada y lista para aplicar.");
    } catch (_) {
      showErr("Error descargando actualización.");
    } finally {
      stageBtn.disabled = false;
    }
  });

  applyBtn?.addEventListener("click", async () => {
    showErr("");
    applyBtn.disabled = true;
    try {
      const res = await fetch("/api/system/update-apply", {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-PDF-Client": BUILD },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        showErr(data.error || "No se pudo iniciar el reinicio.");
        return;
      }
      if (summaryEl) summaryEl.textContent = data.message || "Reiniciando EVA PDF… Recarga en unos segundos.";
      setTimeout(() => { window.location.reload(); }, 4500);
    } catch (_) {
      showErr("Error al solicitar reinicio de actualización.");
    } finally {
      applyBtn.disabled = false;
    }
  });
})();
