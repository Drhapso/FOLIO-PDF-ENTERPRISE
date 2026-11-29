(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  // Iconos vectoriales técnicos (sin estrellas/aspecto IA), diseñados sobre retícula 20x20.
  const ICON_DEFS = {
    // Navegación / Cabecera / Modales
    falcon: [
      ["path", { d: "M3 17h14M4.5 14.5h11M5 8v6.5M8.3 8v6.5M11.7 8v6.5M15 8v6.5M3 8l7-4.2L17 8z" }],
      ["line", { x1: "9", y1: "6", x2: "11", y2: "6", cls: "eva-ico-accent" }],
    ],
    console_doc: [
      ["rect", { x: "3.5", y: "2.5", width: "13", height: "15", rx: "2" }],
      ["path", { d: "M6.8 8.2l2.2 1.8-2.2 1.8", cls: "eva-ico-accent" }],
      ["line", { x1: "10.3", y1: "11.8", x2: "13.2", y2: "11.8", cls: "eva-ico-lime" }],
      ["line", { x1: "6.8", y1: "5.6", x2: "12.5", y2: "5.6", cls: "eva-ico-muted" }],
    ],
    refresh: [
      ["path", { d: "M16 7.5A6.5 6.5 0 0 0 4.8 6.2M4 12.5a6.5 6.5 0 0 0 11.2 1.3" }],
      ["path", { d: "M16 3.8v3.7h-3.7M4 16.2v-3.7h3.7", cls: "eva-ico-accent" }],
    ],
    contrast: [
      ["circle", { cx: "10", cy: "10", r: "6.5" }],
      ["path", { d: "M10 3.5a6.5 6.5 0 0 1 0 13z", fill: "currentColor", cls: "eva-ico-accent" }],
    ],
    lock: [
      ["rect", { x: "4.5", y: "9", width: "11", height: "8", rx: "2" }],
      ["path", { d: "M7 9V6.5a3 3 0 0 1 6 0V9" }],
      ["circle", { cx: "10", cy: "13", r: "1.1", fill: "currentColor", cls: "eva-ico-accent" }],
    ],
    unlock: [
      ["rect", { x: "4.5", y: "9", width: "11", height: "8", rx: "2" }],
      ["path", { d: "M7 9V6.5a3 3 0 0 1 5.7-1.2", cls: "eva-ico-lime" }],
      ["circle", { cx: "10", cy: "13", r: "1.1", fill: "currentColor", cls: "eva-ico-accent" }],
    ],
    search: [
      ["circle", { cx: "8.8", cy: "8.8", r: "5.2" }],
      ["line", { x1: "12.6", y1: "12.6", x2: "16.8", y2: "16.8", cls: "eva-ico-accent" }],
    ],
    download: [
      ["path", { d: "M10 3.5v9M6.8 9.5L10 12.8l3.2-3.3", cls: "eva-ico-accent" }],
      ["path", { d: "M4 15.8h12" }],
    ],
    check: [
      ["circle", { cx: "10", cy: "10", r: "6.8", cls: "eva-ico-muted" }],
      ["path", { d: "M6.8 10.2l2.2 2.2 4.4-4.6", cls: "eva-ico-lime" }],
    ],
    wrench: [
      ["path", { d: "M13.8 4.2a3.8 3.8 0 0 0-4.9 4.9L4.2 13.8a1.4 1.4 0 0 0 2 2l4.7-4.7a3.8 3.8 0 0 0 4.9-4.9l-2 2-2-2 2-2z", cls: "eva-ico-accent" }],
    ],
    alert_cone: [
      ["path", { d: "M10 3.5L3.2 16h13.6L10 3.5z" }],
      ["line", { x1: "10", y1: "8.2", x2: "10", y2: "11.8", cls: "eva-ico-accent" }],
      ["circle", { cx: "10", cy: "14", r: "0.75", fill: "currentColor", cls: "eva-ico-accent" }],
    ],
    chain: [
      ["path", { d: "M8.5 11.5l3-3M6.2 10.8L4.8 12.2a2.6 2.6 0 0 0 3.7 3.7l1.4-1.4M13.8 9.2l1.4-1.4a2.6 2.6 0 0 0-3.7-3.7l-1.4 1.4" }],
    ],

    // 4 Categorías principales
    tier_basic: [
      ["rect", { x: "3.5", y: "3.5", width: "9.5", height: "11.5", rx: "1.6" }],
      ["path", { d: "M7 16.5h8.5a1.5 1.5 0 0 0 1.5-1.5V7", cls: "eva-ico-muted" }],
      ["line", { x1: "6", y1: "7", x2: "10.5", y2: "7", cls: "eva-ico-lime" }],
      ["line", { x1: "6", y1: "10", x2: "10.5", y2: "10" }],
    ],
    tier_advanced: [
      ["rect", { x: "3", y: "3.5", width: "14", height: "13", rx: "2" }],
      ["line", { x1: "6", y1: "7.5", x2: "14", y2: "7.5" }],
      ["line", { x1: "6", y1: "10.5", x2: "11", y2: "10.5", cls: "eva-ico-muted" }],
      ["circle", { cx: "13.2", cy: "12.5", r: "2.2", cls: "eva-ico-accent" }],
    ],
    tier_professional: [
      ["path", { d: "M10 2.8L4 5.3v4.8c0 3.8 2.5 6.4 6 7.5 3.5-1.1 6-3.7 6-7.5V5.3L10 2.8z" }],
      ["path", { d: "M7.5 10.2l1.8 1.8 3.5-3.8", cls: "eva-ico-lime" }],
    ],
    tier_aio: [
      ["rect", { x: "3", y: "3.5", width: "6", height: "6", rx: "1.4" }],
      ["rect", { x: "11", y: "10.5", width: "6", height: "6", rx: "1.4", cls: "eva-ico-accent" }],
      ["path", { d: "M9 6.5h3.5v4M11 13.5H7.5v-4", cls: "eva-ico-lime" }],
    ],

    // Documentos y herramientas
    doc: [
      ["path", { d: "M5 2.8h7l3 3v11.4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3.8a1 1 0 0 1 1-1z" }],
      ["path", { d: "M12 2.8v3h3", cls: "eva-ico-muted" }],
      ["line", { x1: "7", y1: "9.5", x2: "13", y2: "9.5" }],
      ["line", { x1: "7", y1: "12.8", x2: "11.5", y2: "12.8", cls: "eva-ico-accent" }],
    ],
    merge: [
      ["rect", { x: "3", y: "3.5", width: "7", height: "9.5", rx: "1.2" }],
      ["rect", { x: "10", y: "7", width: "7", height: "9.5", rx: "1.2", cls: "eva-ico-accent" }],
      ["line", { x1: "7.5", y1: "10", x2: "12.5", y2: "10", cls: "eva-ico-lime" }],
    ],
    split: [
      ["rect", { x: "3", y: "4", width: "5.5", height: "12", rx: "1.1" }],
      ["rect", { x: "11.5", y: "4", width: "5.5", height: "12", rx: "1.1" }],
      ["line", { x1: "10", y1: "2.8", x2: "10", y2: "17.2", cls: "eva-ico-accent", dash: "2 2" }],
    ],
    organize: [
      ["rect", { x: "3.2", y: "3.5", width: "5.6", height: "5.6", rx: "1" }],
      ["rect", { x: "11.2", y: "3.5", width: "5.6", height: "5.6", rx: "1", cls: "eva-ico-accent" }],
      ["rect", { x: "3.2", y: "11.2", width: "5.6", height: "5.6", rx: "1", cls: "eva-ico-muted" }],
      ["rect", { x: "11.2", y: "11.2", width: "5.6", height: "5.6", rx: "1" }],
    ],
    rotate: [
      ["path", { d: "M15.2 6.8A6 6 0 1 0 16 11.2" }],
      ["path", { d: "M16 3.5v3.6h-3.6", cls: "eva-ico-accent" }],
      ["rect", { x: "7.5", y: "7.5", width: "5", height: "5", rx: "0.8", cls: "eva-ico-muted" }],
    ],
    compress: [
      ["path", { d: "M4 6h12M4 14h12", cls: "eva-ico-muted" }],
      ["path", { d: "M10 2.5v3.5M7.8 4.2L10 6.2l2.2-2M10 17.5V14M7.8 15.8L10 13.8l2.2 2", cls: "eva-ico-lime" }],
      ["rect", { x: "5.5", y: "8.2", width: "9", height: "3.6", rx: "1" }],
    ],
    extract_pages: [
      ["rect", { x: "3.5", y: "4.5", width: "8.5", height: "12", rx: "1.2", cls: "eva-ico-muted" }],
      ["path", { d: "M11.5 9.5h5.5M14.5 7l2.5 2.5-2.5 2.5", cls: "eva-ico-accent" }],
    ],
    delete_pages: [
      ["path", { d: "M5 3.2h7l3 3v10.6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4.2a1 1 0 0 1 1-1z" }],
      ["line", { x1: "7.5", y1: "11", x2: "12.5", y2: "11", cls: "eva-ico-error" }],
    ],
    number_pages: [
      ["rect", { x: "3.5", y: "3", width: "13", height: "14", rx: "1.6" }],
      ["line", { x1: "7.2", y1: "7", x2: "12.8", y2: "7", cls: "eva-ico-muted" }],
      ["line", { x1: "7.2", y1: "10", x2: "12.8", y2: "10", cls: "eva-ico-muted" }],
      ["path", { d: "M8.8 13.5h2.4M10 12.2v2.6", cls: "eva-ico-accent" }],
    ],
    watermark: [
      ["rect", { x: "3.5", y: "3", width: "13", height: "14", rx: "1.6" }],
      ["line", { x1: "6", y1: "13.5", x2: "14", y2: "6.5", cls: "eva-ico-accent" }],
      ["rect", { x: "6.5", y: "8", width: "7", height: "4", rx: "0.8", cls: "eva-ico-muted" }],
    ],
    images_to_pdf: [
      ["rect", { x: "3", y: "4", width: "14", height: "12", rx: "1.8" }],
      ["circle", { cx: "7", cy: "7.8", r: "1.2", cls: "eva-ico-accent" }],
      ["path", { d: "M4.5 14l3.5-3.5 2.8 2.6 2-1.8 2.7 2.7", cls: "eva-ico-lime" }],
    ],
    pdf_to_images: [
      ["rect", { x: "3.2", y: "3.2", width: "8", height: "10", rx: "1.2" }],
      ["rect", { x: "8.8", y: "6.8", width: "8", height: "10", rx: "1.2", cls: "eva-ico-accent" }],
      ["circle", { cx: "11.5", cy: "9.5", r: "1", cls: "eva-ico-lime" }],
    ],
    extract_text: [
      ["rect", { x: "3.5", y: "3", width: "13", height: "14", rx: "1.6", cls: "eva-ico-muted" }],
      ["path", { d: "M6.5 6.8h7M10 6.8v6.8", cls: "eva-ico-accent" }],
    ],
    remove_metadata: [
      ["rect", { x: "3.5", y: "3", width: "13", height: "14", rx: "1.6" }],
      ["circle", { cx: "10", cy: "8", r: "1", fill: "currentColor", cls: "eva-ico-muted" }],
      ["line", { x1: "10", y1: "10.5", x2: "10", y2: "14", cls: "eva-ico-muted" }],
      ["line", { x1: "5.5", y1: "14.5", x2: "14.5", y2: "5.5", cls: "eva-ico-error" }],
    ],
    dossier: [
      ["path", { d: "M3 5.5h5.2l1.6 1.8H17v9.2H3z" }],
      ["line", { x1: "6", y1: "11", x2: "14", y2: "11", cls: "eva-ico-accent" }],
    ],
    edit: [
      ["path", { d: "M13.5 3.5l3 3-8.8 8.8H4.7v-3l8.8-8.8z" }],
      ["line", { x1: "11.5", y1: "5.5", x2: "14.5", y2: "8.5", cls: "eva-ico-accent" }],
    ],
    annotate: [
      ["rect", { x: "3.5", y: "3.5", width: "13", height: "13", rx: "1.6", cls: "eva-ico-muted" }],
      ["path", { d: "M6.5 11.5l5-5 2 2-5 5H6.5v-2z", cls: "eva-ico-accent" }],
      ["line", { x1: "6.5", y1: "14.2", x2: "13.5", y2: "14.2", cls: "eva-ico-lime" }],
    ],
    redact: [
      ["rect", { x: "3.5", y: "3", width: "13", height: "14", rx: "1.6" }],
      ["rect", { x: "6", y: "6.5", width: "8", height: "2.4", rx: "0.5", fill: "currentColor", cls: "eva-ico-accent" }],
      ["rect", { x: "6", y: "10.8", width: "5.5", height: "2.4", rx: "0.5", fill: "currentColor", cls: "eva-ico-muted" }],
    ],
    ocr: [
      ["path", { d: "M3.5 6.5V4h2.5M14 4h2.5v2.5M3.5 13.5V16H6M14 16h2.5v-2.5", cls: "eva-ico-muted" }],
      ["path", { d: "M7.2 13l2.8-6.5L12.8 13M8.1 11h3.8", cls: "eva-ico-lime" }],
    ],
    office_bridge: [
      ["rect", { x: "3", y: "3.5", width: "6.8", height: "13", rx: "1.2" }],
      ["rect", { x: "10.2", y: "3.5", width: "6.8", height: "13", rx: "1.2", cls: "eva-ico-accent" }],
      ["path", { d: "M6.4 10h7.2M11.8 8l2 2-2 2", cls: "eva-ico-lime" }],
    ],
    table_sheet: [
      ["rect", { x: "3", y: "3.5", width: "14", height: "13", rx: "1.5" }],
      ["line", { x1: "3", y1: "7.8", x2: "17", y2: "7.8", cls: "eva-ico-accent" }],
      ["line", { x1: "3", y1: "12.2", x2: "17", y2: "12.2", cls: "eva-ico-muted" }],
      ["line", { x1: "8.2", y1: "3.5", x2: "8.2", y2: "16.5", cls: "eva-ico-muted" }],
    ],
    slides: [
      ["rect", { x: "3", y: "4", width: "14", height: "9.5", rx: "1.5" }],
      ["path", { d: "M10 13.5v3.2M7 16.7h6", cls: "eva-ico-muted" }],
      ["rect", { x: "5.5", y: "6.5", width: "4.5", height: "4.5", rx: "0.8", cls: "eva-ico-accent" }],
      ["line", { x1: "11.5", y1: "7.2", x2: "14.5", y2: "7.2" }],
      ["line", { x1: "11.5", y1: "10", x2: "14", y2: "10", cls: "eva-ico-muted" }],
    ],
    crop: [
      ["path", { d: "M6.5 3v10.5H17M3 6.5h10.5V17" }],
      ["rect", { x: "7.5", y: "7.5", width: "5", height: "5", cls: "eva-ico-accent", dash: "2 2" }],
    ],
    resize: [
      ["rect", { x: "3.5", y: "3.5", width: "13", height: "13", rx: "1.4", cls: "eva-ico-muted" }],
      ["path", { d: "M12.5 5.5H15v2.5M7.5 14.5H5V12M14.8 5.7L11 9.5M5.2 14.3L9 10.5", cls: "eva-ico-accent" }],
    ],
    nup: [
      ["rect", { x: "3", y: "3.5", width: "14", height: "13", rx: "1.4" }],
      ["line", { x1: "10", y1: "3.5", x2: "10", y2: "16.5", cls: "eva-ico-accent" }],
      ["line", { x1: "3", y1: "10", x2: "17", y2: "10", cls: "eva-ico-accent" }],
    ],
    overlay: [
      ["rect", { x: "3.2", y: "5.5", width: "9.5", height: "11", rx: "1.2", cls: "eva-ico-muted" }],
      ["rect", { x: "7.3", y: "3.5", width: "9.5", height: "11", rx: "1.2", cls: "eva-ico-accent" }],
    ],
    compare: [
      ["rect", { x: "3", y: "4", width: "5.8", height: "12", rx: "1.1" }],
      ["rect", { x: "11.2", y: "4", width: "5.8", height: "12", rx: "1.1", cls: "eva-ico-accent" }],
      ["line", { x1: "9.2", y1: "8.5", x2: "10.8", y2: "8.5", cls: "eva-ico-lime" }],
      ["line", { x1: "9.2", y1: "11.5", x2: "10.8", y2: "11.5", cls: "eva-ico-lime" }],
    ],
    signature: [
      ["path", { d: "M4 13.5c1.5-2.8 2.8-2.8 3.6 0 .7 2.2 1.8-2 2.8-1.5.9.5 1.3 1.5 2.4 1.5H16", cls: "eva-ico-accent" }],
      ["line", { x1: "3.5", y1: "16.2", x2: "16.5", y2: "16.2", cls: "eva-ico-muted" }],
    ],
    flatten: [
      ["line", { x1: "4", y1: "6", x2: "16", y2: "6", cls: "eva-ico-muted" }],
      ["line", { x1: "4", y1: "10", x2: "16", y2: "10", cls: "eva-ico-accent" }],
      ["rect", { x: "4", y: "13", width: "12", height: "3.2", rx: "0.8" }],
    ],
    shield: [
      ["path", { d: "M10 2.8L4 5.3v4.8c0 3.8 2.5 6.4 6 7.5 3.5-1.1 6-3.7 6-7.5V5.3L10 2.8z" }],
      ["line", { x1: "10", y1: "7", x2: "10", y2: "13", cls: "eva-ico-accent" }],
      ["line", { x1: "7", y1: "10", x2: "13", y2: "10", cls: "eva-ico-accent" }],
    ],
    form: [
      ["rect", { x: "3.5", y: "3", width: "13", height: "14", rx: "1.6" }],
      ["rect", { x: "6", y: "6.2", width: "2.4", height: "2.4", rx: "0.4", cls: "eva-ico-lime" }],
      ["line", { x1: "10", y1: "7.4", x2: "14", y2: "7.4" }],
      ["rect", { x: "6", y: "10.8", width: "8", height: "2.6", rx: "0.6", cls: "eva-ico-muted" }],
    ],
    code_doc: [
      ["rect", { x: "3.5", y: "3", width: "13", height: "14", rx: "1.6", cls: "eva-ico-muted" }],
      ["path", { d: "M8.2 8l-2 2 2 2M11.8 8l2 2-2 2", cls: "eva-ico-accent" }],
    ],
    vector_node: [
      ["polygon", { points: "10,3.2 16.5,10 10,16.8 3.5,10" }],
      ["circle", { cx: "10", cy: "10", r: "1.8", cls: "eva-ico-lime" }],
    ],
    book: [
      ["path", { d: "M4 4.5a2 2 0 0 1 2-1.3h10v13.6H6a2 2 0 0 1-2-1.5V4.5z" }],
      ["line", { x1: "7.2", y1: "3.5", x2: "7.2", y2: "16.5", cls: "eva-ico-accent" }],
    ],
    scan_office: [
      ["path", { d: "M3.5 6.5V4H6M14 4h2.5v2.5M3.5 13.5V16H6M14 16h2.5v-2.5", cls: "eva-ico-muted" }],
      ["rect", { x: "6", y: "6", width: "8", height: "8", rx: "1" }],
      ["line", { x1: "7.6", y1: "8.8", x2: "12.4", y2: "8.8", cls: "eva-ico-accent" }],
      ["line", { x1: "7.6", y1: "11.2", x2: "11", y2: "11.2", cls: "eva-ico-lime" }],
    ],
    forensic: [
      ["circle", { cx: "9.5", cy: "9.5", r: "5.5" }],
      ["line", { x1: "13.5", y1: "13.5", x2: "17", y2: "17", cls: "eva-ico-accent" }],
      ["line", { x1: "7.2", y1: "9.5", x2: "11.8", y2: "9.5", cls: "eva-ico-lime" }],
    ],
    camera_rect: [
      ["path", { d: "M4 6.5h2.5l1.3-2h4.4l1.3 2H16a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 15V8A1.5 1.5 0 0 1 4 6.5z" }],
      ["circle", { cx: "10", cy: "11", r: "2.6", cls: "eva-ico-accent" }],
    ],
    reflow: [
      ["line", { x1: "4", y1: "5.5", x2: "16", y2: "5.5" }],
      ["line", { x1: "4", y1: "9", x2: "12", y2: "9", cls: "eva-ico-accent" }],
      ["line", { x1: "4", y1: "12.5", x2: "15", y2: "12.5" }],
      ["line", { x1: "4", y1: "16", x2: "10", y2: "16", cls: "eva-ico-muted" }],
    ],
    mobile_doc: [
      ["rect", { x: "5.5", y: "2.8", width: "9", height: "14.4", rx: "1.8" }],
      ["line", { x1: "8", y1: "6.5", x2: "12", y2: "6.5", cls: "eva-ico-accent" }],
      ["line", { x1: "8", y1: "9.5", x2: "12", y2: "9.5", cls: "eva-ico-muted" }],
      ["circle", { cx: "10", cy: "14.5", r: "0.75", fill: "currentColor", cls: "eva-ico-lime" }],
    ],
    accessibility: [
      ["circle", { cx: "10", cy: "5", r: "1.4", cls: "eva-ico-accent" }],
      ["path", { d: "M5 8.2h10M10 8.2v4.2M10 12.4l-2.5 4.2M10 12.4l2.5 4.2" }],
    ],
    translate_box: [
      ["rect", { x: "3", y: "3.5", width: "7", height: "7", rx: "1.2" }],
      ["rect", { x: "10", y: "9.5", width: "7", height: "7", rx: "1.2", cls: "eva-ico-accent" }],
      ["path", { d: "M5.2 8.2L6.5 5.2l1.3 3M5.6 7.4h1.8M11.8 13h3.4M13.5 11.4v3.2", cls: "eva-ico-lime" }],
    ],
    academic: [
      ["path", { d: "M3 8l7-3.5L17 8l-7 3.5L3 8z" }],
      ["path", { d: "M6 9.8v4.2c0 1.2 1.8 2.2 4 2.2s4-1 4-2.2V9.8", cls: "eva-ico-accent" }],
      ["line", { x1: "16.5", y1: "8.2", x2: "16.5", y2: "13", cls: "eva-ico-muted" }],
    ],
    pipeline: [
      ["circle", { cx: "5", cy: "6", r: "2" }],
      ["circle", { cx: "15", cy: "10", r: "2", cls: "eva-ico-accent" }],
      ["circle", { cx: "5", cy: "14.5", r: "2", cls: "eva-ico-lime" }],
      ["path", { d: "M7 6h4v4h2M7 14.5h4V10", cls: "eva-ico-muted" }],
    ],
    canvas: [
      ["rect", { x: "3", y: "3.5", width: "14", height: "13", rx: "1.6", cls: "eva-ico-muted" }],
      ["rect", { x: "5", y: "5.5", width: "4.5", height: "4", rx: "0.8" }],
      ["rect", { x: "10.8", y: "10.5", width: "4.5", height: "4", rx: "0.8", cls: "eva-ico-accent" }],
      ["path", { d: "M9.5 7.5h3v3", cls: "eva-ico-lime" }],
    ],
    web_fast: [
      ["circle", { cx: "10", cy: "10", r: "6.5", cls: "eva-ico-muted" }],
      ["path", { d: "M7 13l6-6M9.5 7H13v3.5", cls: "eva-ico-lime" }],
    ],
  };

  const TOOL_ICON_MAP = {
    multi_edit: "tier_aio",
    eva_copilot: "console_doc",
    desktop_tools: "console_doc",
    merge: "merge",
    split: "split",
    organize: "organize",
    rotate: "rotate",
    compress: "compress",
    extract_pages: "extract_pages",
    delete_pages: "delete_pages",
    number_pages: "number_pages",
    watermark: "watermark",
    protect: "lock",
    unlock: "unlock",
    images_to_pdf: "images_to_pdf",
    pdf_to_images: "pdf_to_images",
    extract_text: "extract_text",
    extract_images: "images_to_pdf",
    heic_to_jpg: "images_to_pdf",
    remove_metadata: "remove_metadata",
    dossier: "dossier",
    edit: "edit",
    annotate: "annotate",
    redact: "redact",
    ocr: "ocr",
    office_to_pdf: "office_bridge",
    pdf_to_docx: "office_bridge",
    pdf_to_xlsx: "table_sheet",
    pdf_to_pptx: "slides",
    crop: "crop",
    resize: "resize",
    nup: "nup",
    overlay: "overlay",
    compare: "compare",
    stamp: "signature",
    grayscale: "contrast",
    rasterize: "pdf_to_images",
    flatten: "flatten",
    repair: "wrench",
    web_optimize: "web_fast",
    blank_report: "doc",
    remove_blank: "delete_pages",
    form_fields: "form",
    fill_form: "form",
    html_to_pdf: "code_doc",
    pdf_to_svg: "vector_node",
    epub_to_pdf: "book",
    pdf_to_epub: "book",
    anti_track: "shield",
    scan_to_office: "scan_office",
    verify_signatures: "check",
    forensic_sanitize: "forensic",
    extract_vectors_svg: "vector_node",
    table_bridge_extract: "table_sheet",
    scan_enhance_3d: "camera_rect",
    edit_reflow: "reflow",
    liquid_compile: "mobile_doc",
    accessibility_tagger: "accessibility",
    translate_layout: "translate_box",
    research_link: "academic",
    forensic_audit: "forensic",
    v2_pipeline_studio: "pipeline",
    v2_canvas_studio: "canvas",
    v2_vault_studio: "lock",
  };

  function resolveIconName(name) {
    const clean = String(name || "").trim();
    if (ICON_DEFS[clean]) return clean;
    if (TOOL_ICON_MAP[clean]) return TOOL_ICON_MAP[clean];
    return "doc";
  }

  function createEvaIcon(name, className) {
    const resolved = resolveIconName(name);
    const shapes = ICON_DEFS[resolved] || ICON_DEFS.doc;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", className ? `eva-ico-svg ${className}` : "eva-ico-svg");

    for (const [tag, attrs] of shapes) {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (k === "cls") {
          node.setAttribute("class", v);
        } else if (k === "dash") {
          node.setAttribute("stroke-dasharray", v);
        } else {
          node.setAttribute(k, String(v));
        }
      }
      if (!attrs.fill) {
        node.setAttribute("stroke", "currentColor");
        node.setAttribute("stroke-width", "1.65");
        node.setAttribute("stroke-linecap", "round");
        node.setAttribute("stroke-linejoin", "round");
      }
      svg.append(node);
    }
    return svg;
  }

  function evaIconMarkup(name, className) {
    return createEvaIcon(name, className).outerHTML;
  }

  function hydrateEvaIcons(root) {
    const scope = root && typeof root.querySelectorAll === "function" ? root : document;
    scope.querySelectorAll("[data-eva-icon]").forEach((host) => {
      const key = host.getAttribute("data-eva-icon") || "doc";
      const extraCls = host.getAttribute("data-eva-icon-class") || "";
      host.replaceChildren(createEvaIcon(key, extraCls));
    });
  }

  window.EVA_ICON_MAP = TOOL_ICON_MAP;
  window.resolveEvaIconKey = resolveIconName;
  window.createEvaIcon = createEvaIcon;
  window.evaIconMarkup = evaIconMarkup;
  window.hydrateEvaIcons = hydrateEvaIcons;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => hydrateEvaIcons(document), { once: true });
  } else {
    hydrateEvaIcons(document);
  }
})();
